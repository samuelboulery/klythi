use anyhow::{anyhow, Result};
use chrono::{DateTime, Local, Utc};
use log::{debug, error, info, warn};
use rusqlite::{params, Connection, OptionalExtension};
use rusqlite_migration::{MigrationDefinitionError, Migrations, M};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_specta::Event;

use crate::api::history::{Dictation, DictationHistoryChanged};
use crate::api::modes::AppRef;
use crate::language_detection::{LanguageDecision, LanguageSource};
use crate::notices::{Notice, NoticeCode, NoticeSource};

/// Database migrations for transcription history.
/// Each migration is applied in order. The library tracks which migrations
/// have been applied using SQLite's user_version pragma.
///
/// Note: For users upgrading from tauri-plugin-sql, migrate_from_tauri_plugin_sql()
/// converts the old _sqlx_migrations table tracking to the user_version pragma,
/// ensuring migrations don't re-run on existing databases.
static MIGRATIONS: &[M] = &[
    M::up(
        "CREATE TABLE IF NOT EXISTS transcription_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_name TEXT NOT NULL,
            timestamp INTEGER NOT NULL,
            saved BOOLEAN NOT NULL DEFAULT 0,
            title TEXT NOT NULL,
            transcription_text TEXT NOT NULL
        );",
    ),
    M::up("ALTER TABLE transcription_history ADD COLUMN post_processed_text TEXT;"),
    M::up("ALTER TABLE transcription_history ADD COLUMN post_process_prompt TEXT;"),
    M::up("ALTER TABLE transcription_history ADD COLUMN post_process_requested BOOLEAN NOT NULL DEFAULT 0;"),
];

/// Nullable columns added outside [`MIGRATIONS`], with their type; see
/// [`HistoryManager::apply_migrations`]. klythi: the app and the mode of a
/// dictation, the text before the replacements and the mode, the length of
/// the sound and the trash (`VueHistorique.swift`).
const ADDED_COLUMNS: &[(&str, &str)] = &[
    ("source_name", "TEXT"),
    ("language", "TEXT"),
    ("language_source", "TEXT"),
    ("app_name", "TEXT"),
    ("app_id", "TEXT"),
    ("mode_name", "TEXT"),
    ("raw_text", "TEXT"),
    ("audio_ms", "INTEGER"),
    ("deleted_at", "INTEGER"),
];

/// Every column a [`Dictation`] is read from.
const DICTATION_COLUMNS: &str = "id, file_name, timestamp, transcription_text, \
    post_processed_text, raw_text, app_name, app_id, mode_name, language, audio_ms, deleted_at";

/// The SQL function of the history's search, see
/// [`HistoryManager::register_search`].
const SEARCH_FUNCTION: &str = "klythi_contient";

/// Which dictations a list or an export reads.
#[derive(Clone, Debug, Default)]
pub(crate) struct DictationFilter {
    /// The trash instead of the history.
    pub trashed: bool,
    /// Folded (`klythi_core::fold`) and trimmed; empty: everything.
    pub search: String,
}

impl DictationFilter {
    #[cfg(test)]
    pub(crate) fn all(trashed: bool) -> Self {
        Self {
            trashed,
            search: String::new(),
        }
    }
}

/// Seconds in a day, for the retention of the history and of the trash.
const DAY_SECS: i64 = 86_400;

/// Every column a [`HistoryEntry`] is read from.
const ENTRY_COLUMNS: &str = "id, file_name, timestamp, saved, title, transcription_text, \
    post_processed_text, post_process_prompt, post_process_requested, source_name, language, \
    language_source";

#[derive(Clone, Debug, Serialize, Deserialize, Type)]
pub struct HistoryEntry {
    pub id: i64,
    pub file_name: String,
    pub timestamp: i64,
    pub saved: bool,
    pub title: String,
    pub transcription_text: String,
    pub post_processed_text: Option<String>,
    pub post_process_prompt: Option<String>,
    pub post_process_requested: bool,
    /// The name of the file this entry was transcribed from; `None` for a
    /// dictation.
    pub source_name: Option<String>,
    /// The language it was transcribed in, when known.
    pub language: Option<String>,
    /// How that language was chosen; `None` before it was recorded.
    pub language_source: Option<LanguageSource>,
}

/// klythi: a dictation to save (`HistoryManager::save_dictation`).
pub struct NewDictation {
    /// The WAV already written to the recordings folder.
    pub file_name: String,
    /// The text as recognized, before the replacements.
    pub recognized: String,
    /// After the replacements, before the mode.
    pub replaced: String,
    /// What was pasted.
    pub text: String,
    pub language: Option<LanguageDecision>,
    /// The app in front at key press.
    pub app: Option<AppRef>,
    pub mode_name: Option<String>,
    pub audio_ms: i64,
}

pub struct HistoryManager {
    app_handle: AppHandle,
    recordings_dir: PathBuf,
    db_path: PathBuf,
}

/// A transcription's language as its two columns.
fn split_language(language: Option<LanguageDecision>) -> (Option<String>, Option<LanguageSource>) {
    match language {
        Some(decision) => (decision.language, Some(decision.source)),
        None => (None, None),
    }
}

