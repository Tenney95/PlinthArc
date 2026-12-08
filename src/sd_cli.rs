use crate::{
    model::{self, ModelSummary, VerifiedModel},
    plugins::InstalledPlugin,
};
use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, OpenOptions},
    io::{self, BufRead, BufReader},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::Instant,
};

const MAX_PNG_BYTES: u64 = 64 * 1024 * 1024;
const MAX_REF_IMAGES: usize = 9;
const CFG: u32 = 1;
const FLOW_SHIFT: u32 = 3;
const SAMPLER: &str = "euler";
const SCHEDULER: &str = "discrete";
const RNG: &str = "cuda";

#[derive(Clone, Deserialize, Serialize)]
pub struct Generation {
    pub prompt: String,
    pub width: u32,
    pub height: u32,
    pub steps: u32,
    pub seed: u32,
}

#[derive(Clone, Deserialize, Serialize)]
pub(crate) struct ImageInput {
    #[serde(flatten)]
    pub generation: Generation,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wiring: Option<model::Wiring>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub ref_images: Vec<String>,
}

impl ImageInput {
    pub(crate) fn validate(&self, offload_to_cpu: bool) -> Result<()> {
        self.generation.validate()?;
        ensure!(
            self.ref_images.len() <= MAX_REF_IMAGES,
            "at most {MAX_REF_IMAGES} reference images are supported"
        );
        for id in &self.ref_images {
            ensure!(!id.trim().is_empty(), "reference image id must be nonempty");
        }
        ensure!(
            self.wiring
                .as_ref()
                .and_then(|w| w.vram_budget_gib)
                .is_none(),
            "wiring.vram_budget_gib is only supported by H3"
        );
        if let Some(storage) = self
            .wiring
            .as_ref()
            .and_then(|w| w.weight_storage.as_deref())
        {
            ensure!(storage == "disk", "wiring.weight_storage must be disk");
            ensure!(
                !offload_to_cpu,
                "wiring.weight_storage=disk conflicts with offload_to_cpu"
            );
        }
        Ok(())
    }
}

#[derive(Serialize)]
struct DiskWeightPlan {
    params_backend: &'static str,
    max_vram: String,
}

impl Generation {
    pub(crate) fn validate(&self) -> Result<()> {
        ensure!(
            !self.prompt.trim().is_empty() && !self.prompt.contains('\0'),
            "prompt must be nonempty and contain no NUL characters"
        );
        for size in [self.width, self.height] {
            ensure!(
                (64..=4096).contains(&size) && size % 32 == 0,
                "width and height must be multiples of 32 between 64 and 4096"
            );
        }
        ensure!(
            (1..=50).contains(&self.steps),
            "steps must be between 1 and 50"
        );
        Ok(())
    }
}

#[derive(Serialize)]
pub struct Report {
    operation: &'static str,
    model: ModelSummary,
    engine_version: String,
    backend: String,
    device_description: String,
    force_cpu_offload: bool,
    generation: Generation,
    cfg: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    flow_shift: Option<u32>,
    sampler: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    wiring: Option<model::Wiring>,
    #[serde(skip_serializing_if = "Option::is_none")]
    memory: Option<DiskWeightPlan>,
    scheduler: &'static str,
    rng: &'static str,
    output: PathBuf,
    output_bytes: u64,
    output_sha256: String,
    preflight_ms: u128,
    engine_ms: u128,
    total_ms: u128,
}

pub fn generate(
    manifest: &Path,
    engine: &Path,
    backend: &str,
    offload_to_cpu: bool,
    output: &Path,
    request: Generation,
) -> Result<Report> {
    generate_from_manifest(
        manifest,
        engine,
        backend,
        offload_to_cpu,
        output,
        ImageInput {
            generation: request,
            wiring: None,
            ref_images: Vec::new(),
        },
        &[],
    )
}

pub(crate) fn generate_from_manifest(
    manifest: &Path,
    engine: &Path,
    backend: &str,
    offload_to_cpu: bool,
    output: &Path,
    input: ImageInput,
    ref_image_paths: &[PathBuf],
) -> Result<Report> {
    generate_with_model(
        Instant::now(),
        || model::verify(manifest),
        engine,
        backend,
        offload_to_cpu,
        output,
        input,
        ref_image_paths,
    )
}

