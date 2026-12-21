//! The audio of a meeting that was discarded: kept a while, in case of a
//! second thought, then erased. A recording is a leftover when it waits for
//! no transcription (no recovery note) and no project of the library or of
//! its trash points at it. The day it was first seen so is written in its
//! folder, and the time to keep it counts from there, never from the day of
//! the meeting.

use std::collections::HashSet;
use std::fs;
use std::io;
use std::path::Path;

use chrono::{DateTime, Duration, NaiveDateTime, Utc};

use crate::library::{write_atomic, Library};
use crate::recovery;

/// How long the audio of a discarded meeting is kept.
pub const KEPT_DAYS: i64 = 30;

/// Name of the file that says since when a recording is a leftover.
pub const MARK_NAME: &str = "ecartee-le.txt";

/// Name of a recording's folder, as `strftime` writes it.
pub const FOLDER_FORMAT: &str = "%Y-%m-%d_%H-%M-%S";

/// What a sweep did. Counts and causes only: they go to the log.
#[derive(Debug, Default)]
pub struct Swept {
    pub erased: usize,
    /// Leftovers still kept.
    pub waiting: usize,
    pub errors: Vec<io::Error>,
}

/// Starts the time a discarded recording is kept, unless it already runs.
pub fn mark(recording_dir: &Path, now: DateTime<Utc>) -> io::Result<()> {
    if since(recording_dir, now)?.is_some() {
        return Ok(());
    }
    write_atomic(&recording_dir.join(MARK_NAME), now.to_rfc3339().as_bytes())
}

