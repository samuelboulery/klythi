//! Vocabulary packs (`klythi_core::packs`): the two that come with the app,
//! and the ones imported from a `.klythipack`, copied to `<data>/packs/`.
//! The active ones (`KlythiSettings::vocabulary_packs`) add their terms after
//! the person's own, matched by their spellings only.

use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{PoisonError, RwLock};

use klythi_core::packs::{self as core, Label, Pack, PackTerm};
use klythi_core::vocabulary::Term;
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::AppHandle;
use tauri_specta::Event;

use super::settings::KlythiSettingsChanged;
use super::vocabulary::{terms_of, TermKind};
use super::{ApiError, ApiErrorCode, ApiResult};
use crate::settings::{self, AppSettings};

/// Most packs imported at once.
const MAX_IMPORTED: usize = 20;

/// The packs that come with the app, read once.
static BUNDLED: Lazy<Vec<Pack>> = Lazy::new(core::bundled);
/// The imported packs, read from disk at startup and kept in step by
/// `import_pack` and `remove_pack`: a dictation never reads the disk.
static IMPORTED: Lazy<RwLock<Vec<Pack>>> = Lazy::new(|| RwLock::new(Vec::new()));

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum PackSource {
    Included,
    Imported,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct PackText {
    pub fr: String,
    pub en: String,
}

impl From<&Label> for PackText {
    fn from(l: &Label) -> Self {
        Self {
            fr: l.fr.clone(),
            en: l.get("en").to_string(),
        }
    }
}

/// A pack as the Packs tab lists it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct PackInfo {
    pub id: String,
    pub version: String,
    pub name: PackText,
    pub description: PackText,
    pub term_count: u32,
    /// The first few forms, as an example.
    pub sample: Vec<String>,
    pub source: PackSource,
    pub active: bool,
}

fn invalid(message: impl Into<String>) -> ApiError {
    ApiError::new(ApiErrorCode::InvalidInput, message)
}

fn io(what: &str, path: &Path, e: impl std::fmt::Display) -> ApiError {
    log::error!("packs: failed to {what} {}: {e}", path.display());
    ApiError::new(
        ApiErrorCode::Io,
        format!("Failed to {what} {}: {e}", path.display()),
    )
}

fn packs_dir(app: &AppHandle) -> ApiResult<PathBuf> {
    crate::portable::app_data_dir(app)
        .map(|d| d.join("packs"))
        .map_err(|e| ApiError::new(ApiErrorCode::Io, format!("No data folder: {e}")))
}

fn imported() -> Vec<Pack> {
    IMPORTED
        .read()
        .unwrap_or_else(PoisonError::into_inner)
        .clone()
}

/// Reads `<data>/packs/*.klythipack` into memory. A file that isn't a pack
/// is skipped and logged by name.
pub fn load_imported(app: &AppHandle) {
    let Ok(dir) = packs_dir(app) else { return };
    let Ok(entries) = std::fs::read_dir(&dir) else {
        return;
    };
    let mut packs = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("klythipack") {
            continue;
        }
        match std::fs::read(&path).map(|b| core::parse(&b)) {
            Ok(Ok(pack)) if !is_bundled(&pack.id) => packs.push(pack),
            Ok(Ok(_)) => {}
            Ok(Err(e)) => log::warn!("packs: {} skipped: {e}", path.display()),
            Err(e) => log::warn!("packs: {} unreadable: {e}", path.display()),
        }
    }
    packs.sort_by(|a, b| a.id.cmp(&b.id));
    *IMPORTED.write().unwrap_or_else(PoisonError::into_inner) = packs;
}

fn is_bundled(id: &str) -> bool {
    BUNDLED.iter().any(|p| p.id == id)
}

fn info(pack: &Pack, source: PackSource, active: &[String]) -> PackInfo {
    PackInfo {
        id: pack.id.clone(),
        version: pack.version.clone(),
        name: (&pack.nom).into(),
        description: (&pack.description).into(),
        term_count: pack.termes.len() as u32,
        sample: pack
            .termes
            .iter()
            .take(4)
            .map(|t| t.forme.clone())
            .collect(),
        source,
        active: active.contains(&pack.id),
    }
}

fn list_of(settings: &AppSettings, imported: &[Pack]) -> Vec<PackInfo> {
    let active = &settings.klythi.vocabulary_packs;
    BUNDLED
        .iter()
        .map(|p| info(p, PackSource::Included, active))
        .chain(
            imported
                .iter()
                .map(|p| info(p, PackSource::Imported, active)),
        )
        .collect()
}

