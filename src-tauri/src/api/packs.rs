//! Vocabulary packs (`klythi_core::packs`): the ones that come with the app,
//! the ones imported from a `.klythipack` (copied to `<data>/packs/`) and the
//! ones downloaded from the catalogue on klythi.app (`<data>/packs/telecharges/`).
//! A download can carry a newer version of an included pack, which then
//! replaces it. The active ones (`KlythiSettings::vocabulary_packs`) add their
//! terms after the person's own, matched by their spellings only.

use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{PoisonError, RwLock};
use std::time::Duration;

use klythi_core::packs::{self as core, CatalogueEntry, Label, Pack, PackTerm};
use klythi_core::replacements::Replacement;
use klythi_core::vocabulary::Term;
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use specta::Type;
use tauri::AppHandle;
use tauri_specta::Event;

use super::settings::KlythiSettingsChanged;
use super::vocabulary::{terms_of, TermKind};
use super::{ApiError, ApiErrorCode, ApiResult};
use crate::settings::{self, AppSettings};

/// Most packs imported or downloaded, together.
const MAX_STORED: usize = 40;
/// Where the catalogue lives; the pack files sit next to it.
const CATALOGUE_BASE: &str = "https://klythi.app/packs/";
const HTTP_TIMEOUT: Duration = Duration::from_secs(15);
/// Sub-folder of the packs folder for downloads.
const DOWNLOADED_DIR: &str = "telecharges";

/// The packs that come with the app, read once.
static BUNDLED: Lazy<Vec<Pack>> = Lazy::new(core::bundled);
/// The imported and downloaded packs, read from disk at startup and kept in
/// step by the commands: a dictation never reads the disk.
static STORED: Lazy<RwLock<Vec<Stored>>> = Lazy::new(|| RwLock::new(Vec::new()));

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum PackSource {
    Included,
    Imported,
    Downloaded,
}

#[derive(Clone, Debug)]
pub(super) struct Stored {
    pub(super) pack: Pack,
    pub(super) source: PackSource,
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

/// Where a pack of the catalogue stands on this computer.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum CatalogueState {
    /// Not on this computer.
    Available,
    /// The same version, or a newer one, is here.
    Installed,
    /// An older version is here.
    Update,
}

/// A pack offered on klythi.app.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct CataloguePack {
    pub id: String,
    pub version: String,
    pub name: PackText,
    pub description: PackText,
    pub term_count: u32,
    /// Size of the file, in bytes.
    pub size: u32,
    pub state: CatalogueState,
}

fn invalid(message: impl Into<String>) -> ApiError {
    ApiError::new(ApiErrorCode::InvalidInput, message)
}

fn network(message: impl Into<String>) -> ApiError {
    let message = message.into();
    log::warn!("packs: {message}");
    ApiError::new(ApiErrorCode::Network, message)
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

fn file_of(app: &AppHandle, id: &str, source: PackSource) -> ApiResult<PathBuf> {
    let dir = packs_dir(app)?;
    let dir = if source == PackSource::Downloaded {
        dir.join(DOWNLOADED_DIR)
    } else {
        dir
    };
    Ok(dir.join(format!("{id}.klythipack")))
}

pub(super) fn stored() -> Vec<Stored> {
    STORED
        .read()
        .unwrap_or_else(PoisonError::into_inner)
        .clone()
}

fn keep(mut list: Vec<Stored>) {
    list.sort_by(|a, b| a.pack.id.cmp(&b.pack.id));
    *STORED.write().unwrap_or_else(PoisonError::into_inner) = list;
}

pub(super) fn bundled(id: &str) -> Option<&'static Pack> {
    BUNDLED.iter().find(|p| p.id == id)
}

/// Whether a stored pack may sit next to the included ones: any id of its
/// own, or a download newer than the included pack it replaces.
pub(super) fn may_store(pack: &Pack, source: PackSource) -> bool {
    match bundled(&pack.id) {
        None => true,
        Some(b) => source == PackSource::Downloaded && core::newer(&pack.version, &b.version),
    }
}

