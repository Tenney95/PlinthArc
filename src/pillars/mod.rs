pub mod h3;
pub mod z_image;

use crate::{local_folders, plugins::Registry, store::Settings};
use anyhow::{Context, Result};
use serde::Serialize;
use serde_json::Value;
use std::{
    collections::BTreeMap,
    fmt,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
};

pub const MAX_INPUT_BYTES: usize = 64 * 1024 * 1024;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PillarErrorKind {
    BadRequest,
    NotFound,
    Conflict,
    ServiceUnavailable,
    Internal,
}

#[derive(Debug)]
pub struct PillarError {
    pub kind: PillarErrorKind,
    pub message: String,
    pub detail: Option<(&'static str, &'static str)>,
}

impl PillarError {
    pub fn new(kind: PillarErrorKind, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
            detail: None,
        }
    }

    pub fn at(
        kind: PillarErrorKind,
        code: &'static str,
        phase: &'static str,
        error: impl fmt::Display,
    ) -> Self {
        Self {
            kind,
            message: error.to_string(),
            detail: Some((code, phase)),
        }
    }

    pub fn bad(error: impl fmt::Display) -> Self {
        Self::new(PillarErrorKind::BadRequest, error.to_string())
    }

    pub fn conflict(message: impl Into<String>) -> Self {
        Self::new(PillarErrorKind::Conflict, message)
    }

    pub fn unavailable(message: impl Into<String>) -> Self {
        Self::new(PillarErrorKind::ServiceUnavailable, message)
    }
}

impl fmt::Display for PillarError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.message)
    }
}

impl From<anyhow::Error> for PillarError {
    fn from(error: anyhow::Error) -> Self {
        Self::new(PillarErrorKind::Internal, error.to_string())
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct CatalogEntry {
    pub model_digest: String,
    pub model_id: String,
    pub profile_id: String,
    pub components: BTreeMap<String, String>,
    pub component_names: BTreeMap<String, String>,
    pub operations: Vec<&'static str>,
    pub ready: bool,
}

pub struct PillarContext<'a> {
    pub data_dir: &'a Path,
    pub engine: Option<&'a Path>,
    pub settings: &'a Settings,
    pub(crate) plugins: Option<&'a Mutex<Registry>>,
    pub h3_engine_ready: &'a OnceLock<()>,
}

pub type RunExecutor = Box<dyn FnOnce() -> Result<String> + Send + 'static>;

pub struct MaterializedRun {
    pub output_path: PathBuf,
    pub execute: RunExecutor,
}

pub trait PreparedPlan: Send {
    fn materialize(self: Box<Self>, run_id: &str) -> Result<MaterializedRun, PillarError>;
}

pub trait Pillar: Send + Sync {
    fn id(&self) -> &'static str;
    fn family(&self) -> &'static str;
    fn operations(&self) -> &'static [&'static str];
    fn matches_run_payload(&self, payload: &Value) -> bool;
    fn canonical_request_body(&self, payload: &Value) -> Result<String, PillarError>;
    fn catalog_entries(&self, ctx: &PillarContext<'_>) -> Result<Vec<CatalogEntry>, PillarError>;

    fn preflight(&self, _ctx: &PillarContext<'_>, _payload: &Value) -> Result<(), PillarError> {
        Err(PillarError::bad(format!(
            "Pillar {} does not support standalone preflight",
            self.id()
        )))
    }

    fn prepare_plan(
        &self,
        ctx: &PillarContext<'_>,
        payload: Value,
    ) -> Result<Box<dyn PreparedPlan>, PillarError>;
}

pub struct PillarRegistry {
    pillars: Vec<Box<dyn Pillar>>,
}

impl Default for PillarRegistry {
    fn default() -> Self {
        Self {
            pillars: vec![Box::new(h3::H3Pillar), Box::new(z_image::ZImagePillar)],
        }
    }
}

impl PillarRegistry {
    pub fn list(&self) -> &[Box<dyn Pillar>] {
        &self.pillars
    }

    pub fn resolve_run(&self, payload: &Value) -> Result<&dyn Pillar, PillarError> {
        self.pillars
            .iter()
            .find(|pillar| pillar.matches_run_payload(payload))
            .map(|pillar| pillar.as_ref())
            .ok_or_else(|| PillarError::bad("No registered Pillar can handle this run payload"))
    }

    pub fn resolve_by_id(&self, id: &str) -> Option<&dyn Pillar> {
        self.pillars
            .iter()
            .find(|pillar| pillar.id() == id)
            .map(|pillar| pillar.as_ref())
    }

    pub fn catalog(&self, ctx: &PillarContext<'_>) -> Result<Vec<CatalogEntry>, PillarError> {
        let mut entries = Vec::new();
        for pillar in &self.pillars {
            entries.extend(pillar.catalog_entries(ctx)?);
        }
        Ok(entries)
    }
}

pub(crate) fn validated_directory(value: &str, label: &str) -> Result<String> {
    if value.is_empty() {
        return Ok(String::new());
    }
    let path = local_folders::existing_directory(Path::new(value), label)?;
    Ok(path
        .to_str()
        .context("directory path must be UTF-8")?
        .to_owned())
}

pub(crate) fn has_manifest(directory: &str) -> bool {
    !directory.is_empty()
        && Path::new(directory)
            .join("model.json")
            .symlink_metadata()
            .is_ok_and(|metadata| metadata.is_file())
}

pub(crate) fn find_input_asset(data_dir: &Path, id: &str) -> Option<(PathBuf, &'static str)> {
    if id.len() != 64
        || !id
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    {
        return None;
    }
    let folder = data_dir.join("assets").join("input");
    [
        ("png", "image/png"),
        ("jpg", "image/jpeg"),
        ("wav", "audio/wav"),
        ("mp4", "video/mp4"),
        ("webm", "video/webm"),
        ("avi", "video/x-msvideo"),
    ]
        .into_iter()
        .find_map(|(extension, media_type)| {
            let path = folder.join(format!("{id}.{extension}"));
            let metadata = path.symlink_metadata().ok()?;
            (metadata.is_file()
                && metadata.len() <= MAX_INPUT_BYTES as u64
                && path.canonicalize().ok().as_ref() == Some(&path)
                && crate::model::hash_file(&path).is_ok_and(|(_, digest)| digest == id))
            .then_some((path, media_type))
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn default_registry_routes_image_and_video_payloads_to_distinct_pillars() {
        let registry = PillarRegistry::default();
        assert_eq!(registry.list().len(), 2);

        let image = json!({"prompt": "sunrise", "width": 512, "height": 512, "steps": 8, "seed": 42});
        let video = json!({"operation": "video.text_to_video@1"});

        let image_pillar = registry.resolve_run(&image).unwrap();
        let video_pillar = registry.resolve_run(&video).unwrap();
        assert_eq!(image_pillar.id(), "z-image-turbo");
        assert_eq!(image_pillar.family(), "z-image");
        assert_eq!(video_pillar.id(), "minimax-h3");
        assert_eq!(video_pillar.family(), "h3");
    }
}
