use crate::{
    h3::{I2V, T2V},
    local_folders, model,
};
use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, Metadata},
    io::{self, Read, Write},
    path::{Path, PathBuf},
    time::SystemTime,
};

const MODEL_ID: &str = "MiniMaxAI/MiniMax-H3";
const REVISION: &str = "0fea91688aefb62d4eb94d5952f277f46c298284";
const VARIANT: &str = "fl2va-pruned-int8-convrot-4b";
const REGISTRATION_LIMIT: u64 = 1024 * 1024;

struct Component {
    role: &'static str,
    relative_path: &'static str,
    bytes: u64,
    sha256: &'static str,
    quantization: &'static str,
}

const COMPONENTS: [Component; 5] = [
    Component {
        role: "diffusion_model",
        relative_path: "diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors",
        bytes: 20_970_379_616,
        sha256: "e889202c41dafb67b10d67b97f0d8541508036a6090af23425a5c2615d03c47a",
        quantization: "int8-convrot",
    },
    Component {
        role: "text_encoder",
        relative_path: "text_encoders/qwen3vl_4b_int8_convrot.safetensors",
        bytes: 5_374_169_456,
        sha256: "ebbb3efdf4a6e1b766e32f6dc4fa92af9530edede0968c070b3e604aeca413aa",
        quantization: "int8-convrot",
    },
    Component {
        role: "embeddings_connectors",
        relative_path: "clip_projections/mmh3-4b-ClipProj-v3.1.safetensors",
        bytes: 26_256_128,
        sha256: "0184e5c8d666a131962506d21949c2d8a8c6f33445b7b5e347e9a7e0a5baa819",
        quantization: "fp16",
    },
    Component {
        role: "video_vae",
        relative_path: "vae/minimax_h3_video_vae_int8_convrot.safetensors",
        bytes: 2_811_065_184,
        sha256: "52a2c8c73583c86e4f41cdcce3a6ad0ea562987bc0bf3d60a0cef5f5c8e60c0e",
        quantization: "int8-convrot",
    },
    Component {
        role: "audio_vae",
        relative_path: "vae/minimax_h3_audio_vae_fp32.safetensors",
        bytes: 605_254_808,
        sha256: "8e505d95dd1561d47abd43d4238fd40d9bb1ae9e147ed0a4cba778d76ae4db48",
        quantization: "fp32",
    },
];

#[derive(Clone, Debug)]
pub struct H3Model {
    pub model_digest: String,
    pub model_id: String,
    pub revision: String,
    pub variant: String,
    pub diffusion_model: PathBuf,
    pub text_encoder: PathBuf,
    pub embeddings_connectors: PathBuf,
    pub video_vae: PathBuf,
    pub audio_vae: PathBuf,
    root: PathBuf,
    stamps: [FileStamp; 5],
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(deny_unknown_fields)]
struct FileStamp {
    path: PathBuf,
    modified: SystemTime,
    created: Option<SystemTime>,
}

impl FileStamp {
    fn read(path: PathBuf, metadata: &Metadata, component: &Component) -> Result<Self> {
        ensure!(
            metadata.is_file() && metadata.len() == component.bytes,
            "unexpected size for H3 component {}",
            component.role
        );
        Ok(Self {
            path,
            modified: metadata.modified()?,
            created: metadata.created().ok(),
        })
    }
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Registration {
    model_digest: String,
    root: PathBuf,
    stamps: [FileStamp; 5],
}

impl H3Model {
    pub(crate) fn component_names(&self) -> std::collections::BTreeMap<&str, String> {
        model::component_names(
            COMPONENTS
                .iter()
                .zip(&self.stamps)
                .map(|(c, stamp)| (c.role, stamp.path.as_path())),
        )
    }

