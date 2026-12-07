use super::state::{ApiResult, AppError, Core};
use crate::{
    pillars::CatalogEntry,
    store::{ReplayLookup, Run},
};
use anyhow::Context;
use axum::{
    Json, Router,
    body::Body,
    extract::{Path as RoutePath, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde_json::{Value, json};
use std::sync::Arc;
use tokio_util::io::ReaderStream;
use uuid::Uuid;

pub(super) fn routes() -> Router<Arc<Core>> {
    Router::new()
        .route("/models", get(list_models))
        .route("/preflight", post(preflight))
        .route("/runs", get(list_runs).post(start_run))
        .route("/runs/{id}", get(get_run))
        .route("/runs/{id}/image", get(get_image))
}

async fn list_models(State(core): State<Arc<Core>>) -> ApiResult<Json<Vec<CatalogEntry>>> {
    tokio::task::spawn_blocking(move || -> ApiResult<Json<Vec<CatalogEntry>>> {
        let settings = core.lock_store()?.load_settings()?;
        let ctx = core.pillar_context(&settings);
        let entries = core.pillars.catalog(&ctx)?;
        Ok(Json(entries))
    })
    .await
    .context("Model catalog worker stopped unexpectedly")?
}

async fn preflight(
    State(core): State<Arc<Core>>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    tokio::task::spawn_blocking(move || -> ApiResult<()> {
        let settings = core.lock_store()?.load_settings()?;
        let ctx = core.pillar_context(&settings);
        let pillar = core.pillars.resolve_run(&payload)?;
        pillar.preflight(&ctx, &payload)?;
        Ok(())
    })
    .await
    .context("Preflight worker stopped unexpectedly")??;
    Ok(Json(json!({ "ready": true })))
}

async fn list_runs(State(core): State<Arc<Core>>) -> ApiResult<Json<Vec<Run>>> {
    let runs = core.lock_store()?.list_runs()?;
    Ok(Json(runs))
}

async fn get_run(
    State(core): State<Arc<Core>>,
    RoutePath(id): RoutePath<String>,
) -> ApiResult<Json<Run>> {
    let run = core
        .lock_store()?
        .get_run(&id)?
        .ok_or_else(|| AppError::missing("Run not found"))?;
    Ok(Json(run))
}

async fn start_run(
    State(core): State<Arc<Core>>,
    headers: HeaderMap,
    Json(payload): Json<Value>,
) -> ApiResult<(StatusCode, Json<Run>)> {
    let key = headers
        .get("idempotency-key")
        .and_then(|value| value.to_str().ok())
        .filter(|value| Uuid::parse_str(value).is_ok())
        .ok_or_else(|| AppError::bad("A UUID Idempotency-Key is required"))?
        .to_owned();

    let (pillar_id, body) = {
        let pillar = core.pillars.resolve_run(&payload)?;
        let body = pillar.canonical_request_body(&payload)?;
        (pillar.id(), body)
    };

    if let Some(run) = check_replay(&core, &key, &body)? {
        return Ok((StatusCode::OK, Json(run)));
    }

    let plan_core = Arc::clone(&core);
    let plan = tokio::task::spawn_blocking(move || -> ApiResult<_> {
        let settings = plan_core.lock_store()?.load_settings()?;
        let ctx = plan_core.pillar_context(&settings);
        let pillar = plan_core
            .pillars
            .resolve_by_id(pillar_id)
            .ok_or_else(|| AppError::bad("Pillar is unavailable"))?;
        Ok(pillar.prepare_plan(&ctx, payload)?)
    })
    .await
    .context("Run preparation worker stopped unexpectedly")??;

    let store = core.lock_store()?;
    match store.replay_run(&key, &body)? {
        ReplayLookup::Match(run) => return Ok((StatusCode::OK, Json(run))),
        ReplayLookup::Conflict => {
            return Err(AppError::new(
                StatusCode::CONFLICT,
                "Submission key already used with different parameters",
            ));
        }
        ReplayLookup::Miss => {}
    }
    if store.has_running_run()? {
        return Err(AppError::new(
            StatusCode::CONFLICT,
            "Another generation is already running",
        ));
    }

    let id = Uuid::new_v4().to_string();
    let materialized = plan.materialize(&id)?;
    let run = store.insert_run(&id, &key, &body, &materialized.output_path)?;
    drop(store);

    let execute = materialized.execute;
    let worker_core = Arc::clone(&core);
    tokio::spawn(async move {
        let outcome = match tokio::task::spawn_blocking(execute).await {
            Ok(result) => result,
            Err(error) => Err(error).context("generation worker stopped unexpectedly"),
        };
        if let Err(error) = finish_run(&worker_core, &id, outcome) {
            eprintln!("Could not record result for {id}: {error}");
        }
    });

    Ok((StatusCode::ACCEPTED, Json(run)))
}

fn check_replay(core: &Core, key: &str, body: &str) -> ApiResult<Option<Run>> {
    match core.lock_store()?.replay_run(key, body)? {
        ReplayLookup::Match(run) => Ok(Some(run)),
        ReplayLookup::Conflict => Err(AppError::new(
            StatusCode::CONFLICT,
            "Submission key already used with different parameters",
        )),
        ReplayLookup::Miss => Ok(None),
    }
}

fn finish_run(core: &Core, id: &str, outcome: anyhow::Result<String>) -> ApiResult<()> {
    core.lock_store()?.finish_run(id, outcome)?;
    Ok(())
}

async fn get_image(
    State(core): State<Arc<Core>>,
    RoutePath(id): RoutePath<String>,
) -> ApiResult<Response> {
    let (path, report) = core
        .lock_store()?
        .succeeded_output(&id)?
        .ok_or_else(|| AppError::missing("Image not found"))?;
    let expected_size = report
        .get("output_bytes")
        .and_then(Value::as_u64)
        .ok_or_else(|| AppError::missing("Image receipt is missing"))?;
    if path.extension().and_then(|ext| ext.to_str()) != Some("png") {
        return Err(AppError::missing("Image not found"));
    }
    if tokio::fs::canonicalize(&path).await.ok().as_ref() != Some(&path) {
        return Err(AppError::missing("Image has moved or is unavailable"));
    }
    let file = tokio::fs::File::open(&path)
        .await
        .map_err(|_| AppError::missing("Image is unavailable"))?;
    let metadata = file
        .metadata()
        .await
        .map_err(|_| AppError::missing("Image is unavailable"))?;
    if !metadata.is_file() || metadata.len() != expected_size {
        return Err(AppError::missing("Image has changed or is unavailable"));
    }
    Ok((
        [
            (header::CONTENT_TYPE, "image/png".to_owned()),
            (header::CONTENT_LENGTH, expected_size.to_string()),
        ],
        Body::from_stream(ReaderStream::new(file)),
    )
        .into_response())
}
