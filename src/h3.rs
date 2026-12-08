use crate::{h3_model::H3Model, model};
use anyhow::{Context, Result, bail, ensure};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    env,
    fs::{self, File, OpenOptions},
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::Instant,
};

pub const PROFILE_ID: &str = "h3-fl2va-int8-convrot-4b-cuda0-disk";
pub const T2V: &str = "video.text_to_video@1";
pub const I2V: &str = "video.image_to_video@1";
pub const FLF2V: &str = "video.first_last_frame@1";
pub const REF2VA: &str = "video.ref_to_video@1";
pub const MAX_FIRST_FRAME_BYTES: u64 = 16 * 1024 * 1024;
pub const MAX_REF_IMAGES: usize = 9;
pub const MAX_REF_AUDIOS: usize = 3;
pub const MAX_REF_VIDEOS: usize = 3;
const ENGINE_COMMIT: &str = "52491bd";
const ENGINE_FULL_COMMIT: &str = "52491bd9f1fc15281791723bdff13baab7fd6819";
const BACKEND: &str = "CUDA0";
const VRAM_BUDGET: &str = "cuda0=7";
const FRAME_RATE: u32 = 24;
const AUDIO_SAMPLE_RATE: u32 = 32000;
const MAX_FIRST_FRAME_AXIS: u64 = 4096;
const MAX_ENGINE_DIAGNOSTIC: u64 = 4096;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct H3Request {
    pub model_digest: String,
    pub profile_id: String,
    pub operation: String,
    pub inputs: H3Inputs,
    pub params: H3Params,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wiring: Option<model::Wiring>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct H3Inputs {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub first_frame: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_frame: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub ref_images: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub ref_audios: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub ref_videos: Vec<String>,
}

#[derive(Clone, Debug, Default)]
pub struct H3ResolvedInputs {
    pub first_frame: Option<PathBuf>,
    pub last_frame: Option<PathBuf>,
    pub ref_images: Vec<PathBuf>,
    pub ref_audios: Vec<PathBuf>,
    pub ref_videos: Vec<PathBuf>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct H3Params {
    pub prompt: String,
    pub width: u32,
    pub height: u32,
    pub frames: u32,
    pub fps: H3Fps,
    pub seed: u32,
    pub steps: u32,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct H3Fps {
    pub numerator: u32,
    pub denominator: u32,
}

impl H3Request {
    pub fn validate(&self) -> Result<()> {
        ensure!(
            self.model_digest.len() == 64
                && self
                    .model_digest
                    .bytes()
                    .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte)),
            "model_digest must be a lowercase SHA-256"
        );
        ensure!(self.profile_id == PROFILE_ID, "unsupported H3 profile_id");
        if let Some(wiring) = &self.wiring {
            ensure!(
                wiring.vram_budget_gib.is_none_or(|budget| budget == 2),
                "wiring.vram_budget_gib must be 2 for this H3 profile"
            );
            ensure!(
                wiring.weight_storage.is_none(),
                "wiring.weight_storage is defined by the H3 profile"
            );
            wiring.validate(&crate::h3_model::component_digests())?;
        }
        let has_refs = !self.inputs.ref_images.is_empty()
            || !self.inputs.ref_audios.is_empty()
            || !self.inputs.ref_videos.is_empty();
        match self.operation.as_str() {
            T2V => {
                ensure!(
                    self.inputs.first_frame.is_none()
                        && self.inputs.last_frame.is_none()
                        && !has_refs,
                    "inputs are not accepted for H3 text-to-video"
                );
            }
            I2V => {
                ensure!(
                    self.inputs
                        .first_frame
                        .as_deref()
                        .is_some_and(|id| !id.trim().is_empty()),
                    "inputs.first_frame is required for H3 image-to-video"
                );
                ensure!(
                    self.inputs.last_frame.is_none() && !has_refs,
                    "only inputs.first_frame is accepted for H3 image-to-video"
                );
            }
            FLF2V => {
                ensure!(
                    self.inputs
                        .first_frame
                        .as_deref()
                        .is_some_and(|id| !id.trim().is_empty())
                        && self
                            .inputs
                            .last_frame
                            .as_deref()
                            .is_some_and(|id| !id.trim().is_empty()),
                    "both inputs.first_frame and inputs.last_frame are required for H3 first-last-frame"
                );
                ensure!(
                    !has_refs,
                    "reference inputs are not accepted for H3 first-last-frame"
                );
            }
            REF2VA => {
                ensure!(
                    self.inputs.first_frame.is_none() && self.inputs.last_frame.is_none(),
                    "first_frame and last_frame are not accepted for H3 multi-reference"
                );
                ensure!(
                    has_refs,
                    "at least one reference image, audio, or video is required for H3 multi-reference"
                );
                ensure!(
                    self.inputs.ref_images.len() <= MAX_REF_IMAGES,
                    "at most {MAX_REF_IMAGES} reference images are supported"
                );
                ensure!(
                    self.inputs.ref_audios.len() <= MAX_REF_AUDIOS,
                    "at most {MAX_REF_AUDIOS} reference audio clips are supported"
                );
                ensure!(
                    self.inputs.ref_videos.len() <= MAX_REF_VIDEOS,
                    "at most {MAX_REF_VIDEOS} reference videos are supported"
                );
                for id in self
                    .inputs
                    .ref_images
                    .iter()
                    .chain(self.inputs.ref_audios.iter())
                    .chain(self.inputs.ref_videos.iter())
                {
                    ensure!(!id.trim().is_empty(), "reference asset id must be nonempty");
                }
            }
            _ => bail!("unsupported H3 operation"),
        }
        let params = &self.params;
        ensure!(
            !params.prompt.trim().is_empty() && !params.prompt.contains('\0'),
            "params.prompt must be nonempty and contain no NUL characters"
        );
        for (field, axis) in [("width", params.width), ("height", params.height)] {
            ensure!(
                (256..=1280).contains(&axis) && axis % 32 == 0,
                "params.{field} must be a multiple of 32 between 256 and 1280"
            );
        }
        ensure!(
            (22..=107).contains(&params.frames) && (params.frames - 5) % 17 == 0,
            "params.frames must be on the 17n+5 grid between 22 and 107"
        );
        ensure!(
            params.fps.numerator == FRAME_RATE && params.fps.denominator == 1,
            "params.fps must be 24/1 for H3"
        );
        ensure!(
            (1..=20).contains(&params.steps),
            "params.steps must be between 1 and 20"
        );
        Ok(())
    }
}

pub fn check_engine(engine: &Path) -> Result<()> {
    let engine = engine_path(engine)?;
    let cwd = engine.parent().context("sd-cli has no parent directory")?;
    engine_identity(&engine, cwd)?;
    Ok(())
}

pub(crate) fn check_media_tools(cwd: &Path) -> Result<()> {
    let ffprobe = find_media_tool("ffprobe")?;
    let ffmpeg = find_media_tool("ffmpeg")?;
    capture(command(&ffprobe, cwd).arg("-version"), "FFprobe check")?;
    check_encoders(&ffmpeg, cwd)
}

pub fn validate_first_frame(path: &Path) -> Result<()> {
    let frame = path.canonicalize().context("cannot open first_frame")?;
    let cwd = frame
        .parent()
        .context("first_frame has no parent directory")?;
    let ffprobe = find_media_tool("ffprobe")?;
    let ffmpeg = find_media_tool("ffmpeg")?;
    validate_frame(&frame, frame_format(&frame)?, &ffprobe, &ffmpeg, cwd)
}

fn stage_image_asset(
    path: &Path,
    expected_digest: &str,
    prefix: &str,
    cwd: &Path,
    ffprobe: &Path,
    ffmpeg: &Path,
) -> Result<String> {
    let format = frame_format(path)?;
    let ext = if format.filename.ends_with(".png") {
        "png"
    } else {
        "jpg"
    };
    let filename = format!("{prefix}.{ext}");
    let staged = cwd.join(&filename);
    fs::copy(path, &staged).with_context(|| format!("cannot stage {prefix}"))?;
    let staged_format = frame_format(&staged)?;
    let (_, digest) = model::hash_file(&staged).with_context(|| format!("cannot hash {prefix}"))?;
    ensure!(
        staged_format.filename == format.filename && digest == expected_digest,
        "staged {prefix} does not match the H3 request asset digest"
    );
    validate_frame(&staged, staged_format, ffprobe, ffmpeg, cwd)?;
    Ok(filename)
}

fn stage_binary_asset(
    path: &Path,
    expected_digest: &str,
    prefix: &str,
    cwd: &Path,
) -> Result<String> {
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .filter(|value| matches!(*value, "wav" | "mp4" | "webm" | "avi"))
        .with_context(|| format!("unsupported {prefix} file extension"))?;
    let filename = format!("{prefix}.{ext}");
    let staged = cwd.join(&filename);
    fs::copy(path, &staged).with_context(|| format!("cannot stage {prefix}"))?;
    let (_, digest) = model::hash_file(&staged).with_context(|| format!("cannot hash {prefix}"))?;
    ensure!(
        digest == expected_digest,
        "staged {prefix} does not match the H3 request asset digest"
    );
    Ok(filename)
}

pub fn generate(
    request: &H3Request,
    model: &H3Model,
    resolved: &H3ResolvedInputs,
    engine: &Path,
    output: &Path,
) -> Result<Value> {
    let started = Instant::now();
    request.validate()?;
    ensure!(
        request.model_digest == model.model_digest,
        "the selected H3 model digest does not match the installed package"
    );
    ensure!(
        request.inputs.first_frame.is_some() == resolved.first_frame.is_some()
            && request.inputs.last_frame.is_some() == resolved.last_frame.is_some()
            && request.inputs.ref_images.len() == resolved.ref_images.len()
            && request.inputs.ref_audios.len() == resolved.ref_audios.len()
            && request.inputs.ref_videos.len() == resolved.ref_videos.len(),
        "the resolved inputs do not match the H3 request"
    );
    model
        .check_available()
        .context("the H3 model package is unavailable")?;
    ensure!(
        output
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("mp4")),
        "H3 output must have a .mp4 extension"
    );
    let parent = output
        .parent()
        .filter(|path| !path.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."))
        .canonicalize()
        .context("cannot open the H3 output directory")?;
    let filename = output
        .file_name()
        .and_then(|name| name.to_str())
        .context("H3 output filename must be UTF-8")?;
    let output = parent.join(filename);
    model::ensure_absent(&output)?;
    let engine = engine_path(engine)?;
    let ffprobe = find_media_tool("ffprobe")?;
    let ffmpeg = find_media_tool("ffmpeg")?;
    let staging = tempfile::Builder::new()
        .prefix(".plintharc-h3-")
        .tempdir_in(&parent)
        .context("cannot create H3 staging in the output directory")?;
    let cwd = staging.path();
    let (engine_version, device) = engine_identity(&engine, cwd)?;
    check_encoders(&ffmpeg, cwd)?;
    fs::write(cwd.join("prompt.txt"), &request.params.prompt).context("cannot stage H3 prompt")?;
    let staged_first = resolved
        .first_frame
        .as_deref()
        .zip(request.inputs.first_frame.as_deref())
        .map(|(path, digest)| stage_image_asset(path, digest, "first_frame", cwd, &ffprobe, &ffmpeg))
        .transpose()?;
    let staged_last = resolved
        .last_frame
        .as_deref()
        .zip(request.inputs.last_frame.as_deref())
        .map(|(path, digest)| stage_image_asset(path, digest, "last_frame", cwd, &ffprobe, &ffmpeg))
        .transpose()?;
    let mut staged_ref_images = Vec::with_capacity(resolved.ref_images.len());
    for (idx, (path, digest)) in resolved
        .ref_images
        .iter()
        .zip(request.inputs.ref_images.iter())
        .enumerate()
    {
        staged_ref_images.push(stage_image_asset(
            path,
            digest,
            &format!("ref_img_{idx}"),
            cwd,
            &ffprobe,
            &ffmpeg,
        )?);
    }
    let mut staged_ref_audios = Vec::with_capacity(resolved.ref_audios.len());
    for (idx, (path, digest)) in resolved
        .ref_audios
        .iter()
        .zip(request.inputs.ref_audios.iter())
        .enumerate()
    {
        staged_ref_audios.push(stage_binary_asset(
            path,
            digest,
            &format!("ref_audio_{idx}"),
            cwd,
        )?);
    }
    let mut staged_ref_videos = Vec::with_capacity(resolved.ref_videos.len());
    for (idx, (path, digest)) in resolved
        .ref_videos
        .iter()
        .zip(request.inputs.ref_videos.iter())
        .enumerate()
    {
        staged_ref_videos.push(stage_binary_asset(
            path,
            digest,
            &format!("ref_video_{idx}"),
            cwd,
        )?);
    }
    let preflight_ms = started.elapsed().as_millis();

    let rendering = Instant::now();
    let mut engine_command = command(&engine, cwd);
    engine_command.args(["-M", "vid_gen"]);
    for (slot, path) in [
        ("--diffusion-model", &model.diffusion_model),
        ("--llm", &model.text_encoder),
        ("--embeddings-connectors", &model.embeddings_connectors),
        ("--vae", &model.video_vae),
        ("--audio-vae", &model.audio_vae),
    ] {
        engine_command.arg(slot).arg(path);
    }
    let sampler = request
        .wiring
        .as_ref()
        .map_or("euler", |w| w.sampler.as_str());
    let vram_budget = if request.wiring.as_ref().and_then(|w| w.vram_budget_gib) == Some(2) {
        "cuda0=2"
    } else {
        VRAM_BUDGET
    };
    engine_command.args([
        "--prompt-file",
        "prompt.txt",
        "--backend",
        BACKEND,
        "--params-backend",
        "disk",
        "--max-vram",
        vram_budget,
        "--flash-attn",
        "off,diffusion=on",
        "--vae-tiling",
        "--cfg-scale",
        "1.0",
        "--rng",
        "cpu",
        "--sampling-method",
        sampler,
        "--scheduler",
        "discrete",
        "--flow-shift",
        "12",
        "--fps",
        "24",
        "-o",
        "result.avi",
    ]);
    for (flag, value) in [
        ("-W", request.params.width),
        ("-H", request.params.height),
        ("--video-frames", request.params.frames),
        ("--steps", request.params.steps),
        ("--seed", request.params.seed),
    ] {
        engine_command.arg(flag).arg(value.to_string());
    }
    if let Some(frame) = &staged_first {
        engine_command.args(["-i", frame]);
    }
    if let Some(frame) = &staged_last {
        engine_command.args(["--end-img", frame]);
    }
    for img in &staged_ref_images {
        engine_command.args(["-r", img]);
    }
    for audio in &staged_ref_audios {
        engine_command.args(["--ref-audio", audio]);
    }
    for video in &staged_ref_videos {
        engine_command.args(["--ref-video", video]);
    }
    run_engine(&mut engine_command, &cwd.join("engine.log"))?;
    let engine_ms = rendering.elapsed().as_millis();
    let encoding = Instant::now();
    check_output_file(
        &cwd.join("result.avi"),
        "sd-cli did not produce a usable AVI",
    )?;
    capture(
        command(&ffmpeg, cwd).args([
            "-hide_banner",
            "-v",
            "error",
            "-nostdin",
            "-xerror",
            "-n",
            "-i",
            "result.avi",
            "-map",
            "0:v:0",
            "-map",
            "0:a:0",
            "-map_metadata",
            "-1",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
            "result.mp4",
        ]),
        "FFmpeg H3 MP4 encoding",
    )?;
    let staged_mp4 = cwd.join("result.mp4");
    check_output_file(&staged_mp4, "FFmpeg did not produce a usable MP4")?;
    let (video, audio, duration_s) = validate_mp4(&ffprobe, cwd, &request.params)?;
    let (output_bytes, output_sha256) = model::hash_file(&staged_mp4)?;
    OpenOptions::new()
        .write(true)
        .open(&staged_mp4)?
        .sync_all()
        .context("cannot flush the H3 MP4")?;
    model
        .check_available()
        .context("the H3 model package changed before publication")?;
    fs::hard_link(&staged_mp4, &output)
        .context("cannot publish the H3 MP4 without overwriting an existing file")?;
    let mut report = json!({
        "operation": request.operation,
        "profile_id": request.profile_id,
        "model_digest": model.model_digest,
        "model": {
            "model_id": model.model_id,
            "revision": model.revision,
            "variant": model.variant
        },
        "params": request.params,
        "engine_version": engine_version,
        "engine_commit": ENGINE_COMMIT,
        "backend": BACKEND,
        "device_description": device,
        "sampling": { "method": sampler, "scheduler": "discrete", "cfg": 1, "rng": "cpu",
                      "video_flow_shift": 12, "audio_flow_shift": 3 },
        "memory": { "params_backend": "disk", "max_vram": vram_budget,
                    "flash_attention": "diffusion", "vae_tiling": true },
        "artifact": { "role": "video", "media_type": "video/mp4", "path": filename,
                      "bytes": output_bytes, "sha256": output_sha256 },
        "video": video,
        "audio": audio,
        "duration_s": duration_s,
        "output_bytes": output_bytes,
        "output_sha256": output_sha256,
        "preflight_ms": preflight_ms,
        "engine_ms": engine_ms,
        "media_ms": encoding.elapsed().as_millis(),
        "total_ms": started.elapsed().as_millis()
    });
    if let Some(wiring) = &request.wiring {
        report["wiring"] = serde_json::to_value(wiring)?;
    }
    Ok(report)
}

fn engine_path(engine: &Path) -> Result<PathBuf> {
    let engine = engine
        .canonicalize()
        .context("cannot open sd-cli executable")?;
    ensure!(engine.is_file(), "sd-cli must be a regular executable file");
    Ok(engine)
}

fn engine_identity(engine: &Path, cwd: &Path) -> Result<(String, String)> {
    let version = String::from_utf8(capture(
        command(engine, cwd).arg("--version"),
        "sd-cli --version",
    )?)
    .context("sd-cli returned non-UTF-8 version information")?;
    ensure!(
        version
            .split_whitespace()
            .any(|token| matches!(token, ENGINE_COMMIT | ENGINE_FULL_COMMIT)),
        "H3 requires sd-cli commit {ENGINE_COMMIT}"
    );
    let devices = String::from_utf8(capture(
        command(engine, cwd).arg("--list-devices"),
        "sd-cli --list-devices",
    )?)
    .context("sd-cli returned non-UTF-8 device information")?;
    let device = devices
        .lines()
        .filter_map(|line| line.split_once('\t'))
        .find(|(id, description)| {
            id.eq_ignore_ascii_case(BACKEND) && !description.trim().is_empty()
        })
        .map(|(_, description)| description.trim().to_owned())
        .context("the H3 profile requires CUDA0, which sd-cli did not report")?;
    Ok((version.trim().to_owned(), device))
}

fn find_media_tool(name: &str) -> Result<PathBuf> {
    let path = env::var_os("PATH").context("PATH is unavailable")?;
    let executable = format!("{name}{}", env::consts::EXE_SUFFIX);
    env::split_paths(&path)
        .filter(|directory| directory.is_absolute())
        .map(|directory| directory.join(&executable))
        .find(|candidate| candidate.is_file())
        .with_context(|| format!("H3 requires {executable} on PATH"))?
        .canonicalize()
        .with_context(|| format!("cannot open {executable}"))
}

fn command(program: &Path, cwd: &Path) -> Command {
    let mut command = Command::new(program);
    command.current_dir(cwd).stdin(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

fn capture(command: &mut Command, name: &str) -> Result<Vec<u8>> {
    let output = command
        .output()
        .with_context(|| format!("cannot run {name}"))?;
    if !output.status.success() {
        let diagnostic = &output.stderr[output.stderr.len().saturating_sub(4096)..];
        bail!(
            "{name} failed ({}): {}",
            output.status,
            String::from_utf8_lossy(diagnostic).trim()
        );
    }
    Ok(output.stdout)
}

fn check_encoders(ffmpeg: &Path, cwd: &Path) -> Result<()> {
    let output = capture(
        command(ffmpeg, cwd).args(["-hide_banner", "-encoders"]),
        "FFmpeg encoder check",
    )?;
    let encoders = String::from_utf8_lossy(&output);
    for encoder in ["libx264", "aac"] {
        ensure!(
            encoders
                .lines()
                .any(|line| line.split_whitespace().nth(1) == Some(encoder)),
            "FFmpeg is missing the {encoder} encoder required for H3"
        );
    }
    Ok(())
}

fn run_engine(command: &mut Command, log_path: &Path) -> Result<()> {
    let log = File::options()
        .create_new(true)
        .write(true)
        .open(log_path)?;
    command
        .stdout(Stdio::from(log.try_clone()?))
        .stderr(Stdio::from(log));
    #[cfg(windows)]
    let job = windows_job::Job::new().context("cannot create the H3 sd-cli job object")?;
    let mut child = command
        .spawn()
        .context("cannot start H3 sd-cli generation")?;
    #[cfg(windows)]
    if let Err(error) = job.assign(&child) {
        // Never leave inference running when the host cannot take ownership.
        let _ = child.kill();
        child.wait().context("cannot reap unassigned H3 sd-cli")?;
        return Err(error).context("cannot assign H3 sd-cli to the job object");
    }
    let status = child
        .wait()
        .context("cannot wait for H3 sd-cli generation")?;
    if !status.success() {
        let mut log = File::open(log_path)?;
        let len = log.metadata()?.len();
        log.seek(SeekFrom::Start(len.saturating_sub(MAX_ENGINE_DIAGNOSTIC)))?;
        let mut last = Vec::new();
        log.take(MAX_ENGINE_DIAGNOSTIC).read_to_end(&mut last)?;
        bail!(
            "H3 sd-cli generation failed ({status}): {}",
            String::from_utf8_lossy(&last).trim()
        );
    }
    Ok(())
}

#[cfg(windows)]
mod windows_job {
    use std::{
        ffi::c_void,
        io,
        os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle, RawHandle},
        process::Child,
        ptr,
    };

    const EXTENDED_LIMIT_INFORMATION: i32 = 9;
    const KILL_ON_JOB_CLOSE: u32 = 0x2000;

    #[repr(C)]
    #[derive(Default)]
    struct BasicLimits {
        per_process_user_time_limit: i64,
        per_job_user_time_limit: i64,
        limit_flags: u32,
        minimum_working_set_size: usize,
        maximum_working_set_size: usize,
        active_process_limit: u32,
        affinity: usize,
        priority_class: u32,
        scheduling_class: u32,
    }

    #[repr(C)]
    #[derive(Default)]
    struct ExtendedLimits {
        basic: BasicLimits,
        io_counters: [u64; 6],
        process_memory_limit: usize,
        job_memory_limit: usize,
        peak_process_memory_used: usize,
        peak_job_memory_used: usize,
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn CreateJobObjectW(attributes: *const c_void, name: *const u16) -> RawHandle;
        fn SetInformationJobObject(
            job: RawHandle,
            information_class: i32,
            information: *const c_void,
            length: u32,
        ) -> i32;
        fn AssignProcessToJobObject(job: RawHandle, process: RawHandle) -> i32;
    }

    pub(super) struct Job(OwnedHandle);

    impl Job {
        pub(super) fn new() -> io::Result<Self> {
            // NULL attributes prevent the child from inheriting the kill-on-close handle.
            let handle = unsafe { CreateJobObjectW(ptr::null(), ptr::null()) };
            if handle.is_null() {
                return Err(io::Error::last_os_error());
            }
            // The newly created handle is owned exclusively by this process.
            let handle = unsafe { OwnedHandle::from_raw_handle(handle) };
            let mut limits = ExtendedLimits::default();
            limits.basic.limit_flags = KILL_ON_JOB_CLOSE;
            // The repr(C) layout matches JOBOBJECT_EXTENDED_LIMIT_INFORMATION.
            let result = unsafe {
                SetInformationJobObject(
                    handle.as_raw_handle(),
                    EXTENDED_LIMIT_INFORMATION,
                    ptr::from_ref(&limits).cast(),
                    size_of::<ExtendedLimits>() as u32,
                )
            };
            if result == 0 {
                return Err(io::Error::last_os_error());
            }
            Ok(Self(handle))
        }

        pub(super) fn assign(&self, child: &Child) -> io::Result<()> {
            // Both handles remain valid for the invocation.
            if unsafe { AssignProcessToJobObject(self.0.as_raw_handle(), child.as_raw_handle()) }
                == 0
            {
                return Err(io::Error::last_os_error());
            }
            Ok(())
        }
    }

    #[cfg(test)]
    #[test]
    fn closing_h3_job_terminates_its_child() {
        use std::{
            env,
            path::PathBuf,
            thread,
            time::{Duration, Instant},
        };

        let powershell = PathBuf::from(env::var_os("SystemRoot").unwrap())
            .join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
        let fixture = tempfile::tempdir().unwrap();
        let ready = fixture.path().join("ready");
        let completed = fixture.path().join("completed");
        let job = Job::new().unwrap();
        let mut child = super::command(&powershell, fixture.path())
            .env("PLINTHARC_TEST_READY", &ready)
            .env("PLINTHARC_TEST_COMPLETED", &completed)
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "Set-Content -LiteralPath $env:PLINTHARC_TEST_READY -Value ready; \
                 Start-Sleep -Seconds 5; \
                 Set-Content -LiteralPath $env:PLINTHARC_TEST_COMPLETED -Value completed",
            ])
            .spawn()
            .unwrap();
        if let Err(error) = job.assign(&child) {
            let _ = child.kill();
            let _ = child.wait();
            panic!("could not assign the owned test child to the H3 job: {error}");
        }
        let started = Instant::now();
        while !ready.is_file() && started.elapsed() < Duration::from_secs(5) {
            thread::sleep(Duration::from_millis(20));
        }
        assert!(ready.is_file(), "the owned test child did not start");
        assert!(child.try_wait().unwrap().is_none());
        drop(job);
        child.wait().unwrap();
        // Windows may terminate a closed job with exit code zero.
        assert!(!completed.exists(), "the child ran beyond job closure");
    }
}

