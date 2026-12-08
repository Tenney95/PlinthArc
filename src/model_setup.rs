use crate::{h3_model, local_folders, model, plugins};
use anyhow::{Context, Result, bail, ensure};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Component as PathComponent, Path, PathBuf},
    process::{Command, Stdio},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::{Duration, Instant},
};

pub const PACK_Z_IMAGE: &str = "z-image-turbo";
pub const PACK_MINIMAX_H3_IMAGE: &str = "minimax-h3-image";
pub const PACK_MINIMAX_H3: &str = "minimax-h3";

pub const MIRROR_HF_MIRROR: &str = "hf-mirror";
pub const MIRROR_HUGGINGFACE: &str = "huggingface";

#[derive(Clone, Debug, Serialize)]
pub struct MirrorPreset {
    pub id: &'static str,
    pub label: &'static str,
    pub base_url: &'static str,
    pub description: &'static str,
    pub recommended_for_cn: bool,
}

pub const MIRROR_PRESETS: [MirrorPreset; 2] = [
    MirrorPreset {
        id: MIRROR_HF_MIRROR,
        label: "中国大陆加速 (HF-Mirror)",
        base_url: "https://hf-mirror.com",
        description: "国内高速镜像节点，适合中国大陆网络直连下载",
        recommended_for_cn: true,
    },
    MirrorPreset {
        id: MIRROR_HUGGINGFACE,
        label: "Hugging Face 官方源",
        base_url: "https://huggingface.co",
        description: "Hugging Face 原始仓库地址，海外或代理环境推荐",
        recommended_for_cn: false,
    },
];

#[derive(Clone, Copy)]
pub struct ComponentSpec {
    pub role: &'static str,
    pub label: &'static str,
    pub relative_path: &'static str,
    pub expected_bytes: u64,
    pub repo: &'static str,
    pub revision: &'static str,
    pub remote_path: &'static str,
    pub license: &'static str,
}

impl ComponentSpec {
    pub fn download_url(&self, base_url: &str) -> String {
        let base = base_url.trim_end_matches('/');
        format!(
            "{base}/{}/resolve/{}/{}",
            self.repo, self.revision, self.remote_path
        )
    }

    pub fn tree_url(&self, base_url: &str) -> String {
        let base = base_url.trim_end_matches('/');
        format!("{base}/{}/tree/{}", self.repo, self.revision)
    }
}

pub struct PackSpec {
    pub id: &'static str,
    pub name: &'static str,
    pub subtitle: &'static str,
    pub description: &'static str,
    pub subdirs: &'static [&'static str],
    pub components: &'static [ComponentSpec],
}

const Z_IMAGE_COMPONENTS: [ComponentSpec; 3] = [
    ComponentSpec {
        role: "diffusion_model",
        label: "扩散模型 (Q3_K GGUF)",
        relative_path: "diffusion_models/z_image_turbo-Q3_K.gguf",
        expected_bytes: 3_143_559_104,
        repo: "leejet/Z-Image-Turbo-GGUF",
        revision: "c61c0e422dc8b541b7548cf33a4ef8302b0f8085",
        remote_path: "z_image_turbo-Q3_K.gguf",
        license: "Apache-2.0",
    },
    ComponentSpec {
        role: "text_encoder",
        label: "文本编码器 (Qwen3-4B Q4_K_M)",
        relative_path: "text_encoders/Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
        expected_bytes: 2_497_281_120,
        repo: "unsloth/Qwen3-4B-Instruct-2507-GGUF",
        revision: "a06e946bb6b655725eafa393f4a9745d460374c9",
        remote_path: "Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
        license: "Apache-2.0",
    },
    ComponentSpec {
        role: "vae",
        label: "FLUX VAE",
        relative_path: "vae/ae.safetensors",
        expected_bytes: 335_304_388,
        repo: "Comfy-Org/Z-Image-Turbo",
        revision: "6fc90a3b1b653e935a0d175e260736de25b84df5",
        remote_path: "split_files/vae/ae.safetensors",
        license: "Apache-2.0",
    },
];

