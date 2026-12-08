use crate::{local_folders, model};
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::{
    fs::File,
    io::ErrorKind,
    path::{Path, PathBuf},
};

#[derive(Clone, Deserialize, Serialize)]
pub(crate) struct InstalledPlugin {
    pub(crate) id: String,
    model_id: String,
    revision: String,
    variant: String,
    pub(crate) enabled: bool,
    pub(crate) directory: PathBuf,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) manifest_name: Option<String>,
}

#[derive(Serialize)]
pub(crate) struct PluginView {
    id: String,
    model_id: String,
    revision: String,
    variant: String,
    enabled: bool,
    available: bool,
}

impl InstalledPlugin {
    pub(crate) fn verify(directory: &Path) -> Result<Self> {
        Self::verify_manifest(directory, model::DEFAULT_MANIFEST_FILENAME)
    }

    pub(crate) fn verify_manifest(directory: &Path, manifest_name: &str) -> Result<Self> {
        let directory = local_folders::existing_directory(directory, "Plugin directory")?;
        let summary = model::verify_manifest_in(&directory, manifest_name)?.summary;
        Ok(Self {
            id: summary.model_digest,
            model_id: summary.model_id,
            revision: summary.revision,
            variant: summary.variant,
            enabled: true,
            directory,
            manifest_name: (manifest_name != model::DEFAULT_MANIFEST_FILENAME)
                .then(|| manifest_name.to_owned()),
        })
    }

    pub(crate) fn manifest_filename(&self) -> &str {
        self.manifest_name
            .as_deref()
            .unwrap_or(model::DEFAULT_MANIFEST_FILENAME)
    }

    pub(crate) fn check_available(&self) -> Result<()> {
        model::check_manifest_in(&self.directory, self.manifest_filename(), &self.id)
    }

    pub(crate) fn view(&self) -> PluginView {
        PluginView {
            id: self.id.clone(),
            model_id: self.model_id.clone(),
            revision: self.revision.clone(),
            variant: self.variant.clone(),
            enabled: self.enabled,
            available: self.check_available().is_ok(),
        }
    }
}

pub(crate) struct Registry {
    path: PathBuf,
    entries: Vec<InstalledPlugin>,
}

impl Registry {
    pub(crate) fn open(data_dir: &Path) -> Result<Self> {
        let path = data_dir.join("plugins.json");
        let entries = match File::open(&path) {
            Ok(file) => serde_json::from_reader(file).context("cannot read plugin registry")?,
            Err(error) if error.kind() == ErrorKind::NotFound => Vec::new(),
            Err(error) => return Err(error).context("cannot open plugin registry"),
        };
        Ok(Self { path, entries })
    }

    pub(crate) fn entries(&self) -> &[InstalledPlugin] {
        &self.entries
    }

    pub(crate) fn get(&self, id: &str) -> Option<&InstalledPlugin> {
        self.entries.iter().find(|entry| entry.id == id)
    }

    pub(crate) fn insert(&mut self, entry: InstalledPlugin) -> Result<bool> {
        if self.get(&entry.id).is_some() {
            return Ok(false);
        }
        let mut entries = self.entries.clone();
        entries.push(entry);
        self.save(entries)?;
        Ok(true)
    }

    pub(crate) fn set_enabled(
        &mut self,
        id: &str,
        enabled: bool,
    ) -> Result<Option<InstalledPlugin>> {
        let mut entries = self.entries.clone();
        let Some(entry) = entries.iter_mut().find(|entry| entry.id == id) else {
            return Ok(None);
        };
        let changed = entry.enabled != enabled;
        entry.enabled = enabled;
        let updated = entry.clone();
        if changed {
            self.save(entries)?;
        }
        Ok(Some(updated))
    }

    pub(crate) fn remove(&mut self, id: &str) -> Result<bool> {
        let Some(index) = self.entries.iter().position(|entry| entry.id == id) else {
            return Ok(false);
        };
        let mut entries = self.entries.clone();
        entries.remove(index);
        self.save(entries)?;
        Ok(true)
    }

    fn save(&mut self, entries: Vec<InstalledPlugin>) -> Result<()> {
        let directory = self
            .path
            .parent()
            .context("plugin registry has no directory")?;
        let mut file = tempfile::NamedTempFile::new_in(directory)?;
        serde_json::to_writer_pretty(&mut file, &entries)?;
        file.as_file().sync_all()?;
        file.persist(&self.path)
            .context("cannot save plugin registry")?;
        self.entries = entries;
        Ok(())
    }
}