fn check_output_file(path: &Path, message: &str) -> Result<()> {
    let metadata = path
        .symlink_metadata()
        .with_context(|| message.to_owned())?;
    ensure!(metadata.is_file() && metadata.len() > 0, "{message}");
    Ok(())
}

struct FrameFormat {
    filename: &'static str,
    demuxer: &'static str,
    codec: &'static str,
}

fn frame_format(path: &Path) -> Result<FrameFormat> {
    let metadata = path
        .symlink_metadata()
        .context("cannot inspect first_frame")?;
    ensure!(
        metadata.is_file() && (8..=MAX_FIRST_FRAME_BYTES).contains(&metadata.len()),
        "first_frame must be a regular image of at most 16 MiB"
    );
    let mut header = [0u8; 8];
    File::open(path)?.read_exact(&mut header)?;
    if header == *b"\x89PNG\r\n\x1a\n" {
        Ok(FrameFormat {
            filename: "first-frame.png",
            demuxer: "png_pipe",
            codec: "png",
        })
    } else if header.starts_with(&[0xff, 0xd8, 0xff]) {
        Ok(FrameFormat {
            filename: "first-frame.jpg",
            demuxer: "jpeg_pipe",
            codec: "mjpeg",
        })
    } else {
        bail!("first_frame must be a PNG or JPEG image")
    }
}