pub(crate) fn generate_with_plugin(
    plugin: &InstalledPlugin,
    engine: &Path,
    backend: &str,
    offload_to_cpu: bool,
    output: &Path,
    request: Generation,
    ref_images: Vec<String>,
    ref_image_paths: &[PathBuf],
) -> Result<Report> {
    let started = Instant::now();
    let model = model::verify_manifest_in(&plugin.directory, plugin.manifest_filename())?;
    ensure!(
        model.summary.model_digest == plugin.id,
        "the installed plugin's model manifest has changed"
    );
    generate_with_model(
        started,
        || Ok(model),
        engine,
        backend,
        offload_to_cpu,
        output,
        ImageInput {
            generation: request,
            wiring: None,
            ref_images,
        },
        ref_image_paths,
    )
}

fn generate_with_model(
    started: Instant,
    verify_model: impl FnOnce() -> Result<VerifiedModel>,
    engine: &Path,
    backend: &str,
    offload_to_cpu: bool,
    output: &Path,
    input: ImageInput,
    ref_image_paths: &[PathBuf],
) -> Result<Report> {
    input.validate(offload_to_cpu)?;
    let ImageInput {
        generation: request,
        wiring,
        ref_images,
    } = input;
    ensure!(
        ref_images.len() == ref_image_paths.len(),
        "resolved reference images do not match request"
    );
    ensure!(
        output
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("png")),
        "output must have a .png extension"
    );
    let parent = output
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."))
        .canonicalize()
        .context("cannot open output directory")?;
    let output = parent.join(output.file_name().context("missing output filename")?);
    ensure!(output.to_str().is_some(), "output path must be UTF-8");
    model::ensure_absent(&output)?;

    let engine = engine
        .canonicalize()
        .context("cannot open sd-cli executable")?;
    ensure!(engine.is_file(), "sd-cli must be a regular executable file");
    let staging = tempfile::Builder::new()
        .prefix(".plintharc-")
        .tempdir_in(&parent)?;
    let engine_version = query_engine(&engine, staging.path(), "--version")?;
    let devices = query_engine(&engine, staging.path(), "--list-devices")?;
    let (backend, device_description) = devices
        .lines()
        .filter_map(|line| line.split_once('\t'))
        .find(|(id, _)| id.eq_ignore_ascii_case(backend))
        .with_context(|| format!("backend {backend:?} was not listed by sd-cli:\n{devices}"))?;
    let model = verify_model()?;
    if let Some(wiring) = &wiring {
        wiring.validate(&model.summary.digests())?;
    }
    let sampler = wiring.as_ref().map_or(SAMPLER, |w| w.sampler.as_str());
    fs::write(staging.path().join("prompt.txt"), &request.prompt)?;
    let mut staged_refs = Vec::with_capacity(ref_image_paths.len());
    for (idx, (path, expected_digest)) in ref_image_paths.iter().zip(ref_images.iter()).enumerate()
    {
        let ext = path
            .extension()
            .and_then(|v| v.to_str())
            .filter(|v| matches!(*v, "png" | "jpg"))
            .context("reference image must be a PNG or JPEG file")?;
        let filename = format!("ref_img_{idx}.{ext}");
        let staged = staging.path().join(&filename);
        fs::copy(path, &staged).context("cannot stage reference image")?;
        let (_, digest) = model::hash_file(&staged).context("cannot hash reference image")?;
        ensure!(
            digest == *expected_digest,
            "staged reference image does not match asset digest"
        );
        staged_refs.push(filename);
    }
    model.check_components_unchanged()?;
    let preflight_ms = started.elapsed().as_millis();

    let engine_started = Instant::now();
    let flow_shift = (model.summary.pipeline_id != model::H3_IMAGE_PIPELINE_ID).then_some(FLOW_SHIFT);
    let mut command = Command::new(&engine);
    command
        .current_dir(staging.path())
        .args(["-M", "img_gen", "--diffusion-model"])
        .arg(&model.diffusion_model.path)
        .arg("--llm")
        .arg(&model.text_encoder.path)
        .arg("--vae")
        .arg(&model.vae.path)
        .args([
            "--backend",
            backend,
            "--prompt-file",
            "prompt.txt",
            "-o",
            "result.png",
        ])
        .args([
            "--sampling-method",
            sampler,
            "--scheduler",
            SCHEDULER,
            "--rng",
            RNG,
        ]);
    if let Some(shift) = flow_shift {
        command.arg("--flow-shift").arg(shift.to_string());
    }
    command
        .arg("--cfg-scale")
        .arg(CFG.to_string())
        .arg("--width")
        .arg(request.width.to_string())
        .arg("--height")
        .arg(request.height.to_string())
        .arg("--steps")
        .arg(request.steps.to_string())
        .arg("--seed")
        .arg(request.seed.to_string())
        .arg("--disable-image-metadata");
    for ref_img in &staged_refs {
        command.args(["-r", ref_img]);
    }
    let memory = wiring
        .as_ref()
        .and_then(|w| w.weight_storage.as_deref())
        .map(|_| DiskWeightPlan {
            params_backend: "disk",
            // An explicit device budget makes the planner split Qwen3 before allocation.
            max_vram: if backend.eq_ignore_ascii_case("CPU") {
                "2".to_owned()
            } else {
                format!("{}=2", backend.to_ascii_lowercase())
            },
        });
    if let Some(plan) = &memory {
        command.args([
            "--params-backend",
            plan.params_backend,
            "--max-vram",
            &plan.max_vram,
        ]);
    } else if offload_to_cpu {
        command.arg("--offload-to-cpu");
    } else {
        apply_auto_hardware_plan(&mut command, backend, &model);
    }
    let mut child = command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .context("cannot start sd-cli generation")?;
    // Stream engine logs to stderr while capturing the last [E] error line for the UI.
    let stdout = child.stdout.take().expect("engine stdout is piped");
    let stderr = child.stderr.take().expect("engine stderr is piped");
    let stderr_handle = std::thread::spawn(move || collect_engine_error(stderr));
    let stdout_err = collect_engine_error(stdout);
    let stderr_err = stderr_handle.join().ok().flatten();
    let status = child.wait().context("cannot wait for sd-cli")?;
    if !status.success() {
        if let Some(detail) = stdout_err.or(stderr_err) {
            anyhow::bail!("sd-cli generation failed: {detail}");
        }
        anyhow::bail!("sd-cli generation failed ({status})");
    }
    let engine_ms = engine_started.elapsed().as_millis();

    let staged = staging.path().join("result.png");
    validate_png(&staged, &request)?;
    let (output_bytes, output_sha256) = model::hash_file(&staged)?;
    OpenOptions::new().write(true).open(&staged)?.sync_all()?;
    model.check_components_unchanged()?;
    fs::hard_link(&staged, &output)
        .with_context(|| format!("cannot publish {} without overwriting it", output.display()))?;
    Ok(Report {
        operation: model::OPERATION,
        model: model.summary,
        engine_version,
        backend: backend.to_owned(),
        device_description: device_description.to_owned(),
        force_cpu_offload: offload_to_cpu,
        generation: request,
        cfg: CFG,
        flow_shift,
        sampler: sampler.to_owned(),
        wiring,
        memory,
        scheduler: SCHEDULER,
        rng: RNG,
        output,
        output_bytes,
        output_sha256,
        preflight_ms,
        engine_ms,
        total_ms: started.elapsed().as_millis(),
    })
}