const MINIMAX_H3_COMPONENTS: [ComponentSpec; 5] = [
    ComponentSpec {
        role: "diffusion_model",
        label: "H3 扩散模型 (FL2VA INT8 ConvRot)",
        relative_path: "diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors",
        expected_bytes: 20_970_379_616,
        repo: "Comfy-Org/MiniMax-H3",
        revision: "0fea91688aefb62d4eb94d5952f277f46c298284",
        remote_path: "diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors",
        license: "https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE",
    },
    ComponentSpec {
        role: "text_encoder",
        label: "文本编码器 (Qwen3-VL 4B INT8)",
        relative_path: "text_encoders/qwen3vl_4b_int8_convrot.safetensors",
        expected_bytes: 5_374_169_456,
        repo: "Stick9190/qwen3vl_4b_int8_convrot",
        revision: "d9449494156acb47a84c68777d78bd8d9d5df97d",
        remote_path: "qwen3vl_4b_int8_convrot.safetensors",
        license: "Apache-2.0",
    },
    ComponentSpec {
        role: "embeddings_connectors",
        label: "多模态投影器 (ClipProj v3.1)",
        relative_path: "clip_projections/mmh3-4b-ClipProj-v3.1.safetensors",
        expected_bytes: 26_256_128,
        repo: "NicoLab28/ClipProj-MiniMax-H3",
        revision: "388c3212f4c74c4bd3493e07ca64806d234ecaff",
        remote_path: "mmh3-4b-ClipProj-v3.1.safetensors",
        license: "MIT",
    },
    ComponentSpec {
        role: "video_vae",
        label: "视频 VAE (INT8 ConvRot)",
        relative_path: "vae/minimax_h3_video_vae_int8_convrot.safetensors",
        expected_bytes: 2_811_065_184,
        repo: "Comfy-Org/MiniMax-H3",
        revision: "0fea91688aefb62d4eb94d5952f277f46c298284",
        remote_path: "vae/minimax_h3_video_vae_int8_convrot.safetensors",
        license: "https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE",
    },
    ComponentSpec {
        role: "audio_vae",
        label: "音频 VAE (FP32)",
        relative_path: "vae/minimax_h3_audio_vae_fp32.safetensors",
        expected_bytes: 605_254_808,
        repo: "Comfy-Org/MiniMax-H3",
        revision: "0fea91688aefb62d4eb94d5952f277f46c298284",
        remote_path: "vae/minimax_h3_audio_vae_fp32.safetensors",
        license: "https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE",
    },
];

const MINIMAX_H3_IMAGE_REVISION: &str = "a70325ac34ca5c0c83df578bb5e02237460c1d8d";

const MINIMAX_H3_IMAGE_COMPONENTS: [ComponentSpec; 3] = [
    ComponentSpec {
        role: "diffusion_model",
        label: "H3 Image 扩散模型 (INT8 ConvRot)",
        relative_path: "diffusion_models/minimax_h3_image_pruned_int8_convrot.safetensors",
        expected_bytes: 20_979_314_802,
        repo: "Comfy-Org/MiniMax-H3-Image",
        revision: MINIMAX_H3_IMAGE_REVISION,
        remote_path: "diffusion_models/minimax_h3_image_pruned_int8_convrot.safetensors",
        license: "https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE",
    },
    ComponentSpec {
        role: "text_encoder",
        label: "文本编码器 (Qwen3-VL 32B INT8)",
        relative_path: "text_encoders/qwen3vl_32b_minimax_h3_int8_convrot.safetensors",
        expected_bytes: 27_141_342_152,
        repo: "Comfy-Org/MiniMax-H3-Image",
        revision: MINIMAX_H3_IMAGE_REVISION,
        remote_path: "text_encoders/qwen3vl_32b_minimax_h3_int8_convrot.safetensors",
        license: "https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE",
    },
    ComponentSpec {
        role: "vae",
        label: "图像 VAE (FP16)",
        relative_path: "vae/minimax_h3_image_vae_fp16.safetensors",
        expected_bytes: 1_168_505_312,
        repo: "Comfy-Org/MiniMax-H3-Image",
        revision: MINIMAX_H3_IMAGE_REVISION,
        remote_path: "vae/minimax_h3_image_vae_fp16.safetensors",
        license: "https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE",
    },
];

pub const PACKS: [PackSpec; 3] = [
    PackSpec {
        id: PACK_Z_IMAGE,
        name: "Z-Image-Turbo",
        subtitle: "文生图模型包",
        description: "轻量高速图像生成模型，包含扩散权重、Qwen3-4B 文本编码器与 FLUX VAE。",
        subdirs: &["diffusion_models", "text_encoders", "vae", "loras"],
        components: &Z_IMAGE_COMPONENTS,
    },
    PackSpec {
        id: PACK_MINIMAX_H3_IMAGE,
        name: "MiniMax-H3-Image",
        subtitle: "高分辨率文生图模型包",
        description: "6 步原生高分辨率文生图模型（最高 4096×4096），兼容已有 ComfyUI 模型目录结构。",
        subdirs: &["diffusion_models", "text_encoders", "vae"],
        components: &MINIMAX_H3_IMAGE_COMPONENTS,
    },
    PackSpec {
        id: PACK_MINIMAX_H3,
        name: "MiniMax-H3",
        subtitle: "有声视频生成模型包",
        description: "支持文生视频与首帧图生视频（带同步立体声），兼容已有 ComfyUI 模型目录结构。",
        subdirs: &[
            "diffusion_models",
            "text_encoders",
            "clip_projections",
            "vae",
        ],
        components: &MINIMAX_H3_COMPONENTS,
    },
];

pub fn find_pack(pack_id: &str) -> Result<&'static PackSpec> {
    PACKS
        .iter()
        .find(|pack| pack.id == pack_id)
        .with_context(|| format!("Unknown model pack: {pack_id}"))
}

pub fn resolve_mirror_base(mirror: &str, custom_mirror_url: Option<&str>) -> Result<String> {
    if let Some(custom) = custom_mirror_url
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        return validate_mirror_url(custom);
    }
    MIRROR_PRESETS
        .iter()
        .find(|preset| preset.id == mirror)
        .map(|preset| preset.base_url.to_owned())
        .with_context(|| format!("Unsupported download mirror: {mirror}"))
}