/// Renames an unreadable `history.db` (with its `-wal` and `-shm` files)
/// and the recordings its entries name to `<name>.illisible-<stamp>`, so a
/// new database starts beside them and no recording is taken for an orphan.
/// Returns the database's new path.
fn set_aside_database(db_path: &Path, recordings_dir: &Path, stamp: &str) -> Result<PathBuf> {
    let aside = |path: &Path| {
        let mut name = path.as_os_str().to_owned();
        name.push(format!(".illisible-{stamp}"));
        PathBuf::from(name)
    };
    let db_aside = aside(db_path);
    fs::rename(db_path, &db_aside)?;
    for suffix in ["-wal", "-shm"] {
        let mut name = db_path.as_os_str().to_owned();
        name.push(suffix);
        let file = PathBuf::from(name);
        if file.exists() {
            let mut moved = db_aside.as_os_str().to_owned();
            moved.push(suffix);
            if let Err(e) = fs::rename(&file, PathBuf::from(moved)) {
                warn!("The history's {suffix} file was not set aside: {e}");
            }
        }
    }
    if recordings_dir.exists() {
        if let Err(e) = fs::rename(recordings_dir, aside(recordings_dir)) {
            warn!("The recordings were not set aside with the history: {e}");
        }
    }
    Ok(db_aside)
}

impl HistoryManager {
    pub fn new(app_handle: &AppHandle) -> Result<Self> {
        // Create recordings directory in app data dir
        let app_data_dir = crate::portable::app_data_dir(app_handle)?;
        let recordings_dir = app_data_dir.join("recordings");
        let db_path = app_data_dir.join("history.db");

        // Ensure recordings directory exists
        if !recordings_dir.exists() {
            fs::create_dir_all(&recordings_dir)?;
            debug!("Created recordings directory: {:?}", recordings_dir);
        }

        let mut manager = Self {
            app_handle: app_handle.clone(),
            recordings_dir,
            db_path,
        };

        // Initialize database and run migrations synchronously. A database
        // that can't be opened no longer stops the app at every launch: it
        // is set aside with its recordings, and a new one is made.
        let Err(e) = manager.init_database() else {
            manager.sweep_orphan_audio();
            return Ok(manager);
        };
        error!("The history database can't be opened: {e}");
        let stamp = Local::now().format("%Y-%m-%d_%H-%M-%S").to_string();
        // Held by another process: its database is fine, left alone.
        let busy = e.chain().any(|cause| {
            matches!(
                cause.downcast_ref::<rusqlite::Error>(),
                Some(rusqlite::Error::SqliteFailure(failure, _))
                    if matches!(
                        failure.code,
                        rusqlite::ErrorCode::DatabaseBusy | rusqlite::ErrorCode::DatabaseLocked
                    )
            )
        });
        let set_aside = if busy {
            Err(anyhow!("history.db is held by another process"))
        } else {
            set_aside_database(&manager.db_path, &manager.recordings_dir, &stamp)
        };
        let (code, detail) = match set_aside.and_then(|aside| {
            fs::create_dir_all(&manager.recordings_dir)?;
            manager.init_database()?;
            Ok(aside)
        }) {
            Ok(aside) => (
                NoticeCode::HistoryReset,
                aside
                    .file_name()
                    .map(|name| name.to_string_lossy().into_owned()),
            ),
            Err(e) => {
                // Nothing to set aside or to make: this session's history
                // lives in a temporary database, and no recording is swept.
                error!("A new history database can't be made either: {e}");
                manager.db_path =
                    std::env::temp_dir().join(format!("klythi-history-{}.db", std::process::id()));
                let _ = fs::remove_file(&manager.db_path);
                manager.init_database()?;
                (NoticeCode::HistoryUnavailable, None)
            }
        };
        crate::notices::raise(
            app_handle,
            Notice::new(code, NoticeSource::History).with_detail(detail),
        );
        Ok(manager)
    }

    /// A database that opens, but whose pages are damaged, fails here
    /// rather than at the first dictation.
    fn check_integrity(conn: &Connection) -> Result<()> {
        let verdict: String = conn.query_row("PRAGMA quick_check", [], |row| row.get(0))?;
        if verdict == "ok" {
            Ok(())
        } else {
            Err(anyhow!("history.db is damaged"))
        }
    }

    fn init_database(&self) -> Result<()> {
        info!("Initializing database at {:?}", self.db_path);

        let mut conn = Self::open(&self.db_path)?;
        Self::check_integrity(&conn)?;
        // Deleted before secure_delete: once, the free pages are dropped.
        let free: i64 = conn.pragma_query_value(None, "freelist_count", |row| row.get(0))?;
        if free > 0 {
            if let Err(e) = conn.execute_batch("VACUUM") {
                warn!("The history database was not compacted: {e}");
            }
        }

        // Handle migration from tauri-plugin-sql to rusqlite_migration
        // tauri-plugin-sql used _sqlx_migrations table, rusqlite_migration uses user_version pragma
        self.migrate_from_tauri_plugin_sql(&conn)?;

        // Validate migrations in debug builds
        #[cfg(debug_assertions)]
        Migrations::new(MIGRATIONS.to_vec())
            .validate()
            .expect("Invalid migrations");

        // Get current version before migration
        let version_before: i32 =
            conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
        debug!("Database version before migration: {}", version_before);

        Self::apply_migrations(&mut conn)?;

        // Get version after migration
        let version_after: i32 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;

        if version_after > version_before {
            info!(
                "Database migrated from version {} to {}",
                version_before, version_after
            );
        } else {
            debug!("Database already at latest version {}", version_after);
        }

        Ok(())
    }

    /// Bring the schema up to date. A newer klythi's database opens as is:
    /// migrations only add columns, and every query names its columns.
    fn apply_migrations(conn: &mut Connection) -> Result<()> {
        match Migrations::new(MIGRATIONS.to_vec()).to_latest(conn) {
            Err(rusqlite_migration::Error::MigrationDefinition(
                MigrationDefinitionError::DatabaseTooFarAhead,
            )) => {
                warn!("history.db is from a newer version of klythi; opening it without migrating")
            }
            other => other?,
        }

        // Not a migration: a higher user_version makes released builds refuse
        // the database, while an extra nullable column is invisible to them.
        for (column, kind) in ADDED_COLUMNS {
            if !Self::has_column(conn, column)? {
                conn.execute(
                    &format!("ALTER TABLE transcription_history ADD COLUMN {column} {kind}"),
                    [],
                )?;
                info!("Added the {column} column to transcription history");
            }
        }

        Ok(())
    }