fn query_cuda_vram_mib() -> Option<(u64, u64)> {
    let output = Command::new("nvidia-smi")
        .args([
            "--query-gpu=memory.total,memory.free",
            "--format=csv,noheader,nounits",
        ])
        .stdin(Stdio::null())
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8(output.stdout).ok()?;
    let line = text.lines().next()?.trim();
    let (total_s, free_s) = line.split_once(',')?;
    let total = total_s.trim().parse::<u64>().ok()?;
    let free = free_s.trim().parse::<u64>().ok()?;
    Some((total, free))
}

fn apply_auto_hardware_plan(command: &mut Command, backend: &str, model: &VerifiedModel) {
    if backend.eq_ignore_ascii_case("CPU") {
        command.args(["--auto-fit", "on"]);
        return;
    }
    let file_len = |path: &Path| fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    let diffusion_mib = file_len(&model.diffusion_model.path) / (1024 * 1024);
    let text_encoder_mib = file_len(&model.text_encoder.path) / (1024 * 1024);
    let max_component_mib = diffusion_mib.max(text_encoder_mib);
    let is_unquantized = !model
        .diffusion_model
        .path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("gguf"));

    // Always enable auto-fit with 1.5 GiB VRAM workspace reserve and VAE tiling
    // so sd-cli never OOMs during graph allocation on desktop GPUs.
    command.args(["--auto-fit", "on", "--max-vram", "-1.5", "--vae-tiling"]);

    // When the largest unquantized component (e.g. 11.7 GiB BF16 Z-Image) won't
    // comfortably fit in free VRAM with workspace headroom, dynamically quantize
    // weights at load time (q8_0 cuts VRAM/RAM ~47% with virtually no quality loss;
    // q4_K fits <8 GiB GPUs).
    let quant_type = match query_cuda_vram_mib() {
        Some((total_mib, free_mib)) => {
            if !is_unquantized || free_mib >= max_component_mib.saturating_add(2560) {
                None
            } else if total_mib >= 8000 {
                Some("q8_0")
            } else {
                Some("q4_K")
            }
        }
        None => {
            if is_unquantized && max_component_mib > 8000 {
                Some("q8_0")
            } else {
                None
            }
        }
    };
    if let Some(qtype) = quant_type {
        command.args(["--type", qtype]);
        eprintln!(
            "[PlinthArc] auto hardware plan: --auto-fit on --max-vram -1.5 --vae-tiling --type {qtype}"
        );
    } else {
        eprintln!("[PlinthArc] auto hardware plan: --auto-fit on --max-vram -1.5 --vae-tiling");
    }
}

