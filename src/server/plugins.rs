use super::state::{ApiResult, AppError, Core};
use crate::plugins::{InstalledPlugin, PluginView};
use anyhow::Context;
use axum::{
    Json, Router,
    extract::{Path as RoutePath, State, rejection::JsonRejection},
    http::StatusCode,
    routing::{get, patch},
};
use serde::Deserialize;
use std::{path::Path, sync::Arc};

pub(super) fn routes() -> Router<Arc<Core>> {
    Router::new()
        .route("/plugins", get(list_plugins).post(install_plugin))
        .route(
            "/plugins/{id}",
            patch(update_plugin).delete(uninstall_plugin),
        )
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct InstallPlugin {
    directory: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UpdatePlugin {
    enabled: bool,
}

async fn list_plugins(State(core): State<Arc<Core>>) -> ApiResult<Json<Vec<PluginView>>> {
    let plugins = core.lock_plugins()?.entries().to_vec();
    let entries =
        tokio::task::spawn_blocking(move || plugins.iter().map(InstalledPlugin::view).collect())
            .await
            .context("could not check installed plugins")?;
    Ok(Json(entries))
}

async fn install_plugin(
    State(core): State<Arc<Core>>,
    input: std::result::Result<Json<InstallPlugin>, JsonRejection>,
) -> ApiResult<(StatusCode, Json<PluginView>)> {
    drop(core.lock_plugins()?);
    let Json(input) = input.map_err(|error| {
        let status = if error.status() == StatusCode::PAYLOAD_TOO_LARGE {
            StatusCode::PAYLOAD_TOO_LARGE
        } else {
            StatusCode::BAD_REQUEST
        };
        AppError::new(status, "Provide a plugin directory")
    })?;
    let (plugin, view) = tokio::task::spawn_blocking(move || {
        let plugin = InstalledPlugin::verify(Path::new(&input.directory))?;
        let view = plugin.view();
        Ok::<_, anyhow::Error>((plugin, view))
    })
    .await
    .context("plugin verification worker stopped unexpectedly")?
    .map_err(|_| AppError::bad("Select a valid model package directory containing model.json"))?;
    if !core.lock_plugins()?.insert(plugin)? {
        return Err(AppError::new(
            StatusCode::CONFLICT,
            "Plugin already installed",
        ));
    }
    Ok((StatusCode::CREATED, Json(view)))
}

async fn update_plugin(
    State(core): State<Arc<Core>>,
    RoutePath(id): RoutePath<String>,
    Json(input): Json<UpdatePlugin>,
) -> ApiResult<Json<PluginView>> {
    let plugin = core
        .lock_plugins()?
        .set_enabled(&id, input.enabled)?
        .ok_or_else(|| AppError::missing("Plugin not found"))?;
    let view = tokio::task::spawn_blocking(move || plugin.view())
        .await
        .context("could not check installed plugin")?;
    Ok(Json(view))
}

async fn uninstall_plugin(
    State(core): State<Arc<Core>>,
    RoutePath(id): RoutePath<String>,
) -> ApiResult<StatusCode> {
    if !core.lock_plugins()?.remove(&id)? {
        return Err(AppError::missing("Plugin not found"));
    }
    Ok(StatusCode::NO_CONTENT)
}
