use super::state::{ApiResult, AppError, Core};
use crate::{
    model,
    model_setup::{
        self, DownloadJobSnapshot, ModelSetupStatus, PACK_MINIMAX_H3_IMAGE, PACK_Z_IMAGE,
        RegisterOutcome, StartDownloadRequest,
    },
    plugins::InstalledPlugin,
};
use anyhow::Context;
use axum::{
    Json, Router,
    extract::{Query, State},
    http::StatusCode,
    routing::{get, post},
};
use serde::{Deserialize, Serialize};
use std::{path::Path, sync::Arc};

pub(super) fn routes() -> Router<Arc<Core>> {
    Router::new()
        .route("/model-setup/status", get(get_status))
        .route("/model-setup/init-dir", post(init_dir))
        .route("/model-setup/download", post(start_download))
        .route("/model-setup/download/cancel", post(cancel_download))
        .route("/model-setup/register", post(register_model))
}

#[derive(Deserialize)]
struct StatusQuery {
    target_dir: Option<String>,
}

async fn get_status(
    State(core): State<Arc<Core>>,
    Query(query): Query<StatusQuery>,
) -> ApiResult<Json<ModelSetupStatus>> {
    let target_dir = query.target_dir;
    let status = tokio::task::spawn_blocking(move || -> ApiResult<ModelSetupStatus> {
        let settings = core.lock_store()?.load_settings()?;
        let active_job = core.downloads.snapshot();
        Ok(model_setup::inspect_status(
            &core.data_dir,
            &settings.model_dir,
            target_dir.as_deref(),
            active_job,
        ))
    })
    .await
    .context("Model setup status worker stopped")??;
    Ok(Json(status))
}

#[derive(Deserialize)]
struct InitDirRequest {
    target_dir: String,
    #[serde(default)]
    pack_id: Option<String>,
}

#[derive(Serialize)]
struct InitDirResponse {
    target_dir: String,
}

async fn init_dir(
    State(_core): State<Arc<Core>>,
    Json(request): Json<InitDirRequest>,
) -> ApiResult<Json<InitDirResponse>> {
    let created = tokio::task::spawn_blocking(move || {
        model_setup::init_pack_directories(&request.target_dir, request.pack_id.as_deref())
            .map_err(AppError::bad)
    })
    .await
    .context("Model directory initializer stopped")??;
    Ok(Json(InitDirResponse {
        target_dir: created.display().to_string(),
    }))
}

fn persist_registered_outcome(core: &Core, outcome: &RegisterOutcome) -> anyhow::Result<()> {
    if outcome.pack_id == PACK_Z_IMAGE {
        let store = core
            .store
            .lock()
            .map_err(|_| anyhow::anyhow!("Arc store lock failed"))?;
        let mut settings = store.load_settings()?;
        settings.model_dir = outcome.target_dir.clone();
        store.save_settings(&settings)?;
    } else if outcome.pack_id == PACK_MINIMAX_H3_IMAGE
        && let Some(plugins_mutex) = &core.plugins
    {
        let plugin = InstalledPlugin::verify_manifest(
            Path::new(&outcome.target_dir),
            model::H3_IMAGE_MANIFEST_FILENAME,
        )?;
        let mut registry = plugins_mutex
            .lock()
            .map_err(|_| anyhow::anyhow!("Plugin registry lock failed"))?;
        if !registry.insert(plugin.clone())? {
            let _ = registry.set_enabled(&plugin.id, true)?;
        }
    }
    Ok(())
}

async fn start_download(
    State(core): State<Arc<Core>>,
    Json(request): Json<StartDownloadRequest>,
) -> ApiResult<(StatusCode, Json<DownloadJobSnapshot>)> {
    let core_for_cb = Arc::clone(&core);
    let on_registered = Arc::new(move |outcome: &RegisterOutcome| {
        persist_registered_outcome(&core_for_cb, outcome)
    });

    let snapshot = core
        .downloads
        .start(core.data_dir.clone(), request, on_registered)
        .map_err(|(code, msg)| {
            let status = StatusCode::from_u16(code).unwrap_or(StatusCode::BAD_REQUEST);
            AppError::new(status, msg)
        })?;
    Ok((StatusCode::ACCEPTED, Json(snapshot)))
}

#[derive(Serialize)]
struct CancelResponse {
    cancelled: bool,
}

async fn cancel_download(State(core): State<Arc<Core>>) -> ApiResult<Json<CancelResponse>> {
    Ok(Json(CancelResponse {
        cancelled: core.downloads.cancel(),
    }))
}

#[derive(Deserialize)]
struct RegisterRequest {
    pack_id: String,
    target_dir: String,
}

async fn register_model(
    State(core): State<Arc<Core>>,
    Json(request): Json<RegisterRequest>,
) -> ApiResult<Json<RegisterOutcome>> {
    let outcome = tokio::task::spawn_blocking(move || -> ApiResult<RegisterOutcome> {
        let outcome =
            model_setup::register_pack(&core.data_dir, &request.pack_id, &request.target_dir)
                .map_err(AppError::bad)?;
        persist_registered_outcome(&core, &outcome)?;
        Ok(outcome)
    })
    .await
    .context("Model registration worker stopped")??;
    Ok(Json(outcome))
}