pub fn validate_mirror_url(raw: &str) -> Result<String> {
    let trimmed = raw.trim().trim_end_matches('/');
    ensure!(
        !trimmed.is_empty() && trimmed.len() <= 256,
        "Mirror URL must be between 1 and 256 characters"
    );
    let allowed_scheme = trimmed.starts_with("https://")
        || trimmed.starts_with("http://127.0.0.1:")
        || trimmed.starts_with("http://localhost:");
    ensure!(
        allowed_scheme,
        "Custom mirror URL must start with https://"
    );
    ensure!(
        !trimmed
            .bytes()
            .any(|b| b <= 0x20 || b == 0x7f || matches!(b, b'?' | b'#' | b'@')),
        "Custom mirror URL contains unsupported characters"
    );
    Ok(trimmed.to_owned())
}

pub fn validate_target_dir_path(raw: &str) -> Result<PathBuf> {
    let trimmed = raw.trim();
    ensure!(!trimmed.is_empty(), "Model directory cannot be empty");
    let path = Path::new(trimmed);
    ensure!(
        path.is_absolute(),
        "Model directory must be an absolute path on this machine"
    );
    ensure!(
        !path
            .components()
            .any(|component| matches!(component, PathComponent::ParentDir)),
        "Model directory cannot contain parent '..' segments"
    );
    Ok(path.to_path_buf())
}

pub fn init_pack_directories(target_dir: &str, pack_id: Option<&str>) -> Result<PathBuf> {
    let path = validate_target_dir_path(target_dir)?;
    fs::create_dir_all(&path)
        .with_context(|| format!("Cannot create model directory {}", path.display()))?;
    let root = path
        .canonicalize()
        .with_context(|| format!("Cannot access model directory {}", path.display()))?;
    ensure!(root.is_dir(), "Model directory must be a directory");

    let subdirs: Vec<&str> = match pack_id {
        Some(id) if !id.is_empty() && id != "all" => find_pack(id)?.subdirs.to_vec(),
        _ => vec![
            "diffusion_models",
            "text_encoders",
            "clip_projections",
            "vae",
            "loras",
        ],
    };

    for sub in subdirs {
        let dir = root.join(sub);
        fs::create_dir_all(&dir)
            .with_context(|| format!("Cannot create subdirectory {}", dir.display()))?;
        ensure!(
            dir.canonicalize()?.starts_with(&root),
            "Subdirectory must stay inside the model directory"
        );
    }
    Ok(root)
}

#[derive(Clone, Debug, Serialize)]
pub struct ComponentStatus {
    pub role: &'static str,
    pub label: &'static str,
    pub relative_path: &'static str,
    pub expected_bytes: u64,
    pub actual_bytes: u64,
    pub partial_bytes: u64,
    pub status: &'static str,
    pub official_url: String,
    pub cn_mirror_url: String,
    pub repo: &'static str,
    pub revision: &'static str,
    pub remote_path: &'static str,
}

