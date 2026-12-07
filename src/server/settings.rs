use super::state::{ApiResult, AppError, Core};
use crate::{
    local_folders,
    pillars::{has_manifest, validated_directory},
    store::Settings,
};
use anyhow::Context;
use axum::{
    Json, Router,
    extract::State,
    http::StatusCode,
    routing::{get, post},
};
use serde::{Deserialize, Serialize};
use std::{
    path::Path,
    sync::{Arc, Mutex},
};

pub(super) fn routes() -> Router<Arc<Core>> {
    Router::new()
        .route("/settings", get(get_settings).put(put_settings))
        .route("/settings/directories/choose", post(choose_directory))
        .route("/settings/directories/open", post(open_directory))
}

#[derive(Serialize)]
struct SettingsView {
    #[serde(flatten)]
    settings: Settings,
    engine: String,
    model_ready: bool,
    engine_ready: bool,
}

fn settings_view(core: &Core, settings: Settings) -> SettingsView {
    SettingsView {
        model_ready: has_manifest(&settings.model_dir),
        engine_ready: core.engine.as_deref().is_some_and(Path::is_file),
        engine: core
            .engine
            .as_deref()
            .map_or_else(String::new, |path| path.display().to_string()),
        settings,
    }
}

async fn get_settings(State(core): State<Arc<Core>>) -> ApiResult<Json<SettingsView>> {
    let settings = core.lock_store()?.load_settings()?;
    Ok(Json(settings_view(&core, settings)))
}

#[derive(Deserialize)]
struct ChooseDirectory {
    start: Option<String>,
}

#[derive(Serialize)]
struct DirectoryChoice {
    path: Option<String>,
}

#[derive(Deserialize)]
struct OpenDirectory {
    path: String,
}

#[derive(Serialize)]
struct DirectoryOpened {
    opened: bool,
}

static FOLDER_PICKER: Mutex<()> = Mutex::new(());

async fn choose_directory(
    Json(request): Json<ChooseDirectory>,
) -> ApiResult<Json<DirectoryChoice>> {
    let path = tokio::task::spawn_blocking(move || {
        let _picker = FOLDER_PICKER
            .try_lock()
            .map_err(|_| AppError::new(StatusCode::CONFLICT, "A folder picker is already open"))?;
        local_folders::choose(request.start.as_deref()).map_err(desktop_folder_error)
    })
    .await
    .context("folder picker worker stopped")??;
    Ok(Json(DirectoryChoice { path }))
}

async fn open_directory(Json(request): Json<OpenDirectory>) -> ApiResult<Json<DirectoryOpened>> {
    tokio::task::spawn_blocking(move || {
        let path = local_folders::desktop_directory(&request.path).map_err(AppError::bad)?;
        local_folders::open(&path).map_err(desktop_folder_error)
    })
    .await
    .context("folder opener worker stopped")??;
    Ok(Json(DirectoryOpened { opened: true }))
}

fn desktop_folder_error(error: anyhow::Error) -> AppError {
    AppError::new(StatusCode::SERVICE_UNAVAILABLE, error.to_string())
}

async fn put_settings(
    State(core): State<Arc<Core>>,
    Json(mut settings): Json<Settings>,
) -> ApiResult<Json<SettingsView>> {
    settings.model_dir =
        validated_directory(&settings.model_dir, "Model directory").map_err(AppError::bad)?;
    settings.output_dir =
        validated_directory(&settings.output_dir, "Output directory").map_err(AppError::bad)?;
    settings.backend = settings.backend.trim().to_owned();
    if settings.backend.is_empty()
        || settings.backend.len() > 40
        || !settings
            .backend
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        return Err(AppError::bad(
            "Enter one device name shown by sd-cli --list-devices",
        ));
    }
    if !settings.output_dir.is_empty() {
        tempfile::NamedTempFile::new_in(&settings.output_dir)
            .map_err(|error| AppError::bad(format!("Output directory is not writable: {error}")))?;
    }
    core.lock_store()?.save_settings(&settings)?;
    Ok(Json(settings_view(&core, settings)))
}
