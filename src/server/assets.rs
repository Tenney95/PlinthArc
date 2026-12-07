use super::state::{ApiResult, AppError, Core};
use crate::{
    h3,
    pillars::{MAX_INPUT_BYTES, find_input_asset},
};
use anyhow::Context;
use axum::{
    Json, Router,
    body::{Body, Bytes},
    extract::{DefaultBodyLimit, Path as RoutePath, State},
    http::{HeaderMap, StatusCode, header},
    response::Response,
    routing::{get, post},
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{SeekFrom, Write},
    path::PathBuf,
    sync::Arc,
};
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio_util::io::ReaderStream;

pub(super) fn routes() -> Router<Arc<Core>> {
    Router::new()
        .route(
            "/assets",
            post(upload_asset).layer(DefaultBodyLimit::max(MAX_INPUT_BYTES)),
        )
        .route("/assets/{id}", get(get_asset))
}

fn image_kind(body: &[u8]) -> Option<(&'static str, &'static str)> {
    if body.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(("png", "image/png"))
    } else if body.starts_with(&[0xff, 0xd8, 0xff]) {
        Some(("jpg", "image/jpeg"))
    } else {
        None
    }
}

async fn upload_asset(
    State(core): State<Arc<Core>>,
    headers: HeaderMap,
    body: Bytes,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let (extension, media_type) = image_kind(&body)
        .ok_or_else(|| AppError::bad("The first frame must be a PNG or JPEG image"))?;
    if headers
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        != Some(media_type)
    {
        return Err(AppError::bad("Image format and content type differ"));
    }
    let id = tokio::task::spawn_blocking(move || -> ApiResult<String> {
        let folder = core.data_dir.join("assets").join("input");
        fs::create_dir_all(&folder).context("Cannot create the asset directory")?;
        if folder.canonicalize().ok().as_ref() != Some(&folder) {
            return Err(AppError::bad("The asset directory has moved"));
        }
        let id = format!("{:x}", Sha256::digest(&body));
        if find_input_asset(&core.data_dir, &id).is_some() {
            return Ok(id);
        }
        let mut temporary = tempfile::Builder::new()
            .suffix(&format!(".{extension}"))
            .tempfile_in(&folder)
            .context("Cannot stage the first frame")?;
        temporary
            .write_all(&body)
            .context("Cannot write the first frame")?;
        h3::validate_first_frame(temporary.path()).map_err(AppError::bad)?;
        temporary
            .as_file()
            .sync_all()
            .context("Cannot sync the first frame")?;
        if let Err(error) = temporary.persist_noclobber(folder.join(format!("{id}.{extension}")))
            && (error.error.kind() != std::io::ErrorKind::AlreadyExists
                || find_input_asset(&core.data_dir, &id).is_none())
        {
            return Err(anyhow::Error::from(error)
                .context("Cannot publish the first frame")
                .into());
        }
        Ok(id)
    })
    .await
    .context("Asset upload worker stopped")??;
    Ok((StatusCode::CREATED, Json(json!({"asset_id": id}))))
}

async fn get_asset(
    State(core): State<Arc<Core>>,
    RoutePath(id): RoutePath<String>,
    headers: HeaderMap,
) -> ApiResult<Response> {
    if let Some((path, media_type)) = find_input_asset(&core.data_dir, &id) {
        return media_response(path, media_type, None, &headers).await;
    }
    let (path, report) = core
        .lock_store()?
        .succeeded_output(&id)?
        .ok_or_else(|| AppError::missing("Video asset not found"))?;
    let size = report
        .get("output_bytes")
        .and_then(Value::as_u64)
        .ok_or_else(|| AppError::missing("Video receipt is unavailable"))?;
    if path.extension().and_then(|extension| extension.to_str()) != Some("mp4") {
        return Err(AppError::missing("Video asset not found"));
    }
    media_response(path, "video/mp4", Some(size), &headers).await
}

async fn media_response(
    path: PathBuf,
    media_type: &str,
    expected: Option<u64>,
    headers: &HeaderMap,
) -> ApiResult<Response> {
    if tokio::fs::canonicalize(&path).await.ok().as_ref() != Some(&path) {
        return Err(AppError::missing("Asset is unavailable"));
    }
    let mut file = tokio::fs::File::open(&path)
        .await
        .map_err(|_| AppError::missing("Asset is unavailable"))?;
    let metadata = file
        .metadata()
        .await
        .map_err(|_| AppError::missing("Asset is unavailable"))?;
    let size = metadata.len();
    if !metadata.is_file() || size == 0 || expected.is_some_and(|expected| size != expected) {
        return Err(AppError::missing("Asset has changed"));
    }
    let base = Response::builder()
        .header(header::CONTENT_TYPE, media_type)
        .header(header::ACCEPT_RANGES, "bytes");
    let response = if let Some(requested) = headers.get(header::RANGE) {
        let Some((start, end)) = requested
            .to_str()
            .ok()
            .and_then(|requested| byte_range(requested, size))
        else {
            return Ok(base
                .status(StatusCode::RANGE_NOT_SATISFIABLE)
                .header(header::CONTENT_RANGE, format!("bytes */{size}"))
                .body(Body::empty())
                .context("Cannot build a range response")?);
        };
        file.seek(SeekFrom::Start(start))
            .await
            .context("Cannot seek in asset")?;
        let length = end - start + 1;
        base.status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{size}"))
            .header(header::CONTENT_LENGTH, length)
            .body(Body::from_stream(ReaderStream::new(file.take(length))))
    } else {
        base.header(header::CONTENT_LENGTH, size)
            .body(Body::from_stream(ReaderStream::new(file)))
    };
    Ok(response.context("Cannot build an asset response")?)
}

fn byte_range(header: &str, size: u64) -> Option<(u64, u64)> {
    let (start, end) = header.strip_prefix("bytes=")?.split_once('-')?;
    let (start, end) = if start.is_empty() {
        let suffix = end.parse::<u64>().ok()?;
        (size.saturating_sub(suffix), size.checked_sub(1)?)
    } else {
        (
            start.parse().ok()?,
            if end.is_empty() {
                size.checked_sub(1)?
            } else {
                end.parse::<u64>().ok()?.min(size.checked_sub(1)?)
            },
        )
    };
    (start <= end).then_some((start, end))
}