fn collect_engine_error(reader: impl io::Read) -> Option<String> {
    let mut first_error: Option<String> = None;
    let mut buf = BufReader::new(reader);
    let mut line = String::new();
    let mut stderr = io::stderr();
    while let Ok(n) = buf.read_line(&mut line) {
        if n == 0 {
            break;
        }
        let _ = io::Write::write_all(&mut stderr, line.as_bytes());
        if first_error.is_none() {
            let trimmed = line.trim();
            if let Some(rest) = trimmed.strip_prefix("[E]") {
                let cleaned = rest.split("---").next().unwrap_or(rest).trim();
                if !cleaned.is_empty() {
                    first_error = Some(cleaned.to_owned());
                }
            }
        }
        line.clear();
    }
    first_error
}

fn query_engine(engine: &Path, cwd: &Path, flag: &str) -> Result<String> {
    let output = Command::new(engine)
        .current_dir(cwd)
        .arg(flag)
        .stdin(Stdio::null())
        .output()
        .with_context(|| format!("cannot run sd-cli {flag}"))?;
    ensure!(
        output.status.success(),
        "sd-cli {flag} failed ({}): {}",
        output.status,
        String::from_utf8_lossy(&output.stderr).trim()
    );
    let text = String::from_utf8(output.stdout)?;
    ensure!(!text.trim().is_empty(), "sd-cli {flag} returned no data");
    Ok(text.trim().to_owned())
}

fn validate_png(path: &Path, request: &Generation) -> Result<()> {
    let metadata = path
        .symlink_metadata()
        .context("sd-cli did not produce result.png")?;
    ensure!(
        metadata.is_file() && (1..=MAX_PNG_BYTES).contains(&metadata.len()),
        "sd-cli produced an invalid PNG file"
    );
    let mut png = png::Decoder::new(BufReader::new(File::open(path)?))
        .read_info()
        .context("cannot read the generated PNG")?;
    let info = png.info();
    ensure!(
        (info.width, info.height) == (request.width, request.height),
        "expected {}x{} PNG, got {}x{}",
        request.width,
        request.height,
        info.width,
        info.height
    );
    ensure!(
        info.animation_control.is_none(),
        "expected a single PNG image"
    );
    let buffer_size = png
        .output_buffer_size()
        .context("PNG exceeds decoding limits")?;
    let mut pixels = vec![0; buffer_size];
    png.next_frame(&mut pixels)
        .context("cannot decode the generated PNG")?;
    png.finish().context("generated PNG is incomplete")?;
    Ok(())
}
