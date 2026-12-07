use crate::{
    model_setup::DownloadManager,
    pillars::{PillarContext, PillarError, PillarErrorKind, PillarRegistry},
    plugins::Registry,
    store::{Settings, Store},
};
use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use std::{
    fs::File,
    path::PathBuf,
    sync::{Arc, Mutex, MutexGuard, OnceLock},
};

pub(super) struct Core {
    pub(super) store: Mutex<Store>,
    pub(super) plugins: Option<Mutex<Registry>>,
    pub(super) pillars: PillarRegistry,
    pub(super) downloads: Arc<DownloadManager>,
    pub(super) engine: Option<PathBuf>,
    pub(super) h3_engine_ready: OnceLock<()>,
    pub(super) data_dir: PathBuf,
    pub(super) _owner: File,
}

impl Core {
    pub(super) fn lock_store(&self) -> ApiResult<MutexGuard<'_, Store>> {
        self.store.lock().map_err(|_| {
            AppError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "The Arc store is unavailable",
            )
        })
    }

    pub(super) fn lock_plugins(&self) -> ApiResult<MutexGuard<'_, Registry>> {
        self.plugins
            .as_ref()
            .and_then(|registry| registry.lock().ok())
            .ok_or_else(|| {
                AppError::new(
                    StatusCode::SERVICE_UNAVAILABLE,
                    "The plugin registry is unavailable",
                )
            })
    }

    pub(super) fn pillar_context<'a>(&'a self, settings: &'a Settings) -> PillarContext<'a> {
        PillarContext {
            data_dir: &self.data_dir,
            engine: self.engine.as_deref(),
            settings,
            plugins: self.plugins.as_ref(),
            h3_engine_ready: &self.h3_engine_ready,
        }
    }
}

pub(super) type ApiResult<T> = std::result::Result<T, AppError>;

pub(super) struct AppError(StatusCode, String, Option<(&'static str, &'static str)>);

impl AppError {
    pub(super) fn new(status: StatusCode, message: impl Into<String>) -> Self {
        Self(status, message.into(), None)
    }

    pub(super) fn bad(error: impl std::fmt::Display) -> Self {
        Self::new(StatusCode::BAD_REQUEST, error.to_string())
    }

    pub(super) fn missing(message: &'static str) -> Self {
        Self::new(StatusCode::NOT_FOUND, message)
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.1)
    }
}

impl From<PillarError> for AppError {
    fn from(error: PillarError) -> Self {
        let status = match error.kind {
            PillarErrorKind::BadRequest => StatusCode::BAD_REQUEST,
            PillarErrorKind::NotFound => StatusCode::NOT_FOUND,
            PillarErrorKind::Conflict => StatusCode::CONFLICT,
            PillarErrorKind::ServiceUnavailable => StatusCode::SERVICE_UNAVAILABLE,
            PillarErrorKind::Internal => {
                eprintln!("Arc pillar error: {}", error.message);
                return Self::new(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "The Arc store could not complete the request",
                );
            }
        };
        Self(status, error.message, error.detail)
    }
}

impl From<anyhow::Error> for AppError {
    fn from(error: anyhow::Error) -> Self {
        eprintln!("Arc store error: {error}");
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "The Arc store could not complete the request",
        )
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let body = match self.2 {
            Some((code, phase)) => {
                serde_json::json!({ "error": self.1, "code": code, "phase": phase })
            }
            None => serde_json::json!({ "error": self.1 }),
        };
        (self.0, Json(body)).into_response()
    }
}