    #[cfg(test)]
    pub(crate) fn migrate_for_tests(conn: &mut Connection) {
        Self::apply_migrations(conn).expect("migrate the history database");
    }

    fn has_column(conn: &Connection, name: &str) -> Result<bool> {
        Ok(conn.query_row(
            "SELECT COUNT(*) > 0 FROM pragma_table_info('transcription_history') WHERE name = ?1",
            [name],
            |row| row.get(0),
        )?)
    }

    /// Migrate from tauri-plugin-sql's migration tracking to rusqlite_migration's.
    /// tauri-plugin-sql used a _sqlx_migrations table, while rusqlite_migration uses
    /// SQLite's user_version pragma. This function checks if the old system was in use
    /// and sets the user_version accordingly so migrations don't re-run.
    fn migrate_from_tauri_plugin_sql(&self, conn: &Connection) -> Result<()> {
        // Check if the old _sqlx_migrations table exists
        let has_sqlx_migrations: bool = conn
            .query_row(
                "SELECT COUNT(*) > 0 FROM sqlite_master WHERE type='table' AND name='_sqlx_migrations'",
                [],
                |row| row.get(0),
            )
            .unwrap_or(false);

        if !has_sqlx_migrations {
            return Ok(());
        }

        // Check current user_version
        let current_version: i32 =
            conn.pragma_query_value(None, "user_version", |row| row.get(0))?;

        if current_version > 0 {
            // Already migrated to rusqlite_migration system
            return Ok(());
        }

        // Get the highest version from the old migrations table
        let old_version: i32 = conn
            .query_row(
                "SELECT COALESCE(MAX(version), 0) FROM _sqlx_migrations WHERE success = 1",
                [],
                |row| row.get(0),
            )
            .unwrap_or(0);

        if old_version > 0 {
            info!(
                "Migrating from tauri-plugin-sql (version {}) to rusqlite_migration",
                old_version
            );

            // Set user_version to match the old migration state
            conn.pragma_update(None, "user_version", old_version)?;

            // Optionally drop the old migrations table (keeping it doesn't hurt)
            // conn.execute("DROP TABLE IF EXISTS _sqlx_migrations", [])?;

            info!(
                "Migration tracking converted: user_version set to {}",
                old_version
            );
        }

        Ok(())
    }

    pub(crate) fn get_connection(&self) -> Result<Connection> {
        Self::open(&self.db_path)
    }

    /// Every connection zeroes what it deletes: a deleted dictation's text
    /// must not stay readable in the file.
    fn open(path: &Path) -> Result<Connection> {
        let conn = Connection::open(path)?;
        conn.pragma_update(None, "secure_delete", true)?;
        Ok(conn)
    }

    fn map_history_entry(row: &rusqlite::Row<'_>) -> rusqlite::Result<HistoryEntry> {
        Ok(HistoryEntry {
            id: row.get("id")?,
            file_name: row.get("file_name")?,
            timestamp: row.get("timestamp")?,
            saved: row.get("saved")?,
            title: row.get("title")?,
            transcription_text: row.get("transcription_text")?,
            post_processed_text: row.get("post_processed_text")?,
            post_process_prompt: row.get("post_process_prompt")?,
            post_process_requested: row.get("post_process_requested")?,
            source_name: row.get("source_name")?,
            language: row.get("language")?,
            language_source: row
                .get::<_, Option<String>>("language_source")?
                .as_deref()
                .and_then(LanguageSource::parse),
        })
    }

    pub fn recordings_dir(&self) -> &std::path::Path {
        &self.recordings_dir
    }

    /// Save a new history entry to the database.
    /// The WAV file should already have been written to the recordings directory.
    pub fn save_entry(
        &self,
        file_name: String,
        transcription_text: String,
        post_process_requested: bool,
        post_processed_text: Option<String>,
        post_process_prompt: Option<String>,
        language: Option<LanguageDecision>,
    ) -> Result<HistoryEntry> {
        let (language, language_source) = split_language(language);
        let entry = self.insert_entry(HistoryEntry {
            id: 0,
            file_name,
            timestamp: Utc::now().timestamp(),
            saved: false,
            title: String::new(),
            transcription_text,
            post_processed_text,
            post_process_prompt,
            post_process_requested,
            source_name: None,
            language,
            language_source,
        })?;

        self.cleanup_old_entries()?;

        Ok(entry)
    }

    /// Insert `entry`, filling in its id and title, and announce it.
    fn insert_entry(&self, mut entry: HistoryEntry) -> Result<HistoryEntry> {
        entry.title = self.format_timestamp_title(entry.timestamp);

        let conn = self.get_connection()?;
        conn.execute(
            "INSERT INTO transcription_history (
                file_name,
                timestamp,
                saved,
                title,
                transcription_text,
                post_processed_text,
                post_process_prompt,
                post_process_requested,
                source_name,
                language,
                language_source
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                &entry.file_name,
                entry.timestamp,
                entry.saved,
                &entry.title,
                &entry.transcription_text,
                &entry.post_processed_text,
                &entry.post_process_prompt,
                entry.post_process_requested,
                &entry.source_name,
                &entry.language,
                entry.language_source.map(LanguageSource::as_str),
            ],
        )?;
        entry.id = conn.last_insert_rowid();

        debug!("Saved history entry with id {}", entry.id);

