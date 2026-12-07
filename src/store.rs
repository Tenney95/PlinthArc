use anyhow::{Context, Result};
use rusqlite::{Connection, OptionalExtension, Row, params, types::Type};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
pub struct Settings {
    pub model_dir: String,
    pub output_dir: String,
    pub backend: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            model_dir: String::new(),
            output_dir: String::new(),
            backend: if cfg!(target_os = "macos") {
                "MTL0"
            } else {
                "CUDA0"
            }
            .to_owned(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct Run {
    pub id: String,
    pub status: String,
    pub request: Value,
    pub error: Option<String>,
    pub report: Option<Value>,
    pub created_at: i64,
}

pub enum ReplayLookup {
    Match(Run),
    Conflict,
    Miss,
}

const RUN_FIELDS: &str = "id, status, request, error, report, created_at";

pub struct Store {
    connection: Connection,
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let connection = Connection::open(path)?;
        connection.execute_batch(
            "
            PRAGMA journal_mode = DELETE;
            PRAGMA synchronous = EXTRA;
            PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS settings (
                singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
                body TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS runs (
                id TEXT PRIMARY KEY,
                submission_key TEXT NOT NULL UNIQUE,
                request TEXT NOT NULL,
                status TEXT NOT NULL,
                error TEXT,
                report TEXT,
                image TEXT NOT NULL,
                created_at INTEGER NOT NULL DEFAULT (unixepoch())
            );
            UPDATE runs SET status = 'interrupted', error = 'Service stopped during generation'
                WHERE status = 'running';
        ",
        )?;
        Ok(Self { connection })
    }

    pub fn load_settings(&self) -> Result<Settings> {
        let saved: Option<String> = self
            .connection
            .query_row("SELECT body FROM settings WHERE singleton = 1", [], |row| {
                row.get(0)
            })
            .optional()?;
        Ok(saved
            .as_deref()
            .map(serde_json::from_str)
            .transpose()?
            .unwrap_or_default())
    }

    pub fn save_settings(&self, settings: &Settings) -> Result<()> {
        let body = serde_json::to_string(settings)?;
        self.connection.execute(
            "INSERT INTO settings (singleton, body) VALUES (1, ?1)
             ON CONFLICT (singleton) DO UPDATE SET body = excluded.body",
            [body],
        )?;
        Ok(())
    }

    pub fn list_runs(&self) -> Result<Vec<Run>> {
        let mut statement = self.connection.prepare(&format!(
            "SELECT {RUN_FIELDS} FROM runs ORDER BY rowid DESC LIMIT 100"
        ))?;
        let runs = statement
            .query_map([], run_from_row)?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        Ok(runs)
    }

    pub fn get_run(&self, id: &str) -> Result<Option<Run>> {
        Ok(self
            .connection
            .query_row(
                &format!("SELECT {RUN_FIELDS} FROM runs WHERE id = ?1"),
                [id],
                run_from_row,
            )
            .optional()?)
    }

    pub fn replay_run(&self, key: &str, body: &str) -> Result<ReplayLookup> {
        let record = self
            .connection
            .query_row(
                &format!("SELECT {RUN_FIELDS}, request FROM runs WHERE submission_key = ?1"),
                [key],
                |row| Ok((row.get::<_, String>(6)?, run_from_row(row)?)),
            )
            .optional()?;
        Ok(match record {
            Some((existing, run)) if existing == body => ReplayLookup::Match(run),
            Some(_) => ReplayLookup::Conflict,
            None => ReplayLookup::Miss,
        })
    }

    pub fn has_running_run(&self) -> Result<bool> {
        Ok(self.connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM runs WHERE status = 'running')",
            [],
            |row| row.get::<_, bool>(0),
        )?)
    }

    pub fn insert_run(&self, id: &str, key: &str, body: &str, output: &Path) -> Result<Run> {
        let output_path = output.to_str().context("Output path must be UTF-8")?;
        Ok(self.connection.query_row(
            &format!(
                "INSERT INTO runs (id, submission_key, request, status, image)
                 VALUES (?1, ?2, ?3, 'running', ?4) RETURNING {RUN_FIELDS}"
            ),
            params![id, key, body, output_path],
            run_from_row,
        )?)
    }

    pub fn finish_run(&self, id: &str, result: Result<String>) -> Result<()> {
        match result {
            Ok(report) => self.connection.execute(
                "UPDATE runs SET status = 'succeeded', report = ?2 WHERE id = ?1",
                params![id, report],
            ),
            Err(error) => self.connection.execute(
                "UPDATE runs SET status = 'failed', error = ?2 WHERE id = ?1",
                params![id, format!("{error:#}")],
            ),
        }?;
        Ok(())
    }

    pub fn succeeded_output(&self, id: &str) -> Result<Option<(PathBuf, Value)>> {
        Ok(self
            .connection
            .query_row(
                "SELECT image, report FROM runs WHERE id = ?1 AND status = 'succeeded'",
                [id],
                |row| {
                    Ok((
                        PathBuf::from(row.get::<_, String>(0)?),
                        decode_json(&row.get::<_, String>(1)?, 1)?,
                    ))
                },
            )
            .optional()?)
    }
}

fn run_from_row(row: &Row<'_>) -> rusqlite::Result<Run> {
    Ok(Run {
        id: row.get(0)?,
        status: row.get(1)?,
        request: decode_json(&row.get::<_, String>(2)?, 2)?,
        error: row.get(3)?,
        report: row
            .get::<_, Option<String>>(4)?
            .as_deref()
            .map(|json| decode_json(json, 4))
            .transpose()?,
        created_at: row.get(5)?,
    })
}

fn decode_json<T: serde::de::DeserializeOwned>(json: &str, index: usize) -> rusqlite::Result<T> {
    serde_json::from_str(json).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(index, Type::Text, Box::new(error))
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn store_persists_settings_tracks_idempotency_and_recovers_interrupted_runs() {
        let dir = tempfile::tempdir().unwrap();
        let db_path = dir.path().join("arc.sqlite3");
        {
            let store = Store::open(&db_path).unwrap();
            let settings = Settings {
                model_dir: "/models".into(),
                output_dir: "/out".into(),
                backend: "CUDA0".into(),
            };
            store.save_settings(&settings).unwrap();
            assert_eq!(store.load_settings().unwrap(), settings);

            let body = json!({"prompt": "cat"}).to_string();
            let run = store
                .insert_run("run-1", "key-1", &body, Path::new("/out/a.png"))
                .unwrap();
            assert_eq!(run.status, "running");
            assert!(store.has_running_run().unwrap());
            assert!(matches!(
                store.replay_run("key-1", &body).unwrap(),
                ReplayLookup::Match(r) if r.id == "run-1"
            ));
            assert!(matches!(
                store.replay_run("key-1", r#"{"prompt":"dog"}"#).unwrap(),
                ReplayLookup::Conflict
            ));
        }

        // Re-opening marks previously running jobs as interrupted.
        let reopened = Store::open(&db_path).unwrap();
        assert!(!reopened.has_running_run().unwrap());
        let recovered = reopened.get_run("run-1").unwrap().unwrap();
        assert_eq!(recovered.status, "interrupted");
    }
}
