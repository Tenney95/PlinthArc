use super::{
    CatalogEntry, MaterializedRun, Pillar, PillarContext, PillarError, PillarErrorKind,
    PreparedPlan, find_input_asset, has_manifest, validated_directory,
};
use crate::{
    model,
    plugins::InstalledPlugin,
    sd_cli::{self, ImageInput},
};
use anyhow::Context;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};

const OPERATIONS: [&str; 1] = [model::OPERATION];

#[derive(Clone, Deserialize, Serialize)]
pub(crate) struct ImageRunRequest {
    #[serde(flatten)]
    pub(crate) input: ImageInput,
    #[serde(default)]
    pub(crate) offload_to_cpu: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) plugin_id: Option<String>,
}

enum RunModel {
    Legacy(PathBuf),
    Plugin(InstalledPlugin),
}

struct ZImagePlan {
    model: RunModel,
    engine: PathBuf,
    backend: String,
    output_dir: PathBuf,
    request: ImageRunRequest,
    ref_image_paths: Vec<PathBuf>,
}

impl PreparedPlan for ZImagePlan {
    fn materialize(self: Box<Self>, run_id: &str) -> Result<MaterializedRun, PillarError> {
        let output = self.output_dir.join(format!("plintharc-{run_id}.png"));
        let output_for_worker = output.clone();
        let model = self.model;
        let engine = self.engine;
        let backend = self.backend;
        let request = self.request;
        let ref_image_paths = self.ref_image_paths;
        Ok(MaterializedRun {
            output_path: output,
            execute: Box::new(move || {
                let report = match model {
                    RunModel::Legacy(manifest) => sd_cli::generate_from_manifest(
                        &manifest,
                        &engine,
                        &backend,
                        request.offload_to_cpu,
                        &output_for_worker,
                        request.input,
                        &ref_image_paths,
                    )?,
                    RunModel::Plugin(plugin) => sd_cli::generate_with_plugin(
                        &plugin,
                        &engine,
                        &backend,
                        request.offload_to_cpu,
                        &output_for_worker,
                        request.input.generation,
                        request.input.ref_images,
                        &ref_image_paths,
                    )?,
                };
                serde_json::to_string(&report).context("could not serialize the run report")
            }),
        })
    }
}

pub struct ZImagePillar;

impl Pillar for ZImagePillar {
    fn id(&self) -> &'static str {
        model::PIPELINE_ID
    }

    fn family(&self) -> &'static str {
        "z-image"
    }

    fn operations(&self) -> &'static [&'static str] {
        &OPERATIONS
    }

    fn matches_run_payload(&self, payload: &Value) -> bool {
        payload.get("operation").is_none()
    }

    fn canonical_request_body(&self, payload: &Value) -> Result<String, PillarError> {
        let request: ImageRunRequest =
            serde_json::from_value(payload.clone()).map_err(PillarError::bad)?;
        serde_json::to_string(&request).map_err(|error| PillarError::from(anyhow::Error::from(error)))
    }

    fn catalog_entries(&self, ctx: &PillarContext<'_>) -> Result<Vec<CatalogEntry>, PillarError> {
        let model_dir = &ctx.settings.model_dir;
        if has_manifest(model_dir)
            && let Ok(summary) = model::manifest_summary(&Path::new(model_dir).join("model.json"))
        {
            return Ok(vec![CatalogEntry {
                model_digest: summary.model_digest.clone(),
                model_id: summary.model_id.clone(),
                profile_id: summary.pipeline_id.clone(),
                components: summary.digests(),
                component_names: summary
                    .component_names()
                    .into_iter()
                    .map(|(k, v)| (k.to_owned(), v))
                    .collect(),
                operations: vec![model::OPERATION],
                ready: ctx.engine.is_some_and(Path::is_file)
                    && model::check_package(Path::new(model_dir), &summary.model_digest).is_ok(),
            }]);
        }
        Ok(Vec::new())
    }

    fn prepare_plan(
        &self,
        ctx: &PillarContext<'_>,
        payload: Value,
    ) -> Result<Box<dyn PreparedPlan>, PillarError> {
        let request: ImageRunRequest =
            serde_json::from_value(payload).map_err(PillarError::bad)?;
        request
            .input
            .validate(request.offload_to_cpu)
            .map_err(PillarError::bad)?;
        if request.plugin_id.is_some() && request.input.wiring.is_some() {
            return Err(PillarError::bad("wiring is not supported for plugin runs"));
        }
        let plugin = if let Some(id) = &request.plugin_id {
            let unavailable =
                || PillarError::conflict("The selected plugin is disabled or unavailable");
            let registry = ctx
                .plugins
                .and_then(|plugins| plugins.lock().ok())
                .ok_or_else(|| PillarError::unavailable("The plugin registry is unavailable"))?;
            let selected = registry
                .get(id)
                .filter(|entry| entry.enabled)
                .cloned()
                .ok_or_else(unavailable)?;
            drop(registry);
            selected.check_available().map_err(|_| unavailable())?;
            Some(selected)
        } else {
            None
        };
        let engine = ctx.engine.map(Path::to_path_buf).ok_or_else(|| {
            PillarError::bad("Set PLINTHARC_ENGINE or start the web service with --engine")
        })?;
        if plugin.is_none()
            && (!has_manifest(&ctx.settings.model_dir) || ctx.settings.output_dir.is_empty())
        {
            return Err(PillarError::bad(
                "Set an output directory and a model directory containing model.json",
            ));
        }
        if ctx.settings.output_dir.is_empty() {
            return Err(PillarError::bad("Set an output directory"));
        }
        let output_dir = validated_directory(&ctx.settings.output_dir, "Output directory")
            .map_err(PillarError::bad)?;
        let model_dir = plugin
            .is_none()
            .then(|| validated_directory(&ctx.settings.model_dir, "Model directory"))
            .transpose()
            .map_err(PillarError::bad)?;
        if output_dir != ctx.settings.output_dir
            || model_dir
                .as_ref()
                .is_some_and(|dir| dir != &ctx.settings.model_dir)
        {
            return Err(PillarError::bad(
                "A configured directory has moved. Save its current path in Settings",
            ));
        }
        let model = match plugin {
            Some(plugin) => RunModel::Plugin(plugin),
            None => {
                let manifest = Path::new(&ctx.settings.model_dir).join("model.json");
                if let Some(wiring) = &request.input.wiring {
                    let summary = model::manifest_summary(&manifest).map_err(PillarError::bad)?;
                    wiring
                        .validate(&summary.digests())
                        .map_err(PillarError::bad)?;
                }
                RunModel::Legacy(manifest)
            }
        };
        let mut ref_image_paths = Vec::with_capacity(request.input.ref_images.len());
        for id in &request.input.ref_images {
            let (path, media_type) = find_input_asset(ctx.data_dir, id).ok_or_else(|| {
                PillarError::new(PillarErrorKind::NotFound, "Reference image asset is unavailable")
            })?;
            if media_type != "image/png" && media_type != "image/jpeg" {
                return Err(PillarError::bad("Reference image must be PNG or JPEG"));
            }
            ref_image_paths.push(path);
        }
        Ok(Box::new(ZImagePlan {
            model,
            engine,
            backend: ctx.settings.backend.clone(),
            output_dir: PathBuf::from(output_dir),
            request,
            ref_image_paths,
        }))
    }
}