        Ok(entry)
    }

    /// The history's limit (`history_limit`, the newest unsaved dictations
    /// are kept), then the audio's own retention, which never removes a text.
    pub fn cleanup_old_entries(&self) -> Result<()> {
        let limit = crate::settings::get_history_limit(&self.app_handle);
        self.cleanup_by_count(limit)?;
        self.expire_audio()
    }

    /// Removes the dictation audio older than the retention of « Garder
    /// l'audio des dictées ». The entries and their texts stay.
    pub fn expire_audio(&self) -> Result<()> {
        let period = crate::settings::get_recording_retention_period(&self.app_handle);
        let Some(lifetime) = period.audio_lifetime_secs() else {
            return Ok(());
        };
        let conn = self.get_connection()?;
        let expired = Self::expire_audio_before(&conn, Utc::now().timestamp() - lifetime)?;
        if !expired.is_empty() {
            debug!("Removed the audio of {} old dictation(s)", expired.len());
            self.remove_audio(&expired);
            self.announce(DictationHistoryChanged::Reset);
        }
        Ok(())
    }

    /// Forgets the audio of the dictations recorded before `cutoff` (Unix
    /// seconds) and returns their file names. Files are left out: their
    /// source is never removed but by hand.
    pub(crate) fn expire_audio_before(
        conn: &Connection,
        cutoff: i64,
    ) -> rusqlite::Result<Vec<String>> {
        let condition = "source_name IS NULL AND file_name != '' AND timestamp < ?1";
        let files = conn
            .prepare(&format!(
                "SELECT file_name FROM transcription_history WHERE {condition}"
            ))?
            .query_map([cutoff], |row| row.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        conn.execute(
            &format!("UPDATE transcription_history SET file_name = '' WHERE {condition}"),
            [cutoff],
        )?;
        Ok(files)
    }

    fn delete_entries_and_files(&self, entries: &[(i64, String)]) -> Result<usize> {
        if entries.is_empty() {
            return Ok(0);
        }

        let conn = self.get_connection()?;
        let mut deleted_count = 0;

        for (id, file_name) in entries {
            // Delete database entry
            conn.execute(
                "DELETE FROM transcription_history WHERE id = ?1",
                params![id],
            )?;

            // Delete WAV file (none once its audio expired)
            let file_path = self.recordings_dir.join(file_name);
            if !file_name.is_empty() && file_path.is_file() {
                if let Err(e) = fs::remove_file(&file_path) {
                    error!("Failed to delete WAV file {}: {}", file_name, e);
                } else {
                    debug!("Deleted old WAV file: {}", file_name);
                    deleted_count += 1;
                }
            }
        }

        Ok(deleted_count)
    }

    fn cleanup_by_count(&self, limit: usize) -> Result<()> {
        let conn = self.get_connection()?;

        // Unsaved dictations, newest first. Transcribed files are only ever
        // deleted explicitly, and don't count toward the limit.
        let mut stmt = conn.prepare(
            "SELECT id, file_name FROM transcription_history WHERE saved = 0 AND source_name IS NULL ORDER BY timestamp DESC"
        )?;

        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, i64>("id")?, row.get::<_, String>("file_name")?))
        })?;

        let mut entries: Vec<(i64, String)> = Vec::new();
        for row in rows {
            entries.push(row?);
        }

        if entries.len() > limit {
            let entries_to_delete = &entries[limit..];
            let deleted_count = self.delete_entries_and_files(entries_to_delete)?;

            if deleted_count > 0 {
                debug!("Cleaned up {} old history entries by count", deleted_count);
            }
        }

        Ok(())
    }

    #[cfg(test)]
    fn get_latest_entry_with_conn(conn: &Connection) -> Result<Option<HistoryEntry>> {
        let mut stmt = conn.prepare(&format!(
            "SELECT {ENTRY_COLUMNS}
             FROM transcription_history
             ORDER BY timestamp DESC
             LIMIT 1"
        ))?;

        let entry = stmt.query_row([], Self::map_history_entry).optional()?;
        Ok(entry)
    }

    /// Get the latest dictation with non-empty transcription text. Files are
    /// left out: a long file's transcript is never the "last transcript".
    pub fn get_latest_completed_entry(&self) -> Result<Option<HistoryEntry>> {
        let conn = self.get_connection()?;
        Self::get_latest_completed_entry_with_conn(&conn)
    }

    fn get_latest_completed_entry_with_conn(conn: &Connection) -> Result<Option<HistoryEntry>> {
        let mut stmt = conn.prepare(&format!(
            "SELECT {ENTRY_COLUMNS}
             FROM transcription_history
             WHERE transcription_text != '' AND source_name IS NULL AND deleted_at IS NULL
             ORDER BY timestamp DESC
             LIMIT 1"
        ))?;

        let entry = stmt.query_row([], Self::map_history_entry).optional()?;
        Ok(entry)
    }

    /// klythi: saves a dictation that was pasted, as the Mac's history keeps
    /// it (`VueHistorique.swift`, `Historique.ajouter`): the pasted text, the
    /// text as recognized when it differs, the app in front at key press and
    /// the mode. Then the retention of Handy (count or age) and the Mac's
    /// (`history_days`, `trash_days`).
    pub fn save_dictation(&self, dictation: NewDictation) -> Result<Dictation> {
        let (language, language_source) = split_language(dictation.language);
        let timestamp = Utc::now().timestamp();
        let pasted = dictation.text.trim().to_string();
        let post_processed = (pasted != dictation.replaced.trim()).then(|| pasted.clone());
        let raw = dictation.recognized.trim();
        let raw_text = (!raw.is_empty() && raw != pasted).then(|| raw.to_string());
        let (app_name, app_id) = match dictation.app {
            Some(app) => (Some(app.name), Some(app.id)),
            None => (None, None),
        };
        let conn = self.get_connection()?;
        conn.execute(
            "INSERT INTO transcription_history (
                file_name, timestamp, saved, title, transcription_text,
                post_processed_text, post_process_requested, language, language_source,
                raw_text, app_name, app_id, mode_name, audio_ms
            ) VALUES (?1, ?2, 0, ?3, ?4, ?5, 0, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                dictation.file_name,
                timestamp,
                self.format_timestamp_title(timestamp),
                dictation.replaced.trim(),
                post_processed,
                language,
                language_source.map(LanguageSource::as_str),
                raw_text,
                app_name,
                app_id,
                dictation.mode_name,
                dictation.audio_ms,
            ],
        )?;
        let id = conn.last_insert_rowid();
        let saved = Self::dictation_by_id(&conn, id)?
            .ok_or_else(|| anyhow!("Dictation {id} vanished right after it was saved"))?;
        debug!("Saved dictation {id}");

        let saved = self.with_audio(saved);
        self.announce(DictationHistoryChanged::Added {
            entry: saved.clone(),
        });

        self.cleanup_old_entries()?;
        self.apply_retention()?;
        Ok(saved)
    }

    /// Moves the entries older than `history_days` to the trash and purges
    /// what has been in it longer than `trash_days` (`Historique.purger`).
    /// Emits `Reset` when anything changed.
    pub fn apply_retention(&self) -> Result<()> {
        let settings = crate::settings::get_settings(&self.app_handle);
        let days = &settings.klythi.dictation;
        let conn = self.get_connection()?;
        let (trashed, purged) = Self::retention(
            &conn,
            Utc::now().timestamp(),
            days.history_days,
            days.trash_days,
        )?;
        self.remove_audio(&purged);
        if trashed + purged.len() > 0 {
            info!(
                "History retention: {trashed} dictation(s) to the trash, {} purged",
                purged.len()
            );
            self.announce(DictationHistoryChanged::Reset);
        }
        Ok(())
    }

    /// `apply_retention` on a connection at `now` (Unix seconds). Returns the
    /// number of entries moved to the trash and the audio files of the
    /// entries purged. `history_days` 0: nothing goes to the trash by age.
    pub(crate) fn retention(
        conn: &Connection,
        now: i64,
        history_days: u32,
        trash_days: u32,
    ) -> rusqlite::Result<(usize, Vec<String>)> {
        let trashed = if history_days > 0 {
            let limit = now - i64::from(history_days.min(3650)) * DAY_SECS;
            conn.execute(
                "UPDATE transcription_history SET deleted_at = ?1
                 WHERE source_name IS NULL AND deleted_at IS NULL AND timestamp < ?2",
                params![now, limit],
            )?
        } else {
            0
        };
        let limit = now - i64::from(trash_days.clamp(1, 365)) * DAY_SECS;
        let purged = Self::delete_where(
            conn,
            "deleted_at IS NOT NULL AND deleted_at < ?1",
            &[&limit],
        )?;
        Ok((trashed, purged))
    }

    /// Deletes the dictations matching `condition` and returns their audio
    /// file names.
    fn delete_where(
        conn: &Connection,
        condition: &str,
        values: &[&dyn rusqlite::ToSql],
    ) -> rusqlite::Result<Vec<String>> {
        let condition = format!("source_name IS NULL AND {condition}");
        let files = conn
            .prepare(&format!(
                "SELECT file_name FROM transcription_history WHERE {condition}"
            ))?
            .query_map(values, |row| row.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        conn.execute(
            &format!("DELETE FROM transcription_history WHERE {condition}"),
            values,
        )?;
        Ok(files)
    }

    /// Every dictation of the history (`trashed`: of the trash), the latest
    /// first (in the trash, the latest deleted first). Files are left out.
    #[cfg(test)]
    pub(crate) fn dictations(conn: &Connection, trashed: bool) -> rusqlite::Result<Vec<Dictation>> {
        Ok(Self::dictation_page(conn, &DictationFilter::all(trashed), None, None)?.0)
    }

    /// The dictations `filter` matches, in the order of [`Self::dictations`],
    /// after the entry `after`, at most `limit` (`None`: all); with the
    /// number matching in all and whether more follow. Read in SQL, so a
    /// page costs its own rows and not the whole history.
    ///
    /// `after` is a dictation's id: its date (of deletion in the trash) and
    /// its id place the page, so the entry may have left the list since. An
    /// id that no longer has that date (purged, or restored while reading
    /// the trash) starts again from the top; the interface skips the
    /// entries it already holds.
    pub(crate) fn dictation_page(
        conn: &Connection,
        filter: &DictationFilter,
        after: Option<i64>,
        limit: Option<u32>,
    ) -> rusqlite::Result<(Vec<Dictation>, u32, bool)> {
        let (key, order) = if filter.trashed {
            ("deleted_at", "deleted_at DESC, id DESC")
        } else {
            ("timestamp", "timestamp DESC, id DESC")
        };
        let mut condition = format!(
            "source_name IS NULL AND deleted_at IS {}NULL",
            if filter.trashed { "NOT " } else { "" }
        );
        let mut values: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
        if !filter.search.is_empty() {
            Self::register_search(conn)?;
            values.push(Box::new(filter.search.clone()));
            condition.push_str(&format!(
                " AND {SEARCH_FUNCTION}(?{}, COALESCE(post_processed_text, transcription_text), app_name)",
                values.len()
            ));
        }
        let total: u32 = conn.query_row(
            &format!("SELECT COUNT(*) FROM transcription_history WHERE {condition}"),
            rusqlite::params_from_iter(values.iter()),
            |row| row.get(0),
        )?;

        let place = match after {
            Some(id) => conn
                .query_row(
                    &format!("SELECT {key} FROM transcription_history WHERE id = ?1"),
                    [id],
                    |row| row.get::<_, Option<i64>>(0),
                )
                .optional()?
                .flatten()
                .map(|date| (date, id)),
            None => None,
        };
        if let Some((date, id)) = place {
            values.push(Box::new(date));
            values.push(Box::new(id));
            condition.push_str(&format!(
                " AND ({key}, id) < (?{}, ?{})",
                values.len() - 1,
                values.len()
            ));
        }
        // One more than asked tells whether a next page exists.
        let asked = limit.map(|l| i64::from(l) + 1).unwrap_or(-1);
        values.push(Box::new(asked));
        let mut entries = conn
            .prepare(&format!(
                "SELECT {DICTATION_COLUMNS} FROM transcription_history
                 WHERE {condition} ORDER BY {order} LIMIT ?{}",
                values.len()
            ))?
            .query_map(
                rusqlite::params_from_iter(values.iter()),
                Self::map_dictation,
            )?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        let more = limit.is_some_and(|l| entries.len() > l as usize);
        if more {
            entries.pop();
        }
        Ok((entries, total, more))
    }

    /// Gives `conn` the search of [`Self::dictation_page`]: whether a text or
    /// an app's name holds the words, without case or accents
    /// (`klythi_core::fold`, as the Mac's `localizedStandardContains`).
    fn register_search(conn: &Connection) -> rusqlite::Result<()> {
        use rusqlite::functions::FunctionFlags;
        conn.create_scalar_function(
            SEARCH_FUNCTION,
            3,
            FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_DETERMINISTIC,
            |ctx| {
                let search: String = ctx.get(0)?;
                let found = |i: usize| -> rusqlite::Result<bool> {
                    Ok(ctx
                        .get::<Option<String>>(i)?
                        .is_some_and(|field| klythi_core::fold(&field).contains(&search)))
                };
                Ok(found(1)? || found(2)?)
            },
        )
    }

    pub(crate) fn dictation_by_id(
        conn: &Connection,
        id: i64,
    ) -> rusqlite::Result<Option<Dictation>> {
        conn.query_row(
            &format!(
                "SELECT {DICTATION_COLUMNS} FROM transcription_history
                 WHERE id = ?1 AND source_name IS NULL"
            ),
            [id],
            Self::map_dictation,
        )
        .optional()
    }

    /// Sets `deleted_at` on the live dictations of `ids` (`Some`: to the
    /// trash), or clears it on the trashed ones (`None`: restored); returns
    /// those changed.
    pub(crate) fn set_trashed(
        conn: &Connection,
        ids: &[i64],
        deleted_at: Option<i64>,
    ) -> rusqlite::Result<Vec<i64>> {
        let mut changed = Vec::new();
        for &id in ids {
            let n = conn.execute(
                "UPDATE transcription_history SET deleted_at = ?1
                 WHERE id = ?2 AND source_name IS NULL AND (deleted_at IS NULL) = (?1 IS NOT NULL)",
                params![deleted_at, id],
            )?;
            if n > 0 {
                changed.push(id);
            }
        }
        Ok(changed)
    }

    /// The whole history to the trash at `now`; returns how many moved.
    pub(crate) fn trash_all(conn: &Connection, now: i64) -> rusqlite::Result<usize> {
        conn.execute(
            "UPDATE transcription_history SET deleted_at = ?1
             WHERE source_name IS NULL AND deleted_at IS NULL",
            [now],
        )
    }

    /// Deletes one trashed dictation; returns its audio file name.
    pub(crate) fn purge(conn: &Connection, id: i64) -> rusqlite::Result<Vec<String>> {
        Self::delete_where(conn, "deleted_at IS NOT NULL AND id = ?1", &[&id])
    }

    /// Deletes everything in the trash; returns the audio file names.
    pub(crate) fn empty_trash(conn: &Connection) -> rusqlite::Result<Vec<String>> {
        Self::delete_where(conn, "deleted_at IS NOT NULL", &[])
    }

    /// Replaces the pasted text; the text before goes to `raw_text` when it
    /// has none (`Historique.remplacerTexte`).
    pub(crate) fn set_text(conn: &Connection, id: i64, text: &str) -> rusqlite::Result<usize> {
        conn.execute(
            "UPDATE transcription_history
             SET raw_text = COALESCE(raw_text, COALESCE(post_processed_text, transcription_text)),
                 post_processed_text = ?1
             WHERE id = ?2 AND source_name IS NULL",
            params![text, id],
        )
    }

    fn map_dictation(row: &rusqlite::Row<'_>) -> rusqlite::Result<Dictation> {
        let recognized: String = row.get("transcription_text")?;
        let text = row
            .get::<_, Option<String>>("post_processed_text")?
            .unwrap_or_else(|| recognized.clone());
        let raw_text = row
            .get::<_, Option<String>>("raw_text")?
            .or((recognized != text).then_some(recognized))
            .filter(|raw| raw != &text);
        let file: String = row.get("file_name")?;
        Ok(Dictation {
            id: row.get("id")?,
            text,
            raw_text,
            timestamp: row.get("timestamp")?,
            app_name: row.get("app_name")?,
            app_id: row.get("app_id")?,
            mode_name: row.get("mode_name")?,
            language: row.get("language")?,
            audio_ms: row.get("audio_ms")?,
            audio_file: (!file.is_empty()).then_some(file),
            deleted_at: row.get("deleted_at")?,
        })
    }

    /// `audio_file` only while the file is still there.
    pub(crate) fn with_audio(&self, mut dictation: Dictation) -> Dictation {
        dictation.audio_file = dictation
            .audio_file
            .filter(|name| self.recordings_dir.join(name).is_file());
        dictation
    }

    /// Removes the dictation recordings no entry of the history names: a
    /// crash or a kill between the recording and its entry leaves one.
    fn sweep_orphan_audio(&self) {
        let named = || -> Result<std::collections::HashSet<String>> {
            let conn = self.get_connection()?;
            let mut statement = conn.prepare("SELECT file_name FROM transcription_history")?;
            let names = statement
                .query_map([], |row| row.get::<_, String>(0))?
                .collect::<rusqlite::Result<_>>()?;
            Ok(names)
        };
        let named = match named() {
            Ok(named) => named,
            Err(e) => {
                error!("Orphan recordings not swept, the history can't be read: {e}");
                return;
            }
        };
        let Ok(entries) = fs::read_dir(&self.recordings_dir) else {
            return;
        };
        let on_disk: Vec<String> = entries
            .flatten()
            .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
            .filter_map(|entry| entry.file_name().into_string().ok())
            .collect();
        let orphans = orphan_recordings(&on_disk, &named);
        if !orphans.is_empty() {
            info!(
                "Removing {} dictation recordings without an entry",
                orphans.len()
            );
            self.remove_audio(&orphans);
        }
    }

    /// Removes audio files of purged dictations. A file that cannot be
    /// removed is logged and left: the entry is gone either way.
    pub(crate) fn remove_audio(&self, files: &[String]) {
        for name in files.iter().filter(|n| !n.is_empty()) {
            let path = self.recordings_dir.join(name);
            match fs::remove_file(&path) {
                Ok(()) => debug!("Deleted audio file {name}"),
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                Err(e) => error!("Failed to delete audio file {name}: {e}"),
            }
        }
    }

    pub(crate) fn announce(&self, change: DictationHistoryChanged) {
        if let Err(e) = change.emit(&self.app_handle) {
            error!("Failed to emit the dictation history change: {e}");
        }
    }

    fn format_timestamp_title(&self, timestamp: i64) -> String {
        if let Some(utc_datetime) = DateTime::from_timestamp(timestamp, 0) {
            // Convert UTC to local timezone
            let local_datetime = utc_datetime.with_timezone(&Local);
            local_datetime.format("%B %e, %Y - %l:%M%p").to_string()
        } else {
            format!("Recording {}", timestamp)
        }
    }
}