    pub fn check_available(&self) -> Result<()> {
        ensure!(
            self.root.is_absolute() && self.root.canonicalize()? == self.root,
            "the registered H3 model directory has moved"
        );
        let paths = [
            &self.diffusion_model,
            &self.text_encoder,
            &self.embeddings_connectors,
            &self.video_vae,
            &self.audio_vae,
        ];
        for ((component, registered), path) in COMPONENTS.iter().zip(&self.stamps).zip(paths) {
            let current = resolve_component(&self.root, component)?;
            let metadata = current.symlink_metadata()?;
            ensure!(
                &current == path && FileStamp::read(current, &metadata, component)? == *registered,
                "H3 component {} has changed since registration",
                component.role
            );
        }
        Ok(())
    }
}

pub(crate) fn component_digests() -> model::ComponentDigests {
    COMPONENTS
        .iter()
        .map(|c| (c.role.to_owned(), c.sha256.to_owned()))
        .collect()
}

fn resolve_component(root: &Path, component: &Component) -> Result<PathBuf> {
    model::resolve_component(root, Path::new(component.relative_path))
        .with_context(|| format!("cannot resolve H3 component {}", component.role))
}

impl From<Registration> for H3Model {
    fn from(registration: Registration) -> Self {
        let [
            diffusion_model,
            text_encoder,
            embeddings_connectors,
            video_vae,
            audio_vae,
        ] = registration
            .stamps
            .each_ref()
            .map(|stamp| stamp.path.clone());
        Self {
            model_digest: registration.model_digest,
            model_id: MODEL_ID.to_owned(),
            revision: REVISION.to_owned(),
            variant: VARIANT.to_owned(),
            diffusion_model,
            text_encoder,
            embeddings_connectors,
            video_vae,
            audio_vae,
            root: registration.root,
            stamps: registration.stamps,
        }
    }
}

/// Register the fixed H3 model bundle in place under the caller's coordinator lock.
pub fn register(data_dir: &Path, root: &Path) -> Result<H3Model> {
    let root = local_folders::existing_directory(root, "H3 model directory")?;
    let mut stamps = Vec::with_capacity(COMPONENTS.len());
    for component in &COMPONENTS {
        let path = resolve_component(&root, component)?;
        let before = FileStamp::read(path.clone(), &path.symlink_metadata()?, component)?;
        let (metadata, sha256) = model::hash_safetensors(&path)
            .with_context(|| format!("cannot verify H3 component {}", component.role))?;
        ensure!(
            sha256 == component.sha256,
            "SHA-256 mismatch for H3 component {}",
            component.role
        );
        let after = FileStamp::read(path, &metadata, component)?;
        ensure!(
            before == after,
            "H3 component {} changed while hashing",
            component.role
        );
        stamps.push(after);
    }

    let (manifest, model_digest) = profile_manifest()?;
    let registration = Registration {
        model_digest,
        root,
        stamps: stamps
            .try_into()
            .expect("one stamp for each fixed component"),
    };
    let destination = manifest_path(data_dir, &registration.model_digest);
    match read_small(&destination, manifest.len() as u64) {
        Ok(Some(original)) => ensure!(original == manifest, "stored H3 manifest has changed"),
        Ok(None) => write_atomic(&destination, &manifest, false)?,
        Err(error) => return Err(error).context("cannot read the stored H3 manifest"),
    }
    write_atomic(
        &registration_path(data_dir),
        &serde_json::to_vec(&registration)?,
        true,
    )?;
    Ok(registration.into())
}

/// Read the original manifest identity and the local file locations without hashing weights.
pub fn load(data_dir: &Path) -> Result<Option<H3Model>> {
    let Some(bytes) = read_small(&registration_path(data_dir), REGISTRATION_LIMIT)? else {
        return Ok(None);
    };
    let registration: Registration =
        serde_json::from_slice(&bytes).context("invalid H3 model registration")?;
    let (manifest, digest) = profile_manifest()?;
    ensure!(
        registration.model_digest == digest,
        "unsupported H3 manifest identity"
    );
    ensure!(
        read_small(&manifest_path(data_dir, &digest), manifest.len() as u64)?.as_deref()
            == Some(manifest.as_slice()),
        "stored H3 manifest is missing or has changed"
    );
    Ok(Some(registration.into()))
}

fn profile_manifest() -> Result<(Vec<u8>, String)> {
    let components: Vec<_> = COMPONENTS
        .iter()
        .map(|component| {
            json!({
                "id": component.role,
                "role": component.role,
                "format": "safetensors",
                "path": component.relative_path,
                "bytes": component.bytes,
                "sha256": component.sha256,
                "quantization": component.quantization,
            })
        })
        .collect();
    let mut manifest = serde_json::to_vec_pretty(&json!({
        "schema_version": "0.1",
        "model_id": MODEL_ID,
        "revision": REVISION,
        "variant": VARIANT,
        "pipeline": { "id": "minimax-h3-fl2va", "version": 1 },
        "operations": [T2V, I2V],
        "components": components,
        "sources": [
            {
                "url": format!("https://huggingface.co/Comfy-Org/MiniMax-H3/tree/{REVISION}"),
                "license": "https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE",
                "component_ids": ["diffusion_model", "video_vae", "audio_vae"],
            },
            {
                "url": "https://huggingface.co/Stick9190/qwen3vl_4b_int8_convrot/tree/d9449494156acb47a84c68777d78bd8d9d5df97d",
                "license": "Apache-2.0",
                "component_ids": ["text_encoder"],
            },
            {
                "url": "https://huggingface.co/NicoLab28/ClipProj-MiniMax-H3/tree/388c3212f4c74c4bd3493e07ca64806d234ecaff",
                "license": "MIT",
                "component_ids": ["embeddings_connectors"],
            },
        ],
    }))?;
    manifest.push(b'\n');
    let digest = format!("{:x}", Sha256::digest(&manifest));
    Ok((manifest, digest))
}

fn registration_path(data_dir: &Path) -> PathBuf {
    data_dir.join("library").join("h3-registration.json")
}

fn manifest_path(data_dir: &Path, digest: &str) -> PathBuf {
    data_dir
        .join("library")
        .join("manifests")
        .join(digest)
        .join("model.json")
}

fn read_small(path: &Path, limit: u64) -> Result<Option<Vec<u8>>> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.into()),
    };
    let metadata = file.metadata()?;
    ensure!(
        metadata.is_file() && metadata.len() <= limit,
        "invalid H3 metadata file"
    );
    let mut bytes = Vec::new();
    file.take(limit + 1).read_to_end(&mut bytes)?;
    ensure!(bytes.len() as u64 <= limit, "H3 metadata is too large");
    Ok(Some(bytes))
}

fn write_atomic(path: &Path, bytes: &[u8], replace: bool) -> Result<()> {
    let parent = path.parent().context("H3 metadata path has no parent")?;
    fs::create_dir_all(parent)?;
    let mut staged = tempfile::NamedTempFile::new_in(parent)?;
    staged.write_all(bytes)?;
    staged.as_file().sync_all()?;
    if replace {
        staged
            .persist(path)
            .context("cannot publish H3 registration")?;
    } else {
        staged
            .persist_noclobber(path)
            .context("cannot publish the H3 manifest")?;
    }
    #[cfg(unix)]
    File::open(parent)?.sync_all()?;
    Ok(())
}