/// The terms of the active packs, in the order of the list, after none of
/// the person's own forms (theirs win).
fn pack_terms(settings: &AppSettings, imported: &[Pack]) -> Vec<Term> {
    let active = &settings.klythi.vocabulary_packs;
    let own: Vec<String> = settings
        .custom_words
        .iter()
        .map(|w| w.to_lowercase())
        .collect();
    let mut seen: HashMap<String, ()> = HashMap::new();
    BUNDLED
        .iter()
        .chain(imported.iter())
        .filter(|p| active.contains(&p.id))
        .flat_map(Pack::terms)
        .filter(|t| {
            let key = t.form.to_lowercase();
            !own.contains(&key) && seen.insert(key, ()).is_none()
        })
        .collect()
}

/// The terms the active packs add to the correction.
pub fn active_terms(settings: &AppSettings) -> Vec<Term> {
    if settings.klythi.vocabulary_packs.is_empty() {
        return Vec::new();
    }
    pack_terms(settings, &imported())
}

fn save_active(app: &AppHandle, change: impl FnOnce(&mut Vec<String>)) {
    let mut current = settings::get_settings(app);
    change(&mut current.klythi.vocabulary_packs);
    let klythi = current.klythi.clone();
    settings::write_settings(app, current);
    if let Err(e) = (KlythiSettingsChanged { settings: klythi }).emit(app) {
        log::warn!("Failed to emit KlythiSettingsChanged: {e}");
    }
}

/// Every pack, included ones first.
#[tauri::command]
#[specta::specta]
pub fn list_packs(app: AppHandle) -> ApiResult<Vec<PackInfo>> {
    Ok(list_of(&settings::get_settings(&app), &imported()))
}

/// Turns a pack on or off. `NotFound` for an unknown id.
#[tauri::command]
#[specta::specta]
pub fn set_pack_active(app: AppHandle, id: String, active: bool) -> ApiResult<Vec<PackInfo>> {
    let known = is_bundled(&id) || imported().iter().any(|p| p.id == id);
    if !known {
        return Err(ApiError::new(
            ApiErrorCode::NotFound,
            format!("No pack {id}"),
        ));
    }
    save_active(&app, |list| {
        list.retain(|p| p != &id);
        if active {
            list.push(id.clone());
        }
    });
    list_packs(app)
}

/// Checks a `.klythipack`, copies it to the packs folder (a newer copy of
/// the same id replaces the old one) and turns it on. `InvalidInput` for a
/// file that isn't a pack, one with an included pack's id, or past 20
/// imported packs; `Io`.
#[tauri::command]
#[specta::specta]
pub fn import_pack(app: AppHandle, path: String) -> ApiResult<PackInfo> {
    let source = Path::new(&path);
    if !source.is_absolute() || source.is_dir() {
        return Err(invalid(format!("Not a file: {path}")));
    }
    let mut bytes = Vec::new();
    std::fs::File::open(source)
        .and_then(|f| f.take(core::MAX_BYTES as u64 + 1).read_to_end(&mut bytes))
        .map_err(|e| io("read", source, e))?;
    let pack = core::parse(&bytes).map_err(|e| invalid(format!("Not a pack: {e}")))?;
    if is_bundled(&pack.id) {
        return Err(invalid(format!("{} is an included pack", pack.id)));
    }
    let mut list = imported();
    list.retain(|p| p.id != pack.id);
    if list.len() >= MAX_IMPORTED {
        return Err(invalid(format!("{MAX_IMPORTED} imported packs at most")));
    }
    let dir = packs_dir(&app)?;
    std::fs::create_dir_all(&dir).map_err(|e| io("create", &dir, e))?;
    let target = dir.join(format!("{}.klythipack", pack.id));
    std::fs::write(&target, core::to_json(&pack)).map_err(|e| io("write", &target, e))?;
    list.push(pack.clone());
    list.sort_by(|a, b| a.id.cmp(&b.id));
    *IMPORTED.write().unwrap_or_else(PoisonError::into_inner) = list;
    save_active(&app, |active| {
        if !active.contains(&pack.id) {
            active.push(pack.id.clone());
        }
    });
    Ok(info(
        &pack,
        PackSource::Imported,
        &settings::get_settings(&app).klythi.vocabulary_packs,
    ))
}

/// Removes an imported pack and its file. `InvalidInput` for an included
/// pack, `NotFound` for an unknown id; `Io`.
#[tauri::command]
#[specta::specta]
pub fn remove_pack(app: AppHandle, id: String) -> ApiResult<Vec<PackInfo>> {
    if is_bundled(&id) {
        return Err(invalid("An included pack can only be turned off"));
    }
    let mut list = imported();
    let before = list.len();
    list.retain(|p| p.id != id);
    if list.len() == before {
        return Err(ApiError::new(
            ApiErrorCode::NotFound,
            format!("No pack {id}"),
        ));
    }
    let file = packs_dir(&app)?.join(format!("{id}.klythipack"));
    if file.exists() {
        std::fs::remove_file(&file).map_err(|e| io("remove", &file, e))?;
    }
    *IMPORTED.write().unwrap_or_else(PoisonError::into_inner) = list;
    save_active(&app, |active| active.retain(|p| p != &id));
    list_packs(app)
}