/// The name of a new dictation's audio, `klythi-<milliseconds>.wav`: never
/// the same twice in a run, even for two dictations stopped in the same
/// millisecond. Older dictations kept `klythi-<seconds>.wav`; the history
/// names each entry's file, so both read the same.
pub fn new_recording_name() -> String {
    static LAST: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);
    unique_stamp(&LAST, chrono::Utc::now().timestamp_millis())
}

/// `now`, or one more than the last stamp handed out when `now` isn't past it.
fn unique_stamp(last: &std::sync::atomic::AtomicI64, now: i64) -> String {
    use std::sync::atomic::Ordering;
    let mut previous = last.load(Ordering::Relaxed);
    loop {
        let stamp = now.max(previous + 1);
        match last.compare_exchange_weak(previous, stamp, Ordering::Relaxed, Ordering::Relaxed) {
            Ok(_) => return format!("klythi-{stamp}.wav"),
            Err(seen) => previous = seen,
        }
    }
}

/// The files of the recordings folder that are a dictation's audio
/// (`klythi-<digits>.wav`: seconds in older versions, milliseconds
/// since `new_recording_name`) and that no entry
/// of the history names. Anything else in the folder is left alone.
fn orphan_recordings(on_disk: &[String], named: &std::collections::HashSet<String>) -> Vec<String> {
    on_disk
        .iter()
        .filter(|name| {
            name.strip_prefix("klythi-")
                .and_then(|rest| rest.strip_suffix(".wav"))
                .is_some_and(|stamp| !stamp.is_empty() && stamp.bytes().all(|b| b.is_ascii_digit()))
        })
        .filter(|name| !named.contains(*name))
        .cloned()
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn two_dictations_in_the_same_millisecond_get_two_files() {
        let last = std::sync::atomic::AtomicI64::new(0);
        let first = unique_stamp(&last, 1_765_000_000_123);
        let second = unique_stamp(&last, 1_765_000_000_123);
        assert_eq!(first, "klythi-1765000000123.wav");
        assert_eq!(second, "klythi-1765000000124.wav");
        // A clock set back never hands out a name already used.
        assert_eq!(unique_stamp(&last, 1_000), "klythi-1765000000125.wav");
        let named = std::collections::HashSet::new();
        assert_eq!(
            orphan_recordings(std::slice::from_ref(&first), &named),
            vec![first],
            "the new names are still recognized as dictation audio"
        );
    }

    #[test]
    fn only_unnamed_dictation_recordings_are_orphans() {
        let on_disk: Vec<String> = [
            "klythi-1765000000.wav",
            "klythi-1765000001.wav",
            "klythi-notes.wav",
            "import.wav",
        ]
        .map(String::from)
        .to_vec();
        let named = std::collections::HashSet::from(["klythi-1765000000.wav".to_string()]);
        assert_eq!(
            orphan_recordings(&on_disk, &named),
            vec!["klythi-1765000001.wav".to_string()]
        );
    }

    use rusqlite::{params, Connection};

    fn setup_conn() -> Connection {
        let conn = Connection::open_in_memory().expect("open in-memory db");
        conn.execute_batch(
            "CREATE TABLE transcription_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                file_name TEXT NOT NULL,
                timestamp INTEGER NOT NULL,
                saved BOOLEAN NOT NULL DEFAULT 0,
                title TEXT NOT NULL,
                transcription_text TEXT NOT NULL,
                post_processed_text TEXT,
                post_process_prompt TEXT,
                post_process_requested BOOLEAN NOT NULL DEFAULT 0,
                source_name TEXT,
                language TEXT,
                language_source TEXT,
                app_name TEXT,
                app_id TEXT,
                mode_name TEXT,
                raw_text TEXT,
                audio_ms INTEGER,
                deleted_at INTEGER
            );",
        )
        .expect("create transcription_history table");
        conn
    }

    fn insert_entry(conn: &Connection, timestamp: i64, text: &str, post_processed: Option<&str>) {
        conn.execute(
            "INSERT INTO transcription_history (
                file_name,
                timestamp,
                saved,
                title,
                transcription_text,
                post_processed_text,
                post_process_prompt,
                post_process_requested
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                format!("klythi-{}.wav", timestamp),
                timestamp,
                false,
                format!("Recording {}", timestamp),
                text,
                post_processed,
                Option::<String>::None,
                false,
            ],
        )
        .expect("insert history entry");
    }

    fn user_version(conn: &Connection) -> i32 {
        conn.pragma_query_value(None, "user_version", |row| row.get(0))
            .expect("read user_version")
    }

    #[test]
    fn a_damaged_database_is_set_aside_with_its_recordings() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("history.db");
        let recordings = dir.path().join("recordings");
        std::fs::write(&db, b"not a database, cut short").unwrap();
        std::fs::create_dir(&recordings).unwrap();
        std::fs::write(recordings.join("klythi-1.wav"), b"x").unwrap();
        assert!(Connection::open(&db)
            .map_err(anyhow::Error::from)
            .and_then(|conn| HistoryManager::check_integrity(&conn))
            .is_err());

        let aside = set_aside_database(&db, &recordings, "t").unwrap();
        assert_eq!(aside, dir.path().join("history.db.illisible-t"));
        assert!(!db.exists());
        assert!(dir
            .path()
            .join("recordings.illisible-t")
            .join("klythi-1.wav")
            .is_file());

        // A new one opens in its place.
        let mut conn = Connection::open(&db).unwrap();
        HistoryManager::check_integrity(&conn).unwrap();
        HistoryManager::migrate_for_tests(&mut conn);
    }

    #[test]
    fn migrating_adds_columns_without_raising_the_version() {
        let mut conn = Connection::open_in_memory().expect("open in-memory db");
        HistoryManager::apply_migrations(&mut conn).expect("migrate");
        for (column, _) in ADDED_COLUMNS {
            assert!(HistoryManager::has_column(&conn, column).expect("read table info"));
        }
        assert_eq!(user_version(&conn), MIGRATIONS.len() as i32);

        // Opening it again changes nothing.
        HistoryManager::apply_migrations(&mut conn).expect("migrate again");
        assert_eq!(user_version(&conn), MIGRATIONS.len() as i32);
    }

    #[test]
    fn a_database_from_a_newer_klythi_still_opens() {
        let mut conn = Connection::open_in_memory().expect("open in-memory db");
        HistoryManager::apply_migrations(&mut conn).expect("migrate");
        conn.execute(
            "ALTER TABLE transcription_history ADD COLUMN from_the_future TEXT",
            [],
        )
        .expect("add newer column");
        conn.pragma_update(None, "user_version", MIGRATIONS.len() as i32 + 3)
            .expect("set newer version");

        HistoryManager::apply_migrations(&mut conn).expect("open newer database");
        insert_entry(&conn, 100, "still works", None);
        let entry = HistoryManager::get_latest_entry_with_conn(&conn)
            .expect("fetch latest entry")
            .expect("entry exists");
        assert_eq!(entry.transcription_text, "still works");
    }

    #[test]
    fn reads_the_language_and_ignores_an_unknown_source() {
        let conn = setup_conn();
        let latest = |source: &str| {
            conn.execute(
                "INSERT INTO transcription_history (file_name, timestamp, title, transcription_text, language, language_source)
                 VALUES ('a.wav', (SELECT COUNT(*) FROM transcription_history), 'a', 'hallo', 'de', ?1)",
                [source],
            )
            .expect("insert entry");
            HistoryManager::get_latest_entry_with_conn(&conn)
                .unwrap()
                .unwrap()
        };
        let entry = latest("detected");
        assert_eq!(entry.language.as_deref(), Some("de"));
        assert_eq!(entry.language_source, Some(LanguageSource::Detected));
        assert_eq!(latest("from_the_future").language_source, None);
    }

    #[test]
    fn get_latest_entry_returns_none_when_empty() {
        let conn = setup_conn();
        let entry = HistoryManager::get_latest_entry_with_conn(&conn).expect("fetch latest entry");
        assert!(entry.is_none());
    }

    #[test]
    fn get_latest_entry_returns_newest_entry() {
        let conn = setup_conn();
        insert_entry(&conn, 100, "first", None);
        insert_entry(&conn, 200, "second", Some("processed"));

        let entry = HistoryManager::get_latest_entry_with_conn(&conn)
            .expect("fetch latest entry")
            .expect("entry exists");

        assert_eq!(entry.timestamp, 200);
        assert_eq!(entry.transcription_text, "second");
        assert_eq!(entry.post_processed_text.as_deref(), Some("processed"));
    }

    #[test]
    fn get_latest_completed_entry_skips_empty_entries() {
        let conn = setup_conn();
        insert_entry(&conn, 100, "completed", None);
        insert_entry(&conn, 200, "", None);

        let entry = HistoryManager::get_latest_completed_entry_with_conn(&conn)
            .expect("fetch latest completed entry")
            .expect("completed entry exists");

        assert_eq!(entry.timestamp, 100);
        assert_eq!(entry.transcription_text, "completed");
    }

    #[test]
    fn get_latest_completed_entry_skips_files() {
        let conn = setup_conn();
        insert_entry(&conn, 100, "dictated", None);
        conn.execute(
            "INSERT INTO transcription_history (file_name, timestamp, saved, title, transcription_text, source_name)
             VALUES ('klythi-file-1.wav', 200, 1, 'file', 'from a file', 'talk.mp3')",
            [],
        )
        .expect("insert file entry");

        let entry = HistoryManager::get_latest_completed_entry_with_conn(&conn)
            .expect("fetch latest completed entry")
            .expect("completed entry exists");

        assert_eq!(entry.transcription_text, "dictated");
    }
}
