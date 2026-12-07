mod assets;
mod model_setup;
mod plugins;
mod runs;
mod settings;
mod state;

use crate::{
    model_setup::DownloadManager, pillars::PillarRegistry, plugins::Registry, store::Store,
};
use anyhow::{Context, Result, ensure};
use axum::{
    Router,
    extract::{DefaultBodyLimit, Request, State},
    http::{HeaderValue, Method, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
};
use state::{AppError, Core};
use std::{
    fs::{self, File, OpenOptions},
    net::{Ipv4Addr, TcpListener},
    path::{Path, PathBuf},
    sync::{Arc, Mutex, OnceLock},
};
use tower_http::services::ServeDir;

pub const DEFAULT_PORT: u16 = 47361;

pub struct ServerConfig {
    pub data_dir: PathBuf,
    pub ui_dir: PathBuf,
    pub engine: Option<PathBuf>,
    pub port: u16,
}

pub struct LocalServer {
    listener: TcpListener,
    origin: String,
    app: Router,
}

pub fn default_data_dir() -> Result<PathBuf> {
    Ok(dirs::data_local_dir()
        .context("could not locate your local application data directory")?
        .join("PlinthArc"))
}

impl LocalServer {
    pub fn bind(config: ServerConfig) -> Result<Self> {
        let ui_dir = config.ui_dir.canonicalize().with_context(|| {
            format!(
                "build the Arc interface before starting the server ({})",
                config.ui_dir.display()
            )
        })?;
        ensure!(
            ui_dir.join("index.html").is_file(),
            "Arc build is missing index.html"
        );
        let engine = config
            .engine
            .map(|path| {
                let engine = path.canonicalize().with_context(|| {
                    format!("could not open configured sd-cli at {}", path.display())
                })?;
                ensure!(engine.is_file(), "the configured sd-cli must be a file");
                Ok(engine)
            })
            .transpose()?;

        let owner = lock_data_dir(&config.data_dir)?;
        let plugins = match Registry::open(&config.data_dir) {
            Ok(registry) => Some(Mutex::new(registry)),
            Err(error) => {
                eprintln!("Arc plugin registry is unavailable: {error}");
                None
            }
        };
        let store = Store::open(&config.data_dir.join("arc.sqlite3"))?;

        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, config.port))
            .context("cannot bind the local Arc server")?;
        listener.set_nonblocking(true)?;
        let host = listener.local_addr()?.to_string();
        let origin = format!("http://{host}");
        let state = Arc::new(Core {
            store: Mutex::new(store),
            plugins,
            pillars: PillarRegistry::default(),
            downloads: Arc::new(DownloadManager::default()),
            engine,
            h3_engine_ready: OnceLock::new(),
            data_dir: config.data_dir.canonicalize()?,
            _owner: owner,
        });
        let api = Router::new()
            .merge(settings::routes())
            .merge(model_setup::routes())
            .merge(plugins::routes())
            .merge(runs::routes())
            .merge(assets::routes())
            .fallback(api_not_found)
            .layer(DefaultBodyLimit::max(64 * 1024))
            .with_state(state);
        let app = Router::new()
            .nest("/api/v1", api)
            .fallback_service(ServeDir::new(ui_dir))
            .layer(middleware::from_fn_with_state(
                (host, origin.clone()),
                local_origin,
            ));
        Ok(Self {
            listener,
            origin,
            app,
        })
    }

    pub fn origin(&self) -> &str {
        &self.origin
    }

    pub async fn run(self) -> Result<()> {
        axum::serve(tokio::net::TcpListener::from_std(self.listener)?, self.app).await?;
        Ok(())
    }
}

pub fn lock_data_dir(path: &Path) -> Result<File> {
    fs::create_dir_all(path)?;
    let owner = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(path.join("owner.lock"))?;
    owner
        .try_lock()
        .context("this PlinthArc data directory is already in use")?;
    Ok(owner)
}

async fn local_origin(
    State((host, origin)): State<(String, String)>,
    request: Request,
    next: Next,
) -> Response {
    let headers = request.headers();
    if headers
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
        != Some(host.as_str())
    {
        return AppError::new(StatusCode::MISDIRECTED_REQUEST, "Use the local Arc URL")
            .into_response();
    }
    let read_only = matches!(*request.method(), Method::GET | Method::HEAD);
    let api = request.uri().path().starts_with("/api/v1/");
    let cross_site = headers
        .get("sec-fetch-site")
        .is_some_and(|value| value == "cross-site");
    if (api && cross_site)
        || (!read_only
            && headers
                .get(header::ORIGIN)
                .and_then(|value| value.to_str().ok())
                != Some(origin.as_str()))
    {
        return AppError::new(
            StatusCode::FORBIDDEN,
            "The request must come from this Arc page",
        )
        .into_response();
    }
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    if api {
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        "cross-origin-resource-policy",
        HeaderValue::from_static("same-origin"),
    );
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        ),
    );
    response
}

async fn api_not_found() -> AppError {
    AppError::missing("API route not found")
}