fn validate_frame(
    path: &Path,
    format: FrameFormat,
    ffprobe: &Path,
    ffmpeg: &Path,
    cwd: &Path,
) -> Result<()> {
    let pixel_limit = (MAX_FIRST_FRAME_AXIS * MAX_FIRST_FRAME_AXIS).to_string();
    let ffprobe = capture(
        command(ffprobe, cwd)
            .args([
                "-v",
                "error",
                "-protocol_whitelist",
                "file",
                "-max_pixels",
                &pixel_limit,
                "-f",
                format.demuxer,
                "-show_entries",
                "stream=codec_type,codec_name,width,height",
                "-of",
                "json",
                "-i",
            ])
            .arg(path),
        "ffprobe first_frame inspection",
    )?;
    let probe: Value = serde_json::from_slice(&ffprobe)
        .context("ffprobe returned invalid first_frame metadata")?;
    let streams = probe["streams"]
        .as_array()
        .context("first_frame has no image stream")?;
    let [image] = streams.as_slice() else {
        bail!("first_frame must contain one image stream");
    };
    ensure!(
        image["codec_type"] == "video" && image["codec_name"] == format.codec,
        "first_frame content does not match its PNG or JPEG signature"
    );
    for axis in ["width", "height"] {
        ensure!(
            image[axis]
                .as_u64()
                .is_some_and(|value| (1..=MAX_FIRST_FRAME_AXIS).contains(&value)),
            "first_frame {axis} must be between 1 and {MAX_FIRST_FRAME_AXIS} pixels"
        );
    }
    capture(
        command(ffmpeg, cwd)
            .args([
                "-v",
                "error",
                "-nostdin",
                "-xerror",
                "-protocol_whitelist",
                "file",
                "-max_pixels",
                &pixel_limit,
                "-err_detect",
                "explode",
                "-f",
                format.demuxer,
                "-i",
            ])
            .arg(path)
            .args(["-map", "0:v:0", "-frames:v", "1", "-f", "null", "-"]),
        "FFmpeg first_frame decoding",
    )?;
    Ok(())
}