/// Since when the recording is a leftover. `None` without a mark, or with one
/// that says nothing usable: a damaged date, or one in the future.
fn since(recording_dir: &Path, now: DateTime<Utc>) -> io::Result<Option<DateTime<Utc>>> {
    match fs::read(recording_dir.join(MARK_NAME)) {
        Ok(bytes) => Ok(std::str::from_utf8(&bytes)
            .ok()
            .and_then(|text| DateTime::parse_from_rfc3339(text.trim()).ok())
            .map(|date| date.with_timezone(&Utc))
            .filter(|date| *date <= now)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

/// The parts of every path a project of the library or of the trash points
/// at: a recording whose folder name is among them is kept, even if the data
/// folder moved since. `None` when a file could not be read, or there is no
/// library folder: nothing then proves that a recording is a leftover.
pub fn names_in_use(library: &Library) -> Option<HashSet<String>> {
    if !library.unreadable().is_empty() || !library.dir().is_dir() {
        return None;
    }
    let (trashed, unreadable) = library.trash().ok()?;
    if !unreadable.is_empty() {
        return None;
    }
    let sources = library
        .projects()
        .iter()
        .chain(trashed.iter().map(|trashed| &trashed.project))
        .filter_map(|project| project.source.as_deref());
    Some(
        sources
            .flat_map(|source| source.split(['/', '\\']))
            .map(str::to_string)
            .collect(),
    )
}

/// Erases the leftovers of `root` (the folder of the recordings) marked for
/// `KEPT_DAYS` or more, and marks the new ones. Only folders named as Klythi
/// names a recording are looked at; one in use again loses its mark.
pub fn sweep(root: &Path, in_use: &HashSet<String>, now: DateTime<Utc>) -> Swept {
    let mut swept = Swept::default();
    let entries = match fs::read_dir(root) {
        Ok(entries) => entries,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return swept,
        Err(e) => {
            swept.errors.push(e);
            return swept;
        }
    };
    for entry in entries {
        match entry.and_then(|entry| sweep_one(&entry, in_use, now)) {
            Ok(Fate::Kept) => {}
            Ok(Fate::Waiting) => swept.waiting += 1,
            Ok(Fate::Erased) => swept.erased += 1,
            Err(e) => swept.errors.push(e),
        }
    }
    swept
}

enum Fate {
    Kept,
    Waiting,
    Erased,
}

fn sweep_one(
    entry: &fs::DirEntry,
    in_use: &HashSet<String>,
    now: DateTime<Utc>,
) -> io::Result<Fate> {
    let name = entry.file_name();
    let Some(name) = name
        .to_str()
        .filter(|name| NaiveDateTime::parse_from_str(name, FOLDER_FORMAT).is_ok())
    else {
        return Ok(Fate::Kept);
    };
    // A link is not followed: what it leads to is not a recording's folder.
    if !entry.file_type()?.is_dir() {
        return Ok(Fate::Kept);
    }
    let dir = entry.path();
    if in_use.contains(name) || dir.join(recovery::FILE_NAME).try_exists()? {
        return match fs::remove_file(dir.join(MARK_NAME)) {
            Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
            _ => Ok(Fate::Kept),
        };
    }
    match since(&dir, now)? {
        Some(since) if now - since >= Duration::days(KEPT_DAYS) => {
            fs::remove_dir_all(&dir)?;
            Ok(Fate::Erased)
        }
        Some(_) => Ok(Fate::Waiting),
        None => {
            mark(&dir, now)?;
            Ok(Fate::Waiting)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::Project;
    use chrono::TimeZone;
    use std::path::PathBuf;

    fn day(n: i64) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 1, 9, 0, 0).unwrap() + Duration::days(n)
    }

    fn recording(root: &Path, name: &str) -> PathBuf {
        let track = root.join(name).join("moi");
        fs::create_dir_all(&track).unwrap();
        fs::write(track.join("x.wav"), b"x").unwrap();
        root.join(name)
    }

    fn nothing() -> HashSet<String> {
        HashSet::new()
    }

    #[test]
    fn a_discarded_recording_is_erased_after_its_time_only() {
        let root = tempfile::tempdir().unwrap();
        // An old meeting: its time counts from the day it was discarded.
        let dir = recording(root.path(), "2025-01-05_10-00-00");
        mark(&dir, day(0)).unwrap();
        mark(&dir, day(10)).unwrap();

        let swept = sweep(root.path(), &nothing(), day(KEPT_DAYS - 1));
        assert_eq!((swept.erased, swept.waiting), (0, 1));
        assert!(dir.is_dir());
        let swept = sweep(root.path(), &nothing(), day(KEPT_DAYS));
        assert_eq!((swept.erased, swept.waiting), (1, 0));
        assert!(!dir.exists());
    }

    #[test]
    fn a_leftover_of_before_starts_its_time_when_first_seen() {
        let root = tempfile::tempdir().unwrap();
        let dir = recording(root.path(), "2025-01-05_10-00-00");
        assert_eq!(sweep(root.path(), &nothing(), day(0)).waiting, 1);
        assert_eq!(sweep(root.path(), &nothing(), day(29)).erased, 0);
        assert_eq!(sweep(root.path(), &nothing(), day(30)).erased, 1);
        assert!(!dir.exists());
    }

    #[test]
    fn a_recording_in_use_or_to_transcribe_is_never_erased() {
        let root = tempfile::tempdir().unwrap();
        let used = recording(root.path(), "2026-11-05_10-00-00");
        let noted = recording(root.path(), "2026-11-06_10-00-00");
        fs::write(noted.join(recovery::FILE_NAME), b"{}").unwrap();
        // Marked once, in use again since (restored, picked up).
        mark(&used, day(0)).unwrap();
        mark(&noted, day(0)).unwrap();
        // Not named by Klythi, or not a folder.
        let other = recording(root.path(), "Mes copies");
        mark(&other, day(0)).unwrap();
        fs::write(root.path().join("2026-11-07_10-00-00"), b"x").unwrap();

        let in_use = HashSet::from(["2026-11-05_10-00-00".to_string()]);
        let swept = sweep(root.path(), &in_use, day(400));
        assert_eq!((swept.erased, swept.waiting), (0, 0));
        assert!(swept.errors.is_empty());
        assert!(used.is_dir() && noted.is_dir() && other.is_dir());
        assert!(!used.join(MARK_NAME).exists() && !noted.join(MARK_NAME).exists());
    }

    #[test]
    fn a_mark_that_says_nothing_usable_starts_again() {
        let root = tempfile::tempdir().unwrap();
        let dir = recording(root.path(), "2026-11-05_10-00-00");
        for text in ["n'importe quoi", "2099-01-01T00:00:00Z"] {
            fs::write(dir.join(MARK_NAME), text).unwrap();
            assert_eq!(sweep(root.path(), &nothing(), day(0)).waiting, 1);
            assert_eq!(since(&dir, day(1)).unwrap(), Some(day(0)));
        }
    }

    #[test]
    fn the_library_and_its_trash_hold_their_recordings() {
        let data = tempfile::tempdir().unwrap();
        let dir = data.path().join("bibliotheque");
        assert!(names_in_use(&Library::open(&dir).unwrap()).is_none());

        let mut library = Library::open(&dir).unwrap();
        let mut kept = Project::new("Point", "fr", day(0));
        kept.source = Some("/ailleurs/enregistrements/2026-11-05_10-00-00/moi/x.wav".into());
        let mut trashed = Project::new("Revue", "fr", day(0));
        trashed.source = Some(r"C:\k\enregistrements\2026-11-06_10-00-00\moi\x.wav".into());
        let id = trashed.id;
        library.save(kept).unwrap();
        library.save(trashed).unwrap();
        library.delete(id).unwrap();
        let names = names_in_use(&library).unwrap();
        assert!(names.contains("2026-11-05_10-00-00"));
        assert!(names.contains("2026-11-06_10-00-00"));

        // A file that can't be read may point at any recording.
        let damaged = dir.join(crate::library::TRASH_DIR).join("x.json");
        fs::write(&damaged, b"{").unwrap();
        assert!(names_in_use(&library).is_none());
        fs::remove_file(&damaged).unwrap();
        fs::write(dir.join("y.json"), b"{").unwrap();
        library.reload().unwrap();
        assert!(names_in_use(&library).is_none());
    }
}
