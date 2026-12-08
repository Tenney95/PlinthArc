use super::{
    CatalogEntry, MaterializedRun, Pillar, PillarContext, PillarError, PillarErrorKind,
    PreparedPlan, find_input_asset, validated_directory,
};
use crate::{
    h3::{self, H3Request, H3ResolvedInputs},
    h3_model::{self, H3Model},
    server::default_data_dir,
};
use anyhow::{Context, Result, ensure};
use serde_json::Value;
use std::{
    fs::{self, File, OpenOptions},
    path::{Path, PathBuf},
};

const OPERATIONS: [&str; 4] = [h3::T2V, h3::I2V, h3::FLF2V, h3::REF2VA];

struct H3Plan {
    request: H3Request,
    model: H3Model,
    engine: PathBuf,
    inputs: H3ResolvedInputs,
    output_dir: PathBuf,
}

impl PreparedPlan for H3Plan {
    fn materialize(self: Box<Self>, run_id: &str) -> Result<MaterializedRun, PillarError> {
        let device_owner = cuda_lease()?;
        let output_directory = self.output_dir.join("plintharc-runs");
        if !output_directory.is_dir() {
            fs::create_dir(&output_directory)
                .context("Cannot create the video output directory")?;
        }
        if output_directory.canonicalize().ok().as_ref() != Some(&output_directory) {
            return Err(PillarError::bad("The video output directory has moved"));
        }
        let run_directory = output_directory.join(run_id);
        fs::create_dir(&run_directory).context("Cannot create the video run directory")?;
        let output = run_directory.join("video.mp4");
        let output_for_worker = output.clone();
        let request = self.request;
        let model = self.model;
        let inputs = self.inputs;
        let engine = self.engine;

        Ok(MaterializedRun {
            output_path: output,
            execute: Box::new(move || {
                let _device_owner = device_owner;
                let report = h3::generate(&request, &model, &inputs, &engine, &output_for_worker)?;
                serde_json::to_string(&report).context("Cannot serialize the H3 receipt")
            }),
        })
    }
}

pub struct H3Pillar;

impl H3Pillar {
    fn prepare_h3_plan(ctx: &PillarContext<'_>, request: H3Request) -> Result<H3Plan, PillarError> {
        request.validate().map_err(|error| {
            PillarError::at(
                PillarErrorKind::BadRequest,
                "invalid_request",
                "preflight",
                error,
            )
        })?;
        if !cfg!(target_os = "windows") {
            return Err(PillarError::at(
                PillarErrorKind::BadRequest,
                "backend_unsupported",
                "preflight",
                "This H3 profile supports Windows CUDA only",
            ));
        }
        let model = h3_model::load(ctx.data_dir)?
            .filter(|model| model.model_digest == request.model_digest)
            .ok_or_else(|| {
                PillarError::at(
                    PillarErrorKind::NotFound,
                    "artifact_missing",
                    "preflight",
                    "The selected H3 model is not registered",
                )
            })?;
        model.check_available().map_err(|error| {
            PillarError::at(
                PillarErrorKind::BadRequest,
                "artifact_invalid",
                "preflight",
                error,
            )
        })?;
        let resolve_asset = |id: &str, label: &str| -> Result<PathBuf, PillarError> {
            find_input_asset(ctx.data_dir, id)
                .map(|(path, _)| path)
                .ok_or_else(|| {
                    PillarError::new(PillarErrorKind::NotFound, format!("{label} asset is unavailable"))
                })
        };
        let first_frame = request
            .inputs
            .first_frame
            .as_deref()
            .map(|id| resolve_asset(id, "First frame"))
            .transpose()?;
        let last_frame = request
            .inputs
            .last_frame
            .as_deref()
            .map(|id| resolve_asset(id, "Last frame"))
            .transpose()?;
        let ref_images = request
            .inputs
            .ref_images
            .iter()
            .map(|id| resolve_asset(id, "Reference image"))
            .collect::<Result<Vec<_>, _>>()?;
        let ref_audios = request
            .inputs
            .ref_audios
            .iter()
            .map(|id| resolve_asset(id, "Reference audio"))
            .collect::<Result<Vec<_>, _>>()?;
        let ref_videos = request
            .inputs
            .ref_videos
            .iter()
            .map(|id| resolve_asset(id, "Reference video"))
            .collect::<Result<Vec<_>, _>>()?;
        let inputs = H3ResolvedInputs {
            first_frame,
            last_frame,
            ref_images,
            ref_audios,
            ref_videos,
        };
        let engine = ctx.engine.map(Path::to_path_buf).ok_or_else(|| {
            PillarError::at(
                PillarErrorKind::BadRequest,
                "backend_unsupported",
                "preflight",
                "Configure the pinned Windows CUDA sd-cli engine",
            )
        })?;
        h3::check_engine(&engine).map_err(|error| {
            PillarError::at(
                PillarErrorKind::BadRequest,
                "backend_unsupported",
                "preflight",
                error,
            )
        })?;
        let output_dir = validated_directory(&ctx.settings.output_dir, "Output directory")
            .map_err(|error| {
                PillarError::at(
                    PillarErrorKind::BadRequest,
                    "output_unavailable",
                    "preflight",
                    error,
                )
            })?;
        if output_dir.is_empty() || output_dir != ctx.settings.output_dir {
            return Err(PillarError::at(
                PillarErrorKind::BadRequest,
                "output_unavailable",
                "preflight",
                "Save a writable output directory in Settings",
            ));
        }
        h3::check_media_tools(engine.parent().unwrap_or(ctx.data_dir)).map_err(|error| {
            PillarError::at(
                PillarErrorKind::BadRequest,
                "backend_unsupported",
                "preflight",
                error,
            )
        })?;
        let output_dir = PathBuf::from(output_dir);
        let run_root = output_dir.join("plintharc-runs");
        let publish_dir = if run_root.exists() {
            run_root.as_path()
        } else {
            output_dir.as_path()
        };
        check_publish_dir(publish_dir).map_err(|error| {
            PillarError::at(
                PillarErrorKind::BadRequest,
                "output_unavailable",
                "preflight",
                error,
            )
        })?;
        Ok(H3Plan {
            request,
            model,
            engine,
            inputs,
            output_dir,
        })
    }
}