fn read_folder(dir: &Path, source: PackSource, into: &mut Vec<Stored>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("klythipack") {
            continue;
        }
        match std::fs::read(&path).map(|b| core::parse(&b)) {
            Ok(Ok(pack)) if may_store(&pack, source) => {
                into.retain(|s| s.pack.id != pack.id);
                into.push(Stored { pack, source });
            }
            Ok(Ok(_)) => {}
            Ok(Err(e)) => log::warn!("packs: {} skipped: {e}", path.display()),
            Err(e) => log::warn!("packs: {} unreadable: {e}", path.display()),
        }
    }
}

/// Reads the imported then the downloaded packs into memory (a download
/// wins over an import of the same id). A file that isn't a pack is skipped
/// and logged by name.
pub fn load_imported(app: &AppHandle) {
    let Ok(dir) = packs_dir(app) else { return };
    let mut list = Vec::new();
    read_folder(&dir, PackSource::Imported, &mut list);
    read_folder(&dir.join(DOWNLOADED_DIR), PackSource::Downloaded, &mut list);
    keep(list);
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

/// Every pack in use: the included ones (or the newer download that
/// replaces one) in their order, then the others by id.
pub(super) fn effective(stored: &[Stored]) -> Vec<(&Pack, PackSource)> {
    let over = |id: &str| stored.iter().find(|s| s.pack.id == id);
    BUNDLED
        .iter()
        .map(|b| match over(&b.id) {
            Some(s) => (&s.pack, s.source),
            None => (b, PackSource::Included),
        })
        .chain(
            stored
                .iter()
                .filter(|s| bundled(&s.pack.id).is_none())
                .map(|s| (&s.pack, s.source)),
        )
        .collect()
}

fn list_of(settings: &AppSettings, stored: &[Stored]) -> Vec<PackInfo> {
    let active = &settings.klythi.vocabulary_packs;
    effective(stored)
        .into_iter()
        .map(|(p, source)| info(p, source, active))
        .collect()
}

/// The terms of the active packs, in the order of the list, after none of
/// the person's own forms (theirs win).
fn pack_terms(settings: &AppSettings, stored: &[Stored]) -> Vec<Term> {
    let active = &settings.klythi.vocabulary_packs;
    let own: Vec<String> = settings
        .custom_words
        .iter()
        .map(|w| w.to_lowercase())
        .collect();
    let mut seen: HashMap<String, ()> = HashMap::new();
    effective(stored)
        .into_iter()
        .map(|(p, _)| p)
        .filter(|p| active.contains(&p.id))
        .flat_map(Pack::terms)
        .filter(|t| {
            let key = t.form.to_lowercase();
            !own.contains(&key) && seen.insert(key, ()).is_none()
        })
        .collect()
}

/// The replacements of the active packs, in the order of the list.
fn pack_replacements(settings: &AppSettings, stored: &[Stored]) -> Vec<Replacement> {
    let active = &settings.klythi.vocabulary_packs;
    effective(stored)
        .into_iter()
        .map(|(p, _)| p)
        .filter(|p| active.contains(&p.id))
        .flat_map(Pack::replacements)
        .collect()
}

/// The replacements the active packs add after the person's own.
pub fn active_replacements(settings: &AppSettings) -> Vec<Replacement> {
    if settings.klythi.vocabulary_packs.is_empty() {
        return Vec::new();
    }
    pack_replacements(settings, &stored())
}

/// The terms the active packs add to the correction.
pub fn active_terms(settings: &AppSettings) -> Vec<Term> {
    if settings.klythi.vocabulary_packs.is_empty() {
        return Vec::new();
    }
    pack_terms(settings, &stored())
}

fn save_active(app: &AppHandle, change: impl FnOnce(&mut Vec<String>)) {
    let _write = settings::write_lock();
    let mut current = settings::get_settings(app);
    change(&mut current.klythi.vocabulary_packs);
    let klythi = current.klythi.clone();
    settings::write_settings(app, current);
    if let Err(e) = (KlythiSettingsChanged { settings: klythi }).emit(app) {
        log::warn!("Failed to emit KlythiSettingsChanged: {e}");
    }
}

fn not_found(id: &str) -> ApiError {
    ApiError::new(ApiErrorCode::NotFound, format!("No pack {id}"))
}

/// Writes a pack to its folder and puts it in memory in place of any pack
/// of the same id (an import's file goes when a download replaces it).
pub(super) fn store(app: &AppHandle, pack: &Pack, source: PackSource) -> ApiResult<()> {
    let mut list = stored();
    let previous = list.iter().position(|s| s.pack.id == pack.id);
    if previous.is_none() && list.len() >= MAX_STORED {
        return Err(invalid(format!("{MAX_STORED} added packs at most")));
    }
    let target = file_of(app, &pack.id, source)?;
    if let Some(dir) = target.parent() {
        std::fs::create_dir_all(dir).map_err(|e| io("create", dir, e))?;
    }
    klythi_core::library::write_atomic(&target, core::to_json(pack).as_bytes())
        .map_err(|e| io("write", &target, e))?;
    if let Some(i) = previous {
        let old = list.remove(i);
        if old.source != source {
            let file = file_of(app, &old.pack.id, old.source)?;
            if file.exists() {
                std::fs::remove_file(&file).map_err(|e| io("remove", &file, e))?;
            }
        }
    }
    list.push(Stored {
        pack: pack.clone(),
        source,
    });
    keep(list);
    Ok(())
}

/// Every pack, included ones first.
#[tauri::command(async)]
#[specta::specta]
pub fn list_packs(app: AppHandle) -> ApiResult<Vec<PackInfo>> {
    Ok(list_of(&settings::get_settings(&app), &stored()))
}

/// Turns a pack on or off. `NotFound` for an unknown id.
#[tauri::command(async)]
#[specta::specta]
pub fn set_pack_active(app: AppHandle, id: String, active: bool) -> ApiResult<Vec<PackInfo>> {
    let known = bundled(&id).is_some() || stored().iter().any(|s| s.pack.id == id);
    if !known {
        return Err(not_found(&id));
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
/// file that isn't a pack, one with an included pack's id, or past 40
/// added packs; `Io`.
// Disk work: off the main thread, which draws the windows.
#[tauri::command(async)]
#[specta::specta]
pub fn import_pack(app: AppHandle, path: String) -> ApiResult<PackInfo> {
    let source = Path::new(&path);
    if !source.is_absolute() || source.is_dir() {
        return Err(invalid(format!("Not a file: {path}")));
    }
    super::picked::picked(&app, source)?;
    let mut bytes = Vec::new();
    std::fs::File::open(source)
        .and_then(|f| f.take(core::MAX_BYTES as u64 + 1).read_to_end(&mut bytes))
        .map_err(|e| io("read", source, e))?;
    let pack = core::parse(&bytes).map_err(|e| invalid(format!("Not a pack: {e}")))?;
    if bundled(&pack.id).is_some() {
        return Err(invalid(format!("{} is an included pack", pack.id)));
    }
    store(&app, &pack, PackSource::Imported)?;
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

/// Removes an imported or downloaded pack and its file. A download that
/// replaced an included pack gives the included version back.
/// `InvalidInput` for an included pack, `NotFound` for an unknown id; `Io`.
#[tauri::command(async)]
#[specta::specta]
pub fn remove_pack(app: AppHandle, id: String) -> ApiResult<Vec<PackInfo>> {
    let mut list = stored();
    let Some(i) = list.iter().position(|s| s.pack.id == id) else {
        return Err(if bundled(&id).is_some() {
            invalid("An included pack can only be turned off")
        } else {
            not_found(&id)
        });
    };
    let old = list.remove(i);
    let file = file_of(&app, &id, old.source)?;
    if file.exists() {
        std::fs::remove_file(&file).map_err(|e| io("remove", &file, e))?;
    }
    keep(list);
    if bundled(&id).is_none() {
        save_active(&app, |active| active.retain(|p| p != &id));
    }
    list_packs(app)
}

/// Where each pack of the catalogue stands against what is here.
fn catalogue_of(entries: &[CatalogueEntry], stored: &[Stored]) -> Vec<CataloguePack> {
    let here = effective(stored);
    entries
        .iter()
        .map(|e| {
            let state = match here.iter().find(|(p, _)| p.id == e.id) {
                None => CatalogueState::Available,
                Some((p, _)) if core::newer(&e.version, &p.version) => CatalogueState::Update,
                Some(_) => CatalogueState::Installed,
            };
            CataloguePack {
                id: e.id.clone(),
                version: e.version.clone(),
                name: (&e.nom).into(),
                description: (&e.description).into(),
                term_count: e.termes,
                size: e.taille.min(u32::MAX as u64) as u32,
                state,
            }
        })
        .collect()
}

/// Checks a downloaded file against its catalogue entry: size, SHA-256,
/// then the pack itself, whose id and version must be the entry's.
fn check_download(entry: &CatalogueEntry, bytes: &[u8]) -> Result<Pack, String> {
    if bytes.len() as u64 != entry.taille {
        return Err(format!(
            "{} bytes received, {} expected",
            bytes.len(),
            entry.taille
        ));
    }
    let digest: String = Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    if !digest.eq_ignore_ascii_case(&entry.sha256) {
        return Err("the file does not match its checksum".into());
    }
    let pack = core::parse(bytes).map_err(|e| e.to_string())?;
    if pack.id != entry.id || pack.version != entry.version {
        return Err("the file is not the pack the catalogue names".into());
    }
    Ok(pack)
}

/// Most redirects followed when fetching from the catalogue.
const MAX_REDIRECTS: usize = 3;

/// Whether a redirect may be followed: few of them, and only to klythi.app
/// over HTTPS, so the files and their checksums keep coming from one place.
fn may_follow(url: &reqwest::Url, previous: usize) -> bool {
    previous < MAX_REDIRECTS
        && url.scheme() == "https"
        && matches!(url.host_str(), Some("klythi.app" | "www.klythi.app"))
}

fn client() -> ApiResult<reqwest::Client> {
    reqwest::Client::builder()
        .connect_timeout(HTTP_TIMEOUT)
        .timeout(HTTP_TIMEOUT)
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if may_follow(attempt.url(), attempt.previous().len()) {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .build()
        .map_err(|e| network(format!("No HTTP client: {e}")))
}

/// Fetches `name` next to the catalogue, at most `limit` bytes.
async fn fetch(client: &reqwest::Client, name: &str, limit: usize) -> ApiResult<Vec<u8>> {
    let url = format!("{CATALOGUE_BASE}{name}");
    let mut response = client
        .get(&url)
        .send()
        .await
        .map_err(|e| network(format!("{url}: {e}")))?;
    if !response.status().is_success() {
        return Err(network(format!("{url}: {}", response.status())));
    }
    let too_large = || network(format!("{url}: larger than {limit} bytes"));
    // Refused before reading when the server says it is too large, and
    // read chunk by chunk otherwise, so no more than `limit` bytes are
    // ever held, whatever the server sends.
    if response.content_length().is_some_and(|n| n > limit as u64) {
        return Err(too_large());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| network(format!("{url}: {e}")))?
    {
        if !fits(bytes.len(), chunk.len(), limit) {
            return Err(too_large());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

/// Whether `more` bytes still fit after `held`, within `limit`.
fn fits(held: usize, more: usize, limit: usize) -> bool {
    held.checked_add(more).is_some_and(|n| n <= limit)
}

async fn fetch_catalogue(client: &reqwest::Client) -> ApiResult<Vec<CatalogueEntry>> {
    let bytes = fetch(client, "catalogue.json", core::MAX_BYTES).await?;
    core::parse_catalogue(&bytes)
        .map(|c| c.packs)
        .map_err(|e| network(format!("catalogue unreadable: {e}")))
}

/// The packs offered on klythi.app, each with where it stands here. Asked
/// only when the Packs tab opens. `Network` when the site doesn't answer or
/// its catalogue can't be read.
#[tauri::command]
#[specta::specta]
pub async fn list_pack_catalogue() -> ApiResult<Vec<CataloguePack>> {
    let entries = fetch_catalogue(&client()?).await?;
    Ok(catalogue_of(&entries, &stored()))
}

/// Downloads a pack of the catalogue, checks it, stores it and, when it is
/// new here, turns it on (an update keeps the pack's state). `NotFound` for
/// an id the catalogue doesn't offer; `Network`, also for a file that fails
/// its checks; `InvalidInput` past 40 added packs; `Io`.
#[tauri::command]
#[specta::specta]
pub async fn download_pack(app: AppHandle, id: String) -> ApiResult<PackInfo> {
    let client = client()?;
    let entries = fetch_catalogue(&client).await?;
    let entry = entries
        .iter()
        .find(|e| e.id == id)
        .ok_or_else(|| not_found(&id))?;
    let bytes = fetch(&client, &entry.fichier, core::MAX_BYTES).await?;
    let pack = check_download(entry, &bytes).map_err(|e| network(format!("{id}: {e}")))?;
    let was_here = effective(&stored()).iter().any(|(p, _)| p.id == id);
    if may_store(&pack, PackSource::Downloaded) {
        store(&app, &pack, PackSource::Downloaded)?;
    }
    if !was_here {
        save_active(&app, |active| {
            if !active.contains(&id) {
                active.push(id.clone());
            }
        });
    }
    list_packs(app)?
        .into_iter()
        .find(|p| p.id == id)
        .ok_or_else(|| not_found(&id))
}

pub(super) fn kind_name(kind: TermKind) -> &'static str {
    match kind {
        TermKind::ProperName => "nom-propre",
        TermKind::Acronym => "sigle",
        TermKind::Place => "lieu",
        TermKind::Jargon => "jargon",
        TermKind::Other => "autre",
    }
}

/// The kind a pack or a vocabulary file writes, `Other` for any other word.
pub(super) fn kind_of(name: &str) -> TermKind {
    match name {
        "nom-propre" => TermKind::ProperName,
        "sigle" => TermKind::Acronym,
        "lieu" => TermKind::Place,
        "jargon" => TermKind::Jargon,
        _ => TermKind::Other,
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
// Disk work: off the main thread, which draws the windows.
#[tauri::command(async)]
#[specta::specta]
pub fn export_vocabulary_pack(app: AppHandle, path: String, name: String) -> ApiResult<u32> {
    let target = Path::new(&path);
    if !target.is_absolute() {
        return Err(invalid(format!("Not an absolute path: {path}")));
    }
    super::picked::picked(&app, target)?;
    let pack = own_pack(&settings::get_settings(&app), &name)?;
    klythi_core::library::write_atomic(target, core::to_json(&pack).as_bytes())
        .map_err(|e| io("write", target, e))?;
    Ok(pack.termes.len() as u32)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::vocabulary::VocabularyTerm;
    use crate::settings::get_default_settings;

    #[test]
    fn redirects_stay_few_and_on_klythi_app() {
        let url = |u: &str| reqwest::Url::parse(u).unwrap();
        assert!(may_follow(&url("https://klythi.app/packs/a.klythipack"), 0));
        assert!(may_follow(&url("https://www.klythi.app/packs/a"), 2));
        assert!(!may_follow(
            &url("https://klythi.app/packs/a"),
            MAX_REDIRECTS
        ));
        assert!(!may_follow(&url("http://klythi.app/packs/a"), 0));
        assert!(!may_follow(&url("https://example.com/packs/a"), 0));
        assert!(!may_follow(&url("https://klythi.app.example.com/a"), 0));
    }

    #[test]
    fn a_download_stops_past_its_limit() {
        assert!(fits(0, 10, 10));
        assert!(fits(6, 4, 10));
        assert!(!fits(6, 5, 10));
        assert!(!fits(usize::MAX, 1, usize::MAX));
    }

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
    fn active_packs_add_their_replacements() {
        let mut settings = get_default_settings();
        assert!(active_replacements(&settings).is_empty());
        settings.klythi.vocabulary_packs = vec!["developpement".into()];
        let rules = pack_replacements(&settings, &[]);
        assert!(rules.contains(&Replacement::new("pi ar", "PR")));
        settings.klythi.vocabulary_packs.clear();
        assert!(pack_replacements(&settings, &[]).is_empty());
    }

    #[test]
    fn the_list_marks_what_is_on() {
        let mut settings = get_default_settings();
        settings.klythi.vocabulary_packs = vec!["developpement".into()];
        let list = list_of(&settings, &[]);
        assert_eq!(list.len(), 8);
        assert!(list.iter().all(|p| p.source == PackSource::Included));
        let dev = list.iter().find(|p| p.id == "developpement").unwrap();
        assert!(dev.active);
        assert_eq!(dev.sample.len(), 4);
    }

    fn sample(id: &str, version: &str) -> Pack {
        Pack {
            format: core::FORMAT,
            id: id.into(),
            version: version.into(),
            nom: Label {
                fr: "Essai".into(),
                en: String::new(),
            },
            description: Label::default(),
            langues: vec!["fr".into()],
            termes: vec![PackTerm {
                forme: "Zéphyrin".into(),
                kind: String::new(),
                alias: Vec::new(),
            }],
            remplacements: Vec::new(),
        }
    }

    fn entry(pack: &Pack, bytes: &[u8]) -> CatalogueEntry {
        CatalogueEntry {
            id: pack.id.clone(),
            version: pack.version.clone(),
            nom: pack.nom.clone(),
            description: Label::default(),
            termes: pack.termes.len() as u32,
            fichier: format!("{}.klythipack", pack.id),
            sha256: Sha256::digest(bytes)
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect(),
            taille: bytes.len() as u64,
        }
    }

    #[test]
    fn a_newer_download_replaces_the_included_pack() {
        let mut settings = get_default_settings();
        settings.klythi.vocabulary_packs = vec!["sante".into()];
        let newer = sample("sante", "9.0.0");
        assert!(may_store(&newer, PackSource::Downloaded));
        assert!(!may_store(&newer, PackSource::Imported));
        assert!(!may_store(
            &sample("sante", "0.1.0"),
            PackSource::Downloaded
        ));
        let stored = vec![Stored {
            pack: newer,
            source: PackSource::Downloaded,
        }];
        let list = list_of(&settings, &stored);
        assert_eq!(list.len(), 8);
        let sante = list.iter().find(|p| p.id == "sante").unwrap();
        assert_eq!(sante.version, "9.0.0");
        assert_eq!(sante.source, PackSource::Downloaded);
        let terms = pack_terms(&settings, &stored);
        assert_eq!(terms.len(), 1);
        assert_eq!(terms[0].form, "Zéphyrin");
    }

    #[test]
    fn the_catalogue_says_what_is_new_here() {
        let fresh = sample("immobilier", "1.0.0");
        let bytes = core::to_json(&fresh).into_bytes();
        let included = bundled("droit").unwrap();
        let entries = vec![
            entry(&fresh, &bytes),
            entry(&sample("droit", &included.version), b"x"),
            entry(&sample("finance", "99.0.0"), b"x"),
        ];
        let states: Vec<CatalogueState> = catalogue_of(&entries, &[])
            .into_iter()
            .map(|c| c.state)
            .collect();
        assert_eq!(
            states,
            [
                CatalogueState::Available,
                CatalogueState::Installed,
                CatalogueState::Update
            ]
        );
    }

    #[test]
    fn a_download_is_checked_before_it_is_kept() {
        let pack = sample("immobilier", "1.0.0");
        let bytes = core::to_json(&pack).into_bytes();
        let good = entry(&pack, &bytes);
        assert_eq!(check_download(&good, &bytes).unwrap(), pack);
        let mut tampered = bytes.clone();
        let last = tampered.len() - 2;
        tampered[last] = b' ';
        assert!(check_download(&good, &tampered).is_err());
        assert!(check_download(&good, &bytes[1..]).is_err());
        let other = entry(&sample("autre", "1.0.0"), &bytes);
        assert!(check_download(&other, &bytes).is_err());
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
