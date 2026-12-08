use anyhow::{Context, Result, bail, ensure};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashSet},
    fs::{self, File, Metadata},
    io::{self, Read, Seek, Write},
    path::{Component as PathComponent, Path, PathBuf},
};

pub const Z_IMAGE_MODEL_ID: &str = "Tongyi-MAI/Z-Image-Turbo";
pub(crate) const PIPELINE_ID: &str = "z-image-turbo";
pub const H3_IMAGE_MODEL_ID: &str = "MiniMaxAI/MiniMax-H3-Image";
pub(crate) const H3_IMAGE_PIPELINE_ID: &str = "minimax-h3-image";
pub(crate) const DEFAULT_MANIFEST_FILENAME: &str = "model.json";
pub(crate) const H3_IMAGE_MANIFEST_FILENAME: &str = "minimax-h3-image.model.json";
pub const OPERATION: &str = "image.text_to_image@1";
const ROLES: [Role; 3] = [Role::DiffusionModel, Role::TextEncoder, Role::Vae];
const MAX_MANIFEST_BYTES: u64 = 1024 * 1024;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Role {
    DiffusionModel,
    TextEncoder,
    Vae,
}

impl Role {
    fn id(self) -> &'static str {
        match self {
            Self::DiffusionModel => "diffusion_model",
            Self::TextEncoder => "text_encoder",
            Self::Vae => "vae",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Format {
    Gguf,
    Safetensors,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Component {
    id: String,
    role: Role,
    format: Format,
    path: PathBuf,
    bytes: u64,
    sha256: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    quantization: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Pipeline {
    id: String,
    version: u32,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Source {
    pub url: String,
    pub license: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub component_ids: Vec<String>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Manifest {
    schema_version: String,
    model_id: String,
    revision: String,
    variant: String,
    pipeline: Pipeline,
    components: Vec<Component>,
    operations: Vec<String>,
    sources: Vec<Source>,
}

#[derive(Serialize)]
pub struct ModelSummary {
    pub model_id: String,
    pub revision: String,
    pub variant: String,
    #[serde(skip_serializing)]
    pub(crate) pipeline_id: String,
    pub model_digest: String,
    components: Vec<Component>,
}

pub(crate) type ComponentDigests = BTreeMap<String, String>;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Wiring {
    components: ComponentDigests,
    pub sampler: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weight_storage: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub vram_budget_gib: Option<u32>,
}

impl Wiring {
    pub(crate) fn validate(&self, expected: &ComponentDigests) -> Result<()> {
        ensure!(
            matches!(self.sampler.as_str(), "euler" | "heun"),
            "wiring.sampler must be euler or heun"
        );
        for (role, digest) in expected {
            let selected = self
                .components
                .get(role)
                .with_context(|| format!("wiring.components.{role} is not connected"))?;
            ensure!(
                selected == digest,
                "wiring.components.{role} does not match the registered component"
            );
        }
        for role in self.components.keys() {
            ensure!(
                expected.contains_key(role),
                "wiring.components.{role} is not a port on this model"
            );
        }
        Ok(())
    }
}

impl ModelSummary {
    pub(crate) fn digests(&self) -> ComponentDigests {
        self.components
            .iter()
            .map(|c| (c.role.id().to_owned(), c.sha256.clone()))
            .collect()
    }

    pub(crate) fn component_names(&self) -> BTreeMap<&str, String> {
        component_names(
            self.components
                .iter()
                .map(|c| (c.role.id(), c.path.as_path())),
        )
    }
}

pub(crate) fn component_names<'a>(
    paths: impl Iterator<Item = (&'a str, &'a Path)>,
) -> BTreeMap<&'a str, String> {
    paths
        .filter_map(|(role, path)| {
            path.file_name()
                .map(|name| (role, name.to_string_lossy().into_owned()))
        })
        .collect()
}

pub struct VerifiedModel {
    pub summary: ModelSummary,
    pub diffusion_model: VerifiedComponent,
    pub text_encoder: VerifiedComponent,
    pub vae: VerifiedComponent,
}

pub struct VerifiedComponent {
    pub path: PathBuf,
    metadata: Metadata,
}

impl VerifiedModel {
    pub(crate) fn check_components_unchanged(&self) -> Result<()> {
        for component in [&self.diffusion_model, &self.text_encoder, &self.vae] {
            check_metadata(
                &component.path,
                &component.metadata,
                &component.path.symlink_metadata()?,
            )?;
        }
        Ok(())
    }
}

pub fn init_directory(root: &Path) -> Result<PathBuf> {
    fs::create_dir_all(root)
        .with_context(|| format!("cannot create model directory {}", root.display()))?;
    let root = root.canonicalize().context("cannot open model directory")?;
    for role in ["diffusion_models", "text_encoders", "vae", "loras"] {
        let directory = root.join(role);
        fs::create_dir_all(&directory)
            .with_context(|| format!("cannot create model subdirectory {}", directory.display()))?;
        ensure!(
            directory.canonicalize()?.starts_with(&root),
            "model subdirectory must stay inside the model directory: {}",
            directory.display()
        );
    }
    Ok(root)
}

pub fn create(
    root: &Path,
    revision: String,
    variant: String,
    diffusion_model: PathBuf,
    text_encoder: PathBuf,
    vae: PathBuf,
    sources: Vec<Source>,
) -> Result<PathBuf> {
    create_for_pipeline(
        root,
        DEFAULT_MANIFEST_FILENAME,
        Z_IMAGE_MODEL_ID,
        PIPELINE_ID,
        revision,
        variant,
        diffusion_model,
        text_encoder,
        vae,
        sources,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn create_for_pipeline(
    root: &Path,
    manifest_filename: &str,
    model_id: &str,
    pipeline_id: &str,
    revision: String,
    variant: String,
    diffusion_model: PathBuf,
    text_encoder: PathBuf,
    vae: PathBuf,
    sources: Vec<Source>,
) -> Result<PathBuf> {
    let root = root
        .canonicalize()
        .context("cannot open model package directory")?;
    let destination = root.join(manifest_filename);
    ensure_absent(&destination)?;
    let components = ROLES
        .into_iter()
        .zip([diffusion_model, text_encoder, vae])
        .map(|(role, path)| {
            let format = match path.extension().and_then(|ext| ext.to_str()) {
                Some(ext) if ext.eq_ignore_ascii_case("gguf") => Format::Gguf,
                Some(ext)
                    if ext.eq_ignore_ascii_case("safetensors")
                        || ext.eq_ignore_ascii_case("sft") =>
                {
                    Format::Safetensors
                }
                _ => bail!("unsupported extension for {}", path.display()),
            };
            let resolved = resolve_component(&root, &path)?;
            let (metadata, sha256) = hash(&resolved, Some(format))?;
            let quantization = if format == Format::Gguf {
                path.file_stem()
                    .and_then(|stem| stem.to_str())
                    .and_then(|stem| stem.rsplit_once('-'))
                    .filter(|(_, suffix)| suffix.bytes().any(|byte| byte.is_ascii_digit()))
                    .map(|(_, suffix)| suffix.to_owned())
            } else {
                None
            };
            Ok(Component {
                id: role.id().to_owned(),
                role,
                format,
                path,
                bytes: metadata.len(),
                sha256,
                quantization,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    let manifest = Manifest {
        schema_version: "0.1".to_owned(),
        model_id: model_id.to_owned(),
        revision,
        variant,
        pipeline: Pipeline {
            id: pipeline_id.to_owned(),
            version: 1,
        },
        components,
        operations: vec![OPERATION.to_owned()],
        sources,
    };
    validate_manifest(&manifest)?;
    let mut temporary = tempfile::NamedTempFile::new_in(&root)?;
    serde_json::to_writer_pretty(&mut temporary, &manifest)?;
    writeln!(temporary)?;
    temporary.as_file().sync_all()?;
    temporary
        .persist_noclobber(&destination)
        .context("cannot publish model manifest")?;
    Ok(destination)
}

pub fn verify(path: &Path) -> Result<VerifiedModel> {
    verify_model(path, None)
}

pub(crate) fn manifest_summary(path: &Path) -> Result<ModelSummary> {
    let (_, manifest, digest) = read_manifest(path, None)?;
    Ok(manifest.into_summary(digest))
}

impl Manifest {
    fn into_summary(self, model_digest: String) -> ModelSummary {
        ModelSummary {
            model_id: self.model_id,
            revision: self.revision,
            variant: self.variant,
            pipeline_id: self.pipeline.id,
            model_digest,
            components: self.components,
        }
    }
}

pub(crate) fn verify_package(directory: &Path) -> Result<VerifiedModel> {
    verify_manifest_in(directory, DEFAULT_MANIFEST_FILENAME)
}

pub(crate) fn verify_manifest_in(directory: &Path, filename: &str) -> Result<VerifiedModel> {
    verify_model(&directory.join(filename), Some(directory))
}

pub(crate) fn check_package(directory: &Path, expected_digest: &str) -> Result<()> {
    check_manifest_in(directory, DEFAULT_MANIFEST_FILENAME, expected_digest)
}

pub(crate) fn check_manifest_in(
    directory: &Path,
    filename: &str,
    expected_digest: &str,
) -> Result<()> {
    let (path, manifest, model_digest) = read_manifest(&directory.join(filename), Some(directory))?;
    ensure!(
        model_digest == expected_digest,
        "model manifest has changed"
    );
    let root = path
        .parent()
        .context("model manifest has no parent directory")?;
    for component in &manifest.components {
        let resolved = resolve_component(root, &component.path)?;
        ensure!(
            fs::metadata(&resolved)?.len() == component.bytes,
            "size mismatch for {}",
            component.id
        );
    }
    Ok(())
}

fn read_manifest(
    path: &Path,
    package_directory: Option<&Path>,
) -> Result<(PathBuf, Manifest, String)> {
    let path = path.canonicalize().context("cannot open model manifest")?;
    if let Some(directory) = package_directory {
        ensure!(
            path.starts_with(directory),
            "model manifest must stay inside the package directory"
        );
    }
    let metadata = fs::metadata(&path)?;
    ensure!(
        metadata.is_file() && metadata.len() <= MAX_MANIFEST_BYTES,
        "model manifest must be a regular file of at most {MAX_MANIFEST_BYTES} bytes"
    );
    let mut original = Vec::new();
    File::open(&path)?
        .take(MAX_MANIFEST_BYTES + 1)
        .read_to_end(&mut original)?;
    ensure!(
        original.len() as u64 <= MAX_MANIFEST_BYTES,
        "model manifest is too large"
    );
    let manifest: Manifest = serde_json::from_slice(&original)
        .with_context(|| format!("invalid model manifest {}", path.display()))?;
    validate_manifest(&manifest)?;
    let model_digest = format!("{:x}", Sha256::digest(&original));
    Ok((path, manifest, model_digest))
}

fn verify_model(path: &Path, package_directory: Option<&Path>) -> Result<VerifiedModel> {
    let (path, manifest, model_digest) = read_manifest(path, package_directory)?;
    let root = path
        .parent()
        .context("model manifest has no parent directory")?;
    let mut paths = Vec::with_capacity(3);
    for role in ROLES {
        let component = manifest
            .components
            .iter()
            .find(|component| component.role == role)
            .with_context(|| format!("missing component role {}", role.id()))?;
        let resolved = resolve_component(root, &component.path)?;
        ensure!(
            fs::metadata(&resolved)?.len() == component.bytes,
            "size mismatch for {}",
            component.id
        );
        let (metadata, digest) = hash(&resolved, Some(component.format))?;
        ensure!(
            metadata.len() == component.bytes && digest == component.sha256,
            "SHA-256 mismatch for {}",
            component.id
        );
        paths.push(VerifiedComponent {
            path: resolved,
            metadata,
        });
    }
    let [diffusion_model, text_encoder, vae] = paths
        .try_into()
        .map_err(|_| anyhow::anyhow!("expected three verified components"))?;
    Ok(VerifiedModel {
        summary: manifest.into_summary(model_digest),
        diffusion_model,
        text_encoder,
        vae,
    })
}

fn validate_manifest(manifest: &Manifest) -> Result<()> {
    ensure!(
        manifest.schema_version == "0.1",
        "unsupported model schema version"
    );
    let supported_identity = matches!(
        (manifest.model_id.as_str(), manifest.pipeline.id.as_str()),
        (Z_IMAGE_MODEL_ID, PIPELINE_ID) | (H3_IMAGE_MODEL_ID, H3_IMAGE_PIPELINE_ID)
    );
    ensure!(
        supported_identity && manifest.pipeline.version == 1,
        "unsupported model_id or pipeline (expected {Z_IMAGE_MODEL_ID} or {H3_IMAGE_MODEL_ID})"
    );
    ensure!(
        manifest.operations == [OPERATION],
        "expected only {OPERATION}"
    );
    ensure!(
        !manifest.revision.trim().is_empty() && !manifest.variant.trim().is_empty(),
        "model revision and variant are required"
    );

    let mut ids = HashSet::new();
    let mut roles = HashSet::new();
    for component in &manifest.components {
        ensure!(
            !component.id.trim().is_empty() && ids.insert(component.id.as_str()),
            "component IDs must be nonempty and unique"
        );
        ensure!(
            roles.insert(component.role),
            "duplicate component role {}",
            component.role.id()
        );
        ensure!(
            component.bytes > 0
                && component.sha256.len() == 64
                && component
                    .sha256
                    .bytes()
                    .all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c)),
            "invalid size or SHA-256 for {}",
            component.id
        );
        ensure!(
            component.role != Role::Vae || component.format == Format::Safetensors,
            "this pilot requires a Safetensors VAE"
        );
    }
    ensure!(
        roles.len() == ROLES.len(),
        "model must supply a diffusion model, text encoder, and VAE"
    );
    ensure!(
        !manifest.sources.is_empty(),
        "at least one model source is required"
    );
    for source in &manifest.sources {
        ensure!(
            source.url.starts_with("https://") && !source.license.trim().is_empty(),
            "each source requires an HTTPS URL and license"
        );
        ensure!(
            source
                .component_ids
                .iter()
                .all(|id| ids.contains(id.as_str())),
            "source refers to an unknown component ID"
        );
    }
    Ok(())
}

pub(crate) fn resolve_component(root: &Path, path: &Path) -> Result<PathBuf> {
    ensure!(
        !path.as_os_str().is_empty()
            && path
                .components()
                .all(|part| matches!(part, PathComponent::Normal(_))),
        "component path must be relative to the package: {}",
        path.display()
    );
    let resolved = root
        .join(path)
        .canonicalize()
        .with_context(|| format!("missing model component {}", path.display()))?;
    ensure!(
        resolved.starts_with(root) && resolved.is_file(),
        "component must be a regular file inside the package: {}",
        path.display()
    );
    Ok(resolved)
}

pub(crate) fn hash_file(path: &Path) -> Result<(u64, String)> {
    let (metadata, digest) = hash(path, None)?;
    Ok((metadata.len(), digest))
}

pub(crate) fn hash_safetensors(path: &Path) -> Result<(Metadata, String)> {
    hash(path, Some(Format::Safetensors))
}

fn hash(path: &Path, format: Option<Format>) -> Result<(Metadata, String)> {
    let mut file = File::open(path).with_context(|| format!("cannot read {}", path.display()))?;
    let before = file.metadata()?;
    ensure!(before.is_file(), "not a regular file: {}", path.display());
    if let Some(format) = format {
        check_format(&mut file, &before, format)
            .with_context(|| format!("invalid model file {}", path.display()))?;
        file.rewind()?;
    }
    let mut digest = Sha256::new();
    let bytes = io::copy(&mut file, &mut digest)?;
    check_metadata(path, &before, &file.metadata()?)?;
    ensure!(
        bytes == before.len(),
        "file changed while reading {}",
        path.display()
    );
    Ok((before, format!("{:x}", digest.finalize())))
}

fn check_format(file: &mut File, metadata: &Metadata, format: Format) -> Result<()> {
    let mut prefix = [0; 9];
    file.read_exact(&mut prefix)?;
    match format {
        Format::Gguf => ensure!(
            &prefix[..4] == b"GGUF" && metadata.len() >= 24,
            "expected GGUF header"
        ),
        Format::Safetensors => {
            let header_len =
                u64::from_le_bytes(prefix[..8].try_into().expect("eight header bytes"));
            ensure!(
                (2..=100_000_000).contains(&header_len)
                    && header_len <= metadata.len() - 8
                    && prefix[8] == b'{',
                "expected Safetensors header"
            );
        }
    }
    Ok(())
}

fn check_metadata(path: &Path, before: &Metadata, after: &Metadata) -> Result<()> {
    ensure!(
        after.is_file() && before.len() == after.len() && before.modified()? == after.modified()?,
        "file changed: {}",
        path.display()
    );
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        ensure!(
            (
                before.dev(),
                before.ino(),
                before.ctime(),
                before.ctime_nsec()
            ) == (after.dev(), after.ino(), after.ctime(), after.ctime_nsec()),
            "file changed: {}",
            path.display()
        );
    }
    Ok(())
}

pub(crate) fn ensure_absent(path: &Path) -> Result<()> {
    match path.symlink_metadata() {
        Ok(_) => bail!("refusing to overwrite {}", path.display()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error).with_context(|| format!("cannot check {}", path.display())),
    }
}