fn kind_name(kind: TermKind) -> &'static str {
    match kind {
        TermKind::ProperName => "nom-propre",
        TermKind::Acronym => "sigle",
        TermKind::Place => "lieu",
        TermKind::Jargon => "jargon",
        TermKind::Other => "autre",
    }
}

/// The person's own terms as a pack someone else can import.
fn own_pack(settings: &AppSettings, name: &str) -> ApiResult<Pack> {
    let termes: Vec<PackTerm> = terms_of(settings)
        .into_iter()
        .map(|t| PackTerm {
            forme: t.form,
            kind: kind_name(t.kind).to_string(),
            alias: t.aliases,
        })
        .collect();
    if termes.is_empty() {
        return Err(invalid("No term to share"));
    }
    let id: String = klythi_core::fold(name)
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    let id: String = id.chars().take(40).collect();
    let name = name.trim();
    Ok(Pack {
        format: core::FORMAT,
        id: if id.is_empty() {
            "mes-termes".into()
        } else {
            id
        },
        version: "1.0.0".into(),
        nom: Label {
            fr: if name.is_empty() {
                "Mes termes".into()
            } else {
                name.into()
            },
            en: String::new(),
        },
        description: Label::default(),
        langues: vec![settings.selected_language.clone()],
        termes,
        remplacements: Vec::new(),
    })
}

/// Writes the person's own terms as a `.klythipack` named `name`, to `path`
/// (picked in a save dialog). Returns the number of terms. `InvalidInput`
/// for an empty list or a relative path; `Io`.
#[tauri::command]
#[specta::specta]
pub fn export_vocabulary_pack(app: AppHandle, path: String, name: String) -> ApiResult<u32> {
    let target = Path::new(&path);
    if !target.is_absolute() {
        return Err(invalid(format!("Not an absolute path: {path}")));
    }
    let pack = own_pack(&settings::get_settings(&app), &name)?;
    std::fs::write(target, core::to_json(&pack)).map_err(|e| io("write", target, e))?;
    Ok(pack.termes.len() as u32)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::vocabulary::VocabularyTerm;
    use crate::settings::get_default_settings;

    #[test]
    fn active_packs_add_their_terms_after_the_persons_own() {
        let mut settings = get_default_settings();
        assert!(active_terms(&settings).is_empty());
        settings.custom_words = vec!["figma".into()];
        settings.klythi.vocabulary_packs = vec!["design-ux".into()];
        let terms = pack_terms(&settings, &[]);
        assert!(!terms.is_empty());
        assert!(terms.iter().all(|t| t.exact));
        // The person's own "figma" wins over the pack's "Figma".
        assert!(!terms.iter().any(|t| t.form == "Figma"));
        assert!(terms.iter().any(|t| t.form == "FigJam"));
    }

    #[test]
    fn the_list_marks_what_is_on() {
        let mut settings = get_default_settings();
        settings.klythi.vocabulary_packs = vec!["developpement".into()];
        let list = list_of(&settings, &[]);
        assert_eq!(list.len(), 2);
        assert!(list.iter().all(|p| p.source == PackSource::Included));
        let dev = list.iter().find(|p| p.id == "developpement").unwrap();
        assert!(dev.active);
        assert_eq!(dev.sample.len(), 4);
    }

    #[test]
    fn the_persons_terms_make_a_pack_that_reads_back() {
        let mut settings = get_default_settings();
        assert!(own_pack(&settings, "x").is_err());
        settings.custom_words = vec!["Lefèvre".into(), "Klythi".into()];
        settings.klythi.vocabulary = vec![VocabularyTerm {
            form: "Lefèvre".into(),
            aliases: vec!["lefebvre".into()],
            kind: TermKind::ProperName,
        }];
        let pack = own_pack(&settings, "  Cabinet Égalité ").unwrap();
        assert_eq!(pack.id, "cabinet-egalite");
        assert_eq!(pack.nom.fr, "Cabinet Égalité");
        let again = core::parse(core::to_json(&pack).as_bytes()).unwrap();
        assert_eq!(again.termes[0].alias, ["lefebvre"]);
        assert_eq!(again.termes[0].kind, "nom-propre");
        assert_eq!(again.termes.len(), 2);
    }
}