#[derive(Clone, Debug, Serialize)]
pub struct ModelPackStatus {
    pub id: &'static str,
    pub name: &'static str,
    pub subtitle: &'static str,
    pub description: &'static str,
    pub total_bytes: u64,
    pub present_bytes: u64,
    pub registered: bool,
    pub manifest_exists: bool,
    pub all_files_present: bool,
    pub target_dir: String,
    pub subdirs: Vec<&'static str>,
    pub components: Vec<ComponentStatus>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ModelSetupStatus {
    pub default_target_dir: String,
    pub target_dir: String,
    pub target_dir_exists: bool,
    pub mirrors: Vec<MirrorPreset>,
    pub packs: Vec<ModelPackStatus>,
    pub active_job: Option<DownloadJobSnapshot>,
}

fn part_path_for(final_path: &Path) -> PathBuf {
    let mut os = final_path.as_os_str().to_os_string();
    os.push(".part");
    PathBuf::from(os)
}

pub fn inspect_status(
    data_dir: &Path,
    configured_model_dir: &str,
    requested_target_dir: Option<&str>,
    active_job: Option<DownloadJobSnapshot>,
) -> ModelSetupStatus {
    let default_dir = if !configured_model_dir.trim().is_empty() {
        configured_model_dir.trim().to_owned()
    } else {
        data_dir.join("models").display().to_string()
    };
    let target_dir = requested_target_dir
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
        .unwrap_or_else(|| default_dir.clone());

    let target_path = Path::new(&target_dir);
    let target_dir_exists = target_path.is_dir();

    let h3_registered = h3_model::load(data_dir)
        .ok()
        .flatten()
        .is_some_and(|registered| registered.check_available().is_ok());

    let packs = PACKS
        .iter()
        .map(|pack| {
            let mut total_bytes = 0u64;
            let mut present_bytes = 0u64;
            let mut all_files_present = true;
            let components = pack
                .components
                .iter()
                .map(|component| {
                    total_bytes += component.expected_bytes;
                    let file_path = target_path.join(component.relative_path);
                    let part_path = part_path_for(&file_path);

                    let actual_bytes = fs::metadata(&file_path)
                        .ok()
                        .filter(|meta| meta.is_file())
                        .map_or(0, |meta| meta.len());
                    let partial_bytes = fs::metadata(&part_path)
                        .ok()
                        .filter(|meta| meta.is_file())
                        .map_or(0, |meta| meta.len());

                    let status = if actual_bytes == component.expected_bytes
                        && component.expected_bytes > 0
                    {
                        present_bytes += actual_bytes;
                        "present"
                    } else if actual_bytes > 0 {
                        all_files_present = false;
                        "size_mismatch"
                    } else if partial_bytes > 0 {
                        all_files_present = false;
                        "partial"
                    } else {
                        all_files_present = false;
                        "missing"
                    };

                    ComponentStatus {
                        role: component.role,
                        label: component.label,
                        relative_path: component.relative_path,
                        expected_bytes: component.expected_bytes,
                        actual_bytes,
                        partial_bytes,
                        status,
                        official_url: component.download_url("https://huggingface.co"),
                        cn_mirror_url: component.download_url("https://hf-mirror.com"),
                        repo: component.repo,
                        revision: component.revision,
                        remote_path: component.remote_path,
                    }
                })
                .collect();

            let (manifest_exists, registered) = match pack.id {
                PACK_Z_IMAGE => {
                    let manifest_path = target_path.join("model.json");
                    let manifest_exists = manifest_path.is_file();
                    let manifest_ok = manifest_exists
                        && model::manifest_summary(&manifest_path)
                            .ok()
                            .is_some_and(|summary| {
                                model::check_package(target_path, &summary.model_digest).is_ok()
                            });
                    let dir_matches = !configured_model_dir.is_empty()
                        && fs::canonicalize(configured_model_dir).ok()
                            == fs::canonicalize(target_path).ok();
                    (manifest_exists, manifest_ok && dir_matches)
                }
                PACK_MINIMAX_H3_IMAGE => {
                    let manifest_path = target_path.join(model::H3_IMAGE_MANIFEST_FILENAME);
                    let manifest_exists = manifest_path.is_file();
                    let summary = manifest_exists
                        .then(|| model::manifest_summary(&manifest_path).ok())
                        .flatten()
                        .filter(|s| {
                            s.pipeline_id == model::H3_IMAGE_PIPELINE_ID
                                && model::check_manifest_in(
                                    target_path,
                                    model::H3_IMAGE_MANIFEST_FILENAME,
                                    &s.model_digest,
                                )
                                .is_ok()
                        });
                    let plugin_registered = summary.as_ref().is_some_and(|s| {
                        plugins::Registry::open(data_dir)
                            .ok()
                            .and_then(|reg| reg.get(&s.model_digest).cloned())
                            .is_some_and(|entry| entry.enabled && entry.check_available().is_ok())
                    });
                    (manifest_exists, plugin_registered)
                }
                PACK_MINIMAX_H3 => (h3_registered, h3_registered),
                _ => (false, false),
            };

            ModelPackStatus {
                id: pack.id,
                name: pack.name,
                subtitle: pack.subtitle,
                description: pack.description,
                total_bytes,
                present_bytes,
                registered,
                manifest_exists,
                all_files_present,
                target_dir: target_dir.clone(),
                subdirs: pack.subdirs.to_vec(),
                components,
            }
        })
        .collect();

    ModelSetupStatus {
        default_target_dir: default_dir,
        target_dir,
        target_dir_exists,
        mirrors: MIRROR_PRESETS.to_vec(),
        packs,
        active_job,
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct RegisterOutcome {
    pub pack_id: String,
    pub target_dir: String,
    pub model_digest: String,
}

pub fn register_pack(data_dir: &Path, pack_id: &str, target_dir: &str) -> Result<RegisterOutcome> {
    let root = local_folders::existing_directory(
        &validate_target_dir_path(target_dir)?,
        "Model directory",
    )?;
    match pack_id {
        PACK_Z_IMAGE => {
            let manifest_path = root.join("model.json");
            let verified = if manifest_path.is_file() {
                model::verify_package(&root).context(
                    "Existing model.json failed verification; check component files or remove stale model.json and retry",
                )?
            } else {
                let pack = find_pack(PACK_Z_IMAGE)?;
                for component in pack.components {
                    let file_path = root.join(component.relative_path);
                    ensure!(
                        file_path.is_file(),
                        "Missing component {} ({})",
                        component.label,
                        component.relative_path
                    );
                }
                let sources: Vec<model::Source> = pack
                    .components
                    .iter()
                    .map(|component| model::Source {
                        url: component.tree_url("https://huggingface.co"),
                        license: component.license.to_owned(),
                        component_ids: vec![component.role.to_owned()],
                    })
                    .collect();
                let manifest = model::create(
                    &root,
                    "pilot-layout-1".to_owned(),
                    "q3-k-q4-k-m".to_owned(),
                    PathBuf::from(Z_IMAGE_COMPONENTS[0].relative_path),
                    PathBuf::from(Z_IMAGE_COMPONENTS[1].relative_path),
                    PathBuf::from(Z_IMAGE_COMPONENTS[2].relative_path),
                    sources,
                )?;
                model::verify(&manifest)?
            };
            Ok(RegisterOutcome {
                pack_id: PACK_Z_IMAGE.to_owned(),
                target_dir: root.display().to_string(),
                model_digest: verified.summary.model_digest,
            })
        }
        PACK_MINIMAX_H3_IMAGE => {
            let manifest_path = root.join(model::H3_IMAGE_MANIFEST_FILENAME);
            let verified = if manifest_path.is_file() {
                model::verify_manifest_in(&root, model::H3_IMAGE_MANIFEST_FILENAME).context(
                    "Existing minimax-h3-image.model.json failed verification; check component files or remove stale manifest and retry",
                )?
            } else {
                let pack = find_pack(PACK_MINIMAX_H3_IMAGE)?;
                for component in pack.components {
                    let file_path = root.join(component.relative_path);
                    ensure!(
                        file_path.is_file(),
                        "Missing component {} ({})",
                        component.label,
                        component.relative_path
                    );
                }
                let sources: Vec<model::Source> = pack
                    .components
                    .iter()
                    .map(|component| model::Source {
                        url: component.tree_url("https://huggingface.co"),
                        license: component.license.to_owned(),
                        component_ids: vec![component.role.to_owned()],
                    })
                    .collect();
                let manifest = model::create_for_pipeline(
                    &root,
                    model::H3_IMAGE_MANIFEST_FILENAME,
                    model::H3_IMAGE_MODEL_ID,
                    model::H3_IMAGE_PIPELINE_ID,
                    MINIMAX_H3_IMAGE_REVISION.to_owned(),
                    "int8-convrot".to_owned(),
                    PathBuf::from(MINIMAX_H3_IMAGE_COMPONENTS[0].relative_path),
                    PathBuf::from(MINIMAX_H3_IMAGE_COMPONENTS[1].relative_path),
                    PathBuf::from(MINIMAX_H3_IMAGE_COMPONENTS[2].relative_path),
                    sources,
                )?;
                model::verify(&manifest)?
            };
            Ok(RegisterOutcome {
                pack_id: PACK_MINIMAX_H3_IMAGE.to_owned(),
                target_dir: root.display().to_string(),
                model_digest: verified.summary.model_digest,
            })
        }
        PACK_MINIMAX_H3 => {
            let registered = h3_model::register(data_dir, &root)?;
            Ok(RegisterOutcome {
                pack_id: PACK_MINIMAX_H3.to_owned(),
                target_dir: root.display().to_string(),
                model_digest: registered.model_digest,
            })
        }
        _ => bail!("Unknown model pack: {pack_id}"),
    }
}

#[derive(Clone, Debug, Deserialize)]
pub struct StartDownloadRequest {
    pub pack_id: String,
    pub target_dir: String,
    #[serde(default = "default_mirror_id")]
    pub mirror: String,
    #[serde(default)]
    pub custom_mirror_url: Option<String>,
    #[serde(default)]
    pub component_roles: Option<Vec<String>>,
    #[serde(default = "default_auto_register")]
    pub auto_register: bool,
}

fn default_mirror_id() -> String {
    MIRROR_HF_MIRROR.to_owned()
}

fn default_auto_register() -> bool {
    true
}

#[derive(Clone, Debug, Serialize)]
pub struct DownloadJobSnapshot {
    pub id: String,
    pub pack_id: String,
    pub target_dir: String,
    pub mirror_url: String,
    pub state: String,
    pub current_role: Option<String>,
    pub current_label: Option<String>,
    pub current_file: Option<String>,
    pub completed_files: usize,
    pub total_files: usize,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub speed_bps: u64,
    pub message: Option<String>,
    pub error: Option<String>,
}

struct ActiveControl {
    cancelled: Arc<AtomicBool>,
    child_pid: Arc<Mutex<Option<u32>>>,
}

struct DownloadState {
    active: Option<ActiveControl>,
    snapshot: Option<DownloadJobSnapshot>,
}

pub struct DownloadManager {
    state: Mutex<DownloadState>,
}

impl Default for DownloadManager {
    fn default() -> Self {
        Self {
            state: Mutex::new(DownloadState {
                active: None,
                snapshot: None,
            }),
        }
    }
}

impl DownloadManager {
    pub fn snapshot(&self) -> Option<DownloadJobSnapshot> {
        self.state
            .lock()
            .ok()
            .and_then(|guard| guard.snapshot.clone())
    }

    pub fn cancel(&self) -> bool {
        let Ok(mut guard) = self.state.lock() else {
            return false;
        };
        let Some(control) = guard.active.as_ref() else {
            return false;
        };
        control.cancelled.store(true, Ordering::SeqCst);
        if let Ok(pid_guard) = control.child_pid.lock()
            && let Some(pid) = *pid_guard
        {
            kill_process(pid);
        }
        if let Some(snapshot) = guard.snapshot.as_mut() {
            snapshot.state = "cancelled".to_owned();
            snapshot.speed_bps = 0;
            snapshot.message = Some("已取消下载，已下载部分已保留支持断点续传。".to_owned());
        }
        true
    }

    pub fn start(
        self: &Arc<Self>,
        data_dir: PathBuf,
        request: StartDownloadRequest,
        on_registered: Arc<dyn Fn(&RegisterOutcome) -> Result<()> + Send + Sync>,
    ) -> Result<DownloadJobSnapshot, (u16, String)> {
        let pack = find_pack(&request.pack_id).map_err(|e| (400, e.to_string()))?;
        let mirror_url = resolve_mirror_base(&request.mirror, request.custom_mirror_url.as_deref())
            .map_err(|e| (400, e.to_string()))?;
        let root = init_pack_directories(&request.target_dir, Some(pack.id))
            .map_err(|e| (400, e.to_string()))?;

        let selected_components: Vec<ComponentSpec> = pack
            .components
            .iter()
            .copied()
            .filter(|component| {
                request
                    .component_roles
                    .as_ref()
                    .is_none_or(|roles| roles.iter().any(|r| r == component.role))
            })
            .collect();
        if selected_components.is_empty() {
            return Err((400, "No matching model components selected".to_owned()));
        }

        let mut pending_components = Vec::new();
        let mut already_done_bytes = 0u64;
        let mut total_bytes = 0u64;
        for component in &selected_components {
            total_bytes += component.expected_bytes;
            let file_path = root.join(component.relative_path);
            let existing_len = fs::metadata(&file_path)
                .ok()
                .filter(|m| m.is_file())
                .map_or(0, |m| m.len());
            if existing_len == component.expected_bytes && component.expected_bytes > 0 {
                already_done_bytes += existing_len;
            } else {
                let part_len = fs::metadata(part_path_for(&file_path))
                    .ok()
                    .filter(|m| m.is_file())
                    .map_or(0, |m| m.len());
                already_done_bytes += part_len.min(component.expected_bytes);
                pending_components.push(*component);
            }
        }

        let job_id = uuid::Uuid::new_v4().to_string();
        let cancelled = Arc::new(AtomicBool::new(false));
        let child_pid = Arc::new(Mutex::new(None));
        let initial_completed = selected_components.len() - pending_components.len();
        let snapshot = DownloadJobSnapshot {
            id: job_id,
            pack_id: pack.id.to_owned(),
            target_dir: root.display().to_string(),
            mirror_url: mirror_url.clone(),
            state: if pending_components.is_empty() {
                "verifying".to_owned()
            } else {
                "downloading".to_owned()
            },
            current_role: pending_components.first().map(|c| c.role.to_owned()),
            current_label: pending_components.first().map(|c| c.label.to_owned()),
            current_file: pending_components
                .first()
                .map(|c| c.relative_path.to_owned()),
            completed_files: initial_completed,
            total_files: selected_components.len(),
            downloaded_bytes: already_done_bytes,
            total_bytes,
            speed_bps: 0,
            message: Some(if pending_components.is_empty() {
                "文件已齐全，正在校验并登记模型…".to_owned()
            } else {
                "正在连接下载源…".to_owned()
            }),
            error: None,
        };

        {
            let mut guard = self
                .state
                .lock()
                .map_err(|_| (500, "Download manager unavailable".to_owned()))?;
            if guard.active.is_some() {
                return Err((409, "已有模型下载任务正在进行中，请先等待完成或取消。".to_owned()));
            }
            guard.active = Some(ActiveControl {
                cancelled: Arc::clone(&cancelled),
                child_pid: Arc::clone(&child_pid),
            });
            guard.snapshot = Some(snapshot.clone());
        }

        let manager = Arc::clone(self);
        let auto_register = request.auto_register;
        let pack_id = pack.id;
        thread::spawn(move || {
            let result = run_download_worker(
                &manager,
                &data_dir,
                pack_id,
                &root,
                &mirror_url,
                &selected_components,
                &pending_components,
                auto_register,
                &cancelled,
                &child_pid,
                &*on_registered,
            );

            if let Ok(mut guard) = manager.state.lock() {
                guard.active = None;
                if let Some(snap) = guard.snapshot.as_mut() {
                    if cancelled.load(Ordering::SeqCst) {
                        snap.state = "cancelled".to_owned();
                        snap.speed_bps = 0;
                        snap.message =
                            Some("已取消下载，已下载部分已保留支持断点续传。".to_owned());
                    } else {
                        match result {
                            Ok(message) => {
                                snap.state = "completed".to_owned();
                                snap.speed_bps = 0;
                                snap.downloaded_bytes = snap.total_bytes;
                                snap.completed_files = snap.total_files;
                                snap.message = Some(message);
                                snap.error = None;
                            }
                            Err(error) => {
                                snap.state = "failed".to_owned();
                                snap.speed_bps = 0;
                                snap.error = Some(format!("{error:#}"));
                                snap.message = None;
                            }
                        }
                    }
                }
            }
        });

        Ok(snapshot)
    }

    fn update_snapshot(&self, update: impl FnOnce(&mut DownloadJobSnapshot)) {
        if let Ok(mut guard) = self.state.lock()
            && let Some(snap) = guard.snapshot.as_mut()
        {
            update(snap);
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn run_download_worker(
    manager: &DownloadManager,
    data_dir: &Path,
    pack_id: &str,
    root: &Path,
    mirror_url: &str,
    selected_components: &[ComponentSpec],
    pending_components: &[ComponentSpec],
    auto_register: bool,
    cancelled: &AtomicBool,
    child_pid: &Mutex<Option<u32>>,
    on_registered: &(dyn Fn(&RegisterOutcome) -> Result<()> + Send + Sync),
) -> Result<String> {
    let mut completed_files = selected_components.len() - pending_components.len();
    let mut completed_bytes: u64 = selected_components
        .iter()
        .filter(|component| {
            !pending_components
                .iter()
                .any(|pending| pending.role == component.role)
        })
        .map(|component| component.expected_bytes)
        .sum();

    for component in pending_components {
        if cancelled.load(Ordering::SeqCst) {
            return Ok("已取消下载".to_owned());
        }
        let final_path = root.join(component.relative_path);
        if let Some(parent) = final_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let part_path = part_path_for(&final_path);
        let url = component.download_url(mirror_url);

        manager.update_snapshot(|snap| {
            snap.state = "downloading".to_owned();
            snap.current_role = Some(component.role.to_owned());
            snap.current_label = Some(component.label.to_owned());
            snap.current_file = Some(component.relative_path.to_owned());
            snap.completed_files = completed_files;
            snap.message = Some(format!("正在下载 {}", component.label));
        });

        download_single_file(
            &url,
            &part_path,
            component.expected_bytes,
            completed_bytes,
            cancelled,
            child_pid,
            manager,
        )
        .with_context(|| format!("下载 {} 失败（{}）", component.label, url))?;

        if cancelled.load(Ordering::SeqCst) {
            return Ok("已取消下载".to_owned());
        }

        let part_len = fs::metadata(&part_path)
            .context("无法读取已下载的临时文件")?
            .len();
        if component.expected_bytes > 0 && part_len != component.expected_bytes {
            bail!(
                "文件大小校验失败：期望 {} 字节，实际 {} 字节（{}）",
                component.expected_bytes,
                part_len,
                component.relative_path
            );
        }

        if final_path.exists() {
            fs::remove_file(&final_path).with_context(|| {
                format!("无法替换已有不完整文件 {}", final_path.display())
            })?;
        }
        fs::rename(&part_path, &final_path).with_context(|| {
            format!(
                "无法将下载文件移动至目标路径 {}",
                final_path.display()
            )
        })?;

        completed_files += 1;
        completed_bytes += component.expected_bytes;
        manager.update_snapshot(|snap| {
            snap.completed_files = completed_files;
            snap.downloaded_bytes = completed_bytes;
        });
    }

    if auto_register {
        let pack = find_pack(pack_id)?;
        let all_ready = pack.components.iter().all(|component| {
            fs::metadata(root.join(component.relative_path))
                .ok()
                .filter(|m| m.is_file())
                .is_some_and(|m| m.len() == component.expected_bytes)
        });
        if all_ready {
            manager.update_snapshot(|snap| {
                snap.state = "verifying".to_owned();
                snap.speed_bps = 0;
                snap.message = Some("下载完成，正在校验文件并自动登记模型…".to_owned());
            });
            let outcome = register_pack(data_dir, pack_id, &root.display().to_string())?;
            on_registered(&outcome)?;
            return Ok("全部文件下载完成，并已校验登记就绪！".to_owned());
        }
    }

    Ok("所选模型文件已下载完成。".to_owned())
}

fn download_single_file(
    url: &str,
    part_path: &Path,
    expected_bytes: u64,
    prior_completed_bytes: u64,
    cancelled: &AtomicBool,
    child_pid: &Mutex<Option<u32>>,
    manager: &DownloadManager,
) -> Result<()> {
    let curl_bin = if cfg!(target_os = "windows") {
        "curl.exe"
    } else {
        "curl"
    };
    let mut command = Command::new(curl_bin);
    command
        .args([
            "-fL",
            "--continue-at",
            "-",
            "--connect-timeout",
            "20",
            "--retry",
            "3",
            "--retry-delay",
            "2",
            "--silent",
            "--show-error",
            "-o",
        ])
        .arg(part_path)
        .arg("--")
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = command.spawn().with_context(|| {
        format!("无法启动下载器 {curl_bin}，请确认系统已安装 curl")
    })?;

    if let Ok(mut pid_guard) = child_pid.lock() {
        *pid_guard = Some(child.id());
    }

    let mut last_bytes = fs::metadata(part_path).map_or(0, |m| m.len());
    let mut last_tick = Instant::now();
    let mut ema_speed = 0.0f64;

    loop {
        if cancelled.load(Ordering::SeqCst) {
            let _ = child.kill();
            let _ = child.wait();
            if let Ok(mut pid_guard) = child_pid.lock() {
                *pid_guard = None;
            }
            return Ok(());
        }

        let current_bytes = fs::metadata(part_path).map_or(last_bytes, |m| m.len());
        let elapsed = last_tick.elapsed().as_secs_f64();
        if elapsed >= 0.25 {
            let delta = current_bytes.saturating_sub(last_bytes) as f64;
            let inst_speed = delta / elapsed;
            ema_speed = if ema_speed == 0.0 {
                inst_speed
            } else {
                ema_speed * 0.65 + inst_speed * 0.35
            };
            last_bytes = current_bytes;
            last_tick = Instant::now();
            let clamped = if expected_bytes > 0 {
                current_bytes.min(expected_bytes)
            } else {
                current_bytes
            };
            manager.update_snapshot(|snap| {
                snap.downloaded_bytes = prior_completed_bytes + clamped;
                snap.speed_bps = ema_speed.max(0.0) as u64;
            });
        }

        if let Some(status) = child.try_wait()? {
            if let Ok(mut pid_guard) = child_pid.lock() {
                *pid_guard = None;
            }
            if !status.success() {
                let mut stderr_msg = String::new();
                if let Some(mut stderr) = child.stderr.take() {
                    use std::io::Read;
                    let _ = stderr.read_to_string(&mut stderr_msg);
                }
                let detail = stderr_msg.trim();
                if detail.is_empty() {
                    bail!("curl 退出码 {}", status.code().unwrap_or(-1));
                }
                bail!("{detail}");
            }
            return Ok(());
        }

        thread::sleep(Duration::from_millis(120));
    }
}

fn kill_process(pid: u32) {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let _ = Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/F", "/T"])
            .creation_flags(CREATE_NO_WINDOW)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = Command::new("kill")
            .args(["-TERM", &pid.to_string()])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mirror_url_resolution_and_validation() {
        assert_eq!(
            resolve_mirror_base("hf-mirror", None).unwrap(),
            "https://hf-mirror.com"
        );
        assert_eq!(
            resolve_mirror_base("huggingface", None).unwrap(),
            "https://huggingface.co"
        );
        assert_eq!(
            resolve_mirror_base("hf-mirror", Some("https://mirror.example.cn/")).unwrap(),
            "https://mirror.example.cn"
        );
        assert!(resolve_mirror_base("hf-mirror", Some("http://evil.example.com")).is_err());
        assert!(resolve_mirror_base("hf-mirror", Some("https://mirror.cn/a?x=1")).is_err());
        assert!(resolve_mirror_base("unknown", None).is_err());
    }

    #[test]
    fn component_urls_match_expected_hf_and_cn_mirror_layout() {
        let pack = find_pack(PACK_MINIMAX_H3).unwrap();
        let dit = &pack.components[0];
        assert_eq!(
            dit.download_url("https://hf-mirror.com"),
            "https://hf-mirror.com/Comfy-Org/MiniMax-H3/resolve/0fea91688aefb62d4eb94d5952f277f46c298284/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors"
        );
        let z_pack = find_pack(PACK_Z_IMAGE).unwrap();
        let vae = &z_pack.components[2];
        assert_eq!(
            vae.download_url("https://huggingface.co"),
            "https://huggingface.co/Comfy-Org/Z-Image-Turbo/resolve/6fc90a3b1b653e935a0d175e260736de25b84df5/split_files/vae/ae.safetensors"
        );
    }

    #[test]
    fn init_and_inspect_detects_missing_partial_and_mismatch() {
        let temp = tempfile::tempdir().unwrap();
        let data_dir = temp.path().join("data");
        fs::create_dir_all(&data_dir).unwrap();
        let model_dir = temp.path().join("models");

        let created = init_pack_directories(&model_dir.display().to_string(), Some("all")).unwrap();
        assert!(created.join("diffusion_models").is_dir());
        assert!(created.join("text_encoders").is_dir());
        assert!(created.join("clip_projections").is_dir());
        assert!(created.join("vae").is_dir());
        assert!(created.join("loras").is_dir());

        // Write a partial file and a mismatched file
        fs::write(
            created.join("vae/ae.safetensors.part"),
            vec![0u8; 4096],
        )
        .unwrap();
        fs::write(
            created.join("diffusion_models/z_image_turbo-Q3_K.gguf"),
            vec![1u8; 128],
        )
        .unwrap();

        let status = inspect_status(&data_dir, "", Some(&created.display().to_string()), None);
        assert_eq!(status.packs.len(), 3);
        let z = &status.packs[0];
        assert_eq!(z.id, PACK_Z_IMAGE);
        assert_eq!(z.components[0].status, "size_mismatch");
        assert_eq!(z.components[1].status, "missing");
        assert_eq!(z.components[2].status, "partial");
        assert_eq!(z.components[2].partial_bytes, 4096);
        let h3_img = &status.packs[1];
        assert_eq!(h3_img.id, PACK_MINIMAX_H3_IMAGE);
        assert_eq!(h3_img.components.len(), 3);
    }

    #[test]
    fn register_minimax_h3_image_creates_separate_manifest_and_verifies_as_plugin() {
        let temp = tempfile::tempdir().unwrap();
        let data_dir = temp.path().join("data");
        fs::create_dir_all(&data_dir).unwrap();
        let model_dir = init_pack_directories(
            &temp.path().join("models").display().to_string(),
            Some(PACK_MINIMAX_H3_IMAGE),
        )
        .unwrap();

        // Valid minimal safetensors header: 8-byte little-endian JSON length (2) + "{}"
        let mut sft = Vec::new();
        sft.extend_from_slice(&2u64.to_le_bytes());
        sft.extend_from_slice(b"{}");
        for component in MINIMAX_H3_IMAGE_COMPONENTS {
            fs::write(model_dir.join(component.relative_path), &sft).unwrap();
        }

        let outcome = register_pack(
            &data_dir,
            PACK_MINIMAX_H3_IMAGE,
            &model_dir.display().to_string(),
        )
        .unwrap();
        assert_eq!(outcome.pack_id, PACK_MINIMAX_H3_IMAGE);
        assert!(model_dir.join(model::H3_IMAGE_MANIFEST_FILENAME).is_file());
        assert!(!model_dir.join(model::DEFAULT_MANIFEST_FILENAME).exists());

        let plugin =
            plugins::InstalledPlugin::verify_manifest(&model_dir, model::H3_IMAGE_MANIFEST_FILENAME)
                .unwrap();
        assert_eq!(plugin.id, outcome.model_digest);
        assert!(plugin.check_available().is_ok());
    }
}