impl Pillar for H3Pillar {
    fn id(&self) -> &'static str {
        "minimax-h3"
    }

    fn family(&self) -> &'static str {
        "h3"
    }

    fn operations(&self) -> &'static [&'static str] {
        &OPERATIONS
    }

    fn matches_run_payload(&self, payload: &Value) -> bool {
        payload.get("operation").is_some()
    }

    fn canonical_request_body(&self, payload: &Value) -> Result<String, PillarError> {
        let request: H3Request =
            serde_json::from_value(payload.clone()).map_err(PillarError::bad)?;
        serde_json::to_string(&request).map_err(|error| PillarError::from(anyhow::Error::from(error)))
    }

    fn catalog_entries(&self, ctx: &PillarContext<'_>) -> Result<Vec<CatalogEntry>, PillarError> {
        let model = h3_model::load(ctx.data_dir).map_err(|error| {
            PillarError::unavailable(format!("H3 model registration is unavailable: {error}"))
        })?;
        Ok(model
            .into_iter()
            .map(|model| CatalogEntry {
                model_digest: model.model_digest.clone(),
                model_id: model.model_id.clone(),
                profile_id: h3::PROFILE_ID.to_owned(),
                components: h3_model::component_digests(),
                component_names: model
                    .component_names()
                    .into_iter()
                    .map(|(k, v)| (k.to_owned(), v))
                    .collect(),
                operations: vec![h3::T2V, h3::I2V, h3::FLF2V, h3::REF2VA],
                ready: model.check_available().is_ok() && h3_engine_ready(ctx),
            })
            .collect())
    }

    fn preflight(&self, ctx: &PillarContext<'_>, payload: &Value) -> Result<(), PillarError> {
        let request: H3Request =
            serde_json::from_value(payload.clone()).map_err(PillarError::bad)?;
        Self::prepare_h3_plan(ctx, request)?;
        Ok(())
    }

    fn prepare_plan(
        &self,
        ctx: &PillarContext<'_>,
        payload: Value,
    ) -> Result<Box<dyn PreparedPlan>, PillarError> {
        let request: H3Request = serde_json::from_value(payload).map_err(PillarError::bad)?;
        let plan = Self::prepare_h3_plan(ctx, request)?;
        Ok(Box::new(plan))
    }
}

fn h3_engine_ready(ctx: &PillarContext<'_>) -> bool {
    if ctx.h3_engine_ready.get().is_some() {
        return true;
    }
    if cfg!(windows)
        && ctx
            .engine
            .is_some_and(|engine| h3::check_engine(engine).is_ok())
    {
        let _ = ctx.h3_engine_ready.set(());
        return true;
    }
    false
}

fn check_publish_dir(directory: &Path) -> Result<()> {
    ensure!(
        directory.canonicalize()?.as_path() == directory,
        "the video output directory has moved"
    );
    let probe = tempfile::Builder::new()
        .prefix(".plintharc-write-")
        .tempdir_in(directory)
        .context("cannot write to the video output directory")?;
    let file = probe.path().join("staged");
    fs::write(&file, b"arc")?;
    fs::hard_link(file, probe.path().join("published"))
        .context("the video output directory must support hard links")?;
    Ok(())
}

fn cuda_lease() -> Result<File, PillarError> {
    let directory = default_data_dir()?.join("device-locks");
    fs::create_dir_all(&directory).context("Cannot initialize the CUDA device lock")?;
    let lock = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(directory.join("cuda0.lock"))
        .context("Cannot open the CUDA device lock")?;
    lock.try_lock()
        .map_err(|_| PillarError::conflict("CUDA0 is in use by another PlinthArc instance"))?;
    Ok(lock)
}