fn validate_mp4(ffprobe: &Path, cwd: &Path, params: &H3Params) -> Result<(Value, Value, f64)> {
    let raw = capture(
        command(ffprobe, cwd).args([
            "-v", "error", "-count_frames", "-show_entries",
            "format=format_name,duration:stream=codec_type,codec_name,width,height,pix_fmt,avg_frame_rate,nb_read_frames,channels,sample_rate,duration",
            "-of", "json", "result.mp4",
        ]),
        "ffprobe H3 MP4 validation",
    )?;
    let probe: Value =
        serde_json::from_slice(&raw).context("ffprobe returned invalid H3 MP4 metadata")?;
    ensure!(
        probe["format"]["format_name"]
            .as_str()
            .is_some_and(|name| name.split(',').any(|format| format == "mp4")),
        "H3 output is not an MP4"
    );
    let streams = probe["streams"]
        .as_array()
        .context("H3 MP4 has no streams")?;
    ensure!(streams.len() == 2, "H3 MP4 must have exactly two streams");
    let video = streams
        .iter()
        .find(|stream| stream["codec_type"] == "video")
        .context("H3 MP4 has no video")?;
    let audio = streams
        .iter()
        .find(|stream| stream["codec_type"] == "audio")
        .context("H3 MP4 has no native audio")?;
    ensure!(
        video["codec_name"] == "h264" && video["pix_fmt"] == "yuv420p",
        "H3 MP4 video must use H.264 yuv420p"
    );
    ensure!(
        video["width"].as_u64() == Some(params.width.into())
            && video["height"].as_u64() == Some(params.height.into())
            && video["avg_frame_rate"] == "24/1"
            && video["nb_read_frames"]
                .as_str()
                .and_then(|count| count.parse().ok())
                == Some(params.frames),
        "H3 MP4 dimensions, frame rate or decoded frame count do not match the request"
    );
    ensure!(
        audio["codec_name"] == "aac"
            && audio["channels"].as_u64() == Some(2)
            && audio["sample_rate"]
                .as_str()
                .and_then(|rate| rate.parse().ok())
                == Some(AUDIO_SAMPLE_RATE)
            && audio["nb_read_frames"]
                .as_str()
                .and_then(|count| count.parse::<u32>().ok())
                .is_some_and(|count| count > 0),
        "H3 MP4 must contain decodable 32 kHz stereo AAC from the native audio track"
    );
    let expected_duration = f64::from(params.frames) / f64::from(FRAME_RATE);
    let video_duration = checked_duration(&video["duration"], "video", expected_duration)?;
    let audio_duration = checked_duration(&audio["duration"], "audio", expected_duration)?;
    let duration = checked_duration(&probe["format"]["duration"], "container", expected_duration)?;
    Ok((
        json!({ "width": params.width, "height": params.height, "frames": params.frames,
                "fps": params.fps, "codec": "h264", "pixel_format": "yuv420p", "duration_s": video_duration }),
        json!({ "channels": 2, "sample_rate": AUDIO_SAMPLE_RATE, "codec": "aac",
                "duration_s": audio_duration, "native": true }),
        duration,
    ))
}

fn checked_duration(value: &Value, stream: &str, expected: f64) -> Result<f64> {
    let duration = value
        .as_str()
        .and_then(|duration| duration.parse::<f64>().ok())
        .with_context(|| format!("H3 MP4 {stream} duration is unavailable"))?;
    // A container can include AAC encoder padding of up to about one video frame.
    let tolerance = 1.0 / f64::from(FRAME_RATE) + 0.002;
    ensure!(
        duration > 0.0 && (duration - expected).abs() <= tolerance,
        "H3 MP4 {stream} duration {duration:.3}s differs from expected {expected:.3}s"
    );
    Ok(duration)
}
