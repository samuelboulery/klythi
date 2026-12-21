//! The whole personal vocabulary as one `.klythivocab` file
//! (`klythi_core::vocabulary_file`), to keep it when changing computer: the
//! person's terms, their replacement rules, the packs they imported or
//! downloaded, and which packs are on. The import adds to what is here and
//! never removes anything.

use std::io::Read;
use std::path::Path;

use klythi_core::packs::PackTerm;
use klythi_core::replacements::{self as rules, Replacement};
use klythi_core::vocabulary_file::{self as core, Origin, SavedPack, VocabularyFile};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::AppHandle;
use tauri_specta::Event;

use super::packs::{self, PackSource, Stored};
use super::settings::KlythiSettingsChanged;
use super::vocabulary::{self, VocabularyTerm};
use super::{ApiError, ApiErrorCode, ApiResult};
use crate::settings::{self, AppSettings, TextReplacement};

/// What an export wrote, or what an import added.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct VocabularyFileReport {
    /// Terms written, or new terms added (a known term only gains the
    /// pronunciations it lacked).
    pub terms: u32,
    /// Replacement rules written or added.
    pub replacements: u32,
    /// Packs written, or packs added or brought to a newer version.
    pub packs: u32,
    /// Import only: rules whose spoken word was already there, and packs
    /// unreadable, older than the one here, or past 40 added.
    pub ignored: u32,
}

fn invalid(message: impl Into<String>) -> ApiError {
    ApiError::new(ApiErrorCode::InvalidInput, message)
}

fn io(what: &str, path: &Path, e: impl std::fmt::Display) -> ApiError {
    // Not the path: a folder's name can be a person's.
    log::error!("vocabulary file: failed to {what} it");
    ApiError::new(
        ApiErrorCode::Io,
        format!("Failed to {what} {}: {e}", path.display()),
    )
}

fn absolute(path: &str) -> ApiResult<&Path> {
    let path = Path::new(path);
    if !path.is_absolute() || path.is_dir() {
        return Err(invalid(format!("Not a file: {}", path.display())));
    }
    Ok(path)
}

/// The file for what `settings` and the stored packs hold.
fn file_of(settings: &AppSettings, stored: &[Stored]) -> VocabularyFile {
    let termes = vocabulary::terms_of(settings)
        .into_iter()
        .map(|t| PackTerm {
            forme: t.form,
            kind: packs::kind_name(t.kind).to_string(),
            alias: t.aliases,
        })
        .collect();
    let remplacements = settings
        .text_replacements
        .iter()
        .map(|r| Replacement::new(&r.from, &r.to))
        .collect();
    let saved = stored
        .iter()
        .map(|s| SavedPack {
            origine: if s.source == PackSource::Downloaded {
                Origin::Telecharge
            } else {
                Origin::Importe
            },
            pack: s.pack.clone(),
        })
        .collect();
    VocabularyFile::new(
        termes,
        remplacements,
        settings.klythi.vocabulary_packs.clone(),
        saved,
    )
}

/// The terms here, then the file's: a form already here (case aside) only
/// gains the pronunciations, and the kind if it had none. Returns the list
/// and how many forms are new.
fn merged_terms(here: Vec<VocabularyTerm>, from_file: &[PackTerm]) -> (Vec<VocabularyTerm>, u32) {
    let mut list = here;
    let mut added = 0;
    for t in from_file {
        let form = t.forme.trim();
        if form.is_empty() {
            continue;
        }
        let kind = packs::kind_of(&t.kind);
        match list
            .iter_mut()
            .find(|k| k.form.to_lowercase() == form.to_lowercase())
        {
            Some(known) => {
                known.aliases.extend(t.alias.iter().cloned());
                if known.kind == vocabulary::TermKind::Other {
                    known.kind = kind;
                }
            }
            None => {
                added += 1;
                list.push(VocabularyTerm {
                    form: form.to_string(),
                    aliases: t.alias.clone(),
                    kind,
                });
            }
        }
    }
    (list, added)
}

/// What an import does to the settings, decided before anything is written:
/// the terms and rules after the merge, the packs to store, and the report
/// so far. `InvalidInput` when the terms or the rules would pass their
/// ceilings: nothing changes then.
struct Plan {
    terms: Vec<VocabularyTerm>,
    replacements: Vec<TextReplacement>,
    packs: Vec<(klythi_core::packs::Pack, PackSource)>,
    active: Vec<String>,
    report: VocabularyFileReport,
}

fn plan(settings: &AppSettings, stored: &[Stored], read: core::Read) -> ApiResult<Plan> {
    let file = read.file;
    let (terms, added) = merged_terms(vocabulary::terms_of(settings), &file.termes);
    let terms = vocabulary::normalized(terms)?;

    let current: Vec<Replacement> = settings
        .text_replacements
        .iter()
        .map(|r| Replacement::new(&r.from, &r.to))
        .collect();
    let (merged, dropped) = rules::merge(&current, &file.remplacements);
    if merged.len() > rules::MAX {
        return Err(invalid(format!(
            "{} rules after the import, {} at most: nothing is added",
            merged.len(),
            rules::MAX
        )));
    }

    let mut report = VocabularyFileReport {
        terms: added,
        replacements: (file.remplacements.len() - dropped) as u32,
        packs: 0,
        ignored: (dropped + read.bad_packs) as u32,
    };
    let mut to_store = Vec::new();
    for saved in file.packs {
        let pack = saved.pack;
        // A file only says it was downloaded: it does not take the place of
        // a pack Klythi ships, which comes back through the catalogue.
        let source = match saved.origine {
            Origin::Telecharge if packs::bundled(&pack.id).is_none() => PackSource::Downloaded,
            _ => PackSource::Imported,
        };
        let here = stored
            .iter()
            .map(|s| &s.pack)
            .chain(packs::bundled(&pack.id))
            .find(|p| p.id == pack.id);
        match here {
            // The same pack is here already: nothing to do.
            Some(p) if p.version == pack.version => {}
            Some(p) if !klythi_core::packs::newer(&pack.version, &p.version) => {
                report.ignored += 1;
            }
            _ if packs::may_store(&pack, source) => to_store.push((pack, source)),
            _ => report.ignored += 1,
        }
    }

    let mut active = settings.klythi.vocabulary_packs.clone();
    for id in file.packs_actifs {
        if !active.contains(&id) {
            active.push(id);
        }
    }
    Ok(Plan {
        terms,
        replacements: merged
            .into_iter()
            .map(|r| TextReplacement {
                from: r.from,
                to: r.to,
            })
            .collect(),
        packs: to_store,
        active,
        report,
    })
}

/// Writes the person's terms, rules, imported and downloaded packs and the
/// ids of the packs on to `path` (picked in a save dialog, which asked before
/// replacing). `InvalidInput` for a relative path or a folder; `Io`.
// Disk work: off the main thread, which draws the windows.
#[tauri::command(async)]
#[specta::specta]
pub fn export_vocabulary(app: AppHandle, path: String) -> ApiResult<VocabularyFileReport> {
    let target = absolute(&path)?;
    super::picked::picked(&app, target)?;
    let file = file_of(&settings::get_settings(&app), &packs::stored());
    // Through a temporary file: a failed write leaves the old file whole.
    klythi_core::library::write_atomic(target, core::to_json(&file).as_bytes())
        .map_err(|e| io("write", target, e))?;
    Ok(VocabularyFileReport {
        terms: file.termes.len() as u32,
        replacements: file.remplacements.len() as u32,
        packs: file.packs.len() as u32,
        ignored: 0,
    })
}

/// Adds a `.klythivocab` to what is here: new terms after the person's own
/// (a known one gains its missing pronunciations), new rules after theirs
/// (theirs win), the packs it carries unless a newer one is here, and the
/// packs it had on. `InvalidInput` for a relative path, a file that isn't a
/// vocabulary file, or terms or rules past their ceilings (nothing changes
/// then); `Io`. Emits `KlythiSettingsChanged`.
#[tauri::command(async)]
#[specta::specta]
pub fn import_vocabulary(app: AppHandle, path: String) -> ApiResult<VocabularyFileReport> {
    let source = absolute(&path)?;
    super::picked::picked(&app, source)?;
    let mut bytes = Vec::new();
    std::fs::File::open(source)
        .and_then(|f| f.take(core::MAX_BYTES as u64 + 1).read_to_end(&mut bytes))
        .map_err(|e| io("read", source, e))?;
    let read = core::parse(&bytes).map_err(|e| invalid(format!("Not a vocabulary file: {e}")))?;

    // Held from the plan to the write: a change made meanwhile (a rule
    // added in the window) is part of the merge instead of being lost.
    let _write = settings::write_lock();
    let plan = plan(&settings::get_settings(&app), &packs::stored(), read)?;
    let mut report = plan.report;
    for (pack, source) in &plan.packs {
        match packs::store(&app, pack, *source) {
            Ok(()) => report.packs += 1,
            Err(e) if e.code == ApiErrorCode::InvalidInput => report.ignored += 1,
            Err(e) => return Err(e),
        }
    }
    let known: Vec<String> = packs::effective(&packs::stored())
        .into_iter()
        .map(|(p, _)| p.id.clone())
        .collect();

    let mut current = settings::get_settings(&app);
    vocabulary::store(&mut current, &plan.terms);
    current.text_replacements = plan.replacements;
    current.klythi.vocabulary_packs = plan
        .active
        .into_iter()
        .filter(|id| known.contains(id))
        .collect();
    let klythi = current.klythi.clone();
    settings::write_settings(&app, current);
    if let Err(e) = (KlythiSettingsChanged { settings: klythi }).emit(&app) {
        log::warn!("Failed to emit KlythiSettingsChanged: {e}");
    }
    Ok(report)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::vocabulary::TermKind;
    use crate::settings::get_default_settings;
    use klythi_core::packs::{Label, Pack, FORMAT};

    fn pack(id: &str, version: &str) -> Pack {
        Pack {
            format: FORMAT,
            id: id.into(),
            version: version.into(),
            nom: Label {
                fr: "Essai".into(),
                en: String::new(),
            },
            description: Label::default(),
            langues: vec!["fr".into()],
            termes: vec![PackTerm {
                forme: "Alpha".into(),
                kind: String::new(),
                alias: vec![],
            }],
            remplacements: vec![],
        }
    }

    fn rule(from: &str, to: &str) -> TextReplacement {
        TextReplacement {
            from: from.into(),
            to: to.into(),
        }
    }

    fn here() -> AppSettings {
        let mut s = get_default_settings();
        s.custom_words = vec!["Gamma".into(), "Delta".into()];
        s.klythi.vocabulary = vec![VocabularyTerm {
            form: "Gamma".into(),
            aliases: vec!["gama".into()],
            kind: TermKind::ProperName,
        }];
        s.text_replacements = vec![rule("ds", "design system")];
        s.klythi.vocabulary_packs = vec!["developpement".into()];
        s
    }

    fn stored(id: &str, version: &str, source: PackSource) -> Stored {
        Stored {
            pack: pack(id, version),
            source,
        }
    }

    #[test]
    fn an_export_holds_terms_rules_packs_and_what_is_on() {
        let s = here();
        let list = vec![stored("maison", "1.0.0", PackSource::Downloaded)];
        let file = file_of(&s, &list);
        assert_eq!(file.termes.len(), 2);
        assert_eq!(file.termes[0].kind, "nom-propre");
        assert_eq!(file.termes[0].alias, ["gama"]);
        assert_eq!(file.remplacements.len(), 1);
        assert_eq!(file.packs_actifs, ["developpement"]);
        assert_eq!(file.packs[0].origine, Origin::Telecharge);
    }

    #[test]
    fn an_export_read_on_an_empty_computer_gives_everything_back() {
        let s = here();
        let list = vec![stored("maison", "1.0.0", PackSource::Imported)];
        let json = core::to_json(&file_of(&s, &list));
        let read = core::parse(json.as_bytes()).unwrap();
        let p = plan(&get_default_settings(), &[], read).unwrap();
        assert_eq!(p.terms, vocabulary::terms_of(&s));
        assert_eq!(p.replacements, s.text_replacements);
        assert_eq!(p.packs.len(), 1);
        assert_eq!(p.packs[0].1, PackSource::Imported);
        assert!(p.active.contains(&"developpement".to_string()));
        assert_eq!(
            p.report,
            VocabularyFileReport {
                terms: 2,
                replacements: 1,
                packs: 0,
                ignored: 0
            }
        );
    }

    #[test]
    fn an_import_adds_and_never_removes() {
        let file = VocabularyFile::new(
            vec![
                PackTerm {
                    forme: "gamma".into(),
                    kind: "sigle".into(),
                    alias: vec!["game ma".into()],
                },
                PackTerm {
                    forme: "Epsilon".into(),
                    kind: "lieu".into(),
                    alias: vec![],
                },
            ],
            vec![
                Replacement::new("DS", "autre"),
                Replacement::new("rdv", "rendez-vous"),
            ],
            vec!["design-ux".into()],
            vec![],
        );
        let read = core::parse(core::to_json(&file).as_bytes()).unwrap();
        let p = plan(&here(), &[], read).unwrap();
        let forms: Vec<&str> = p.terms.iter().map(|t| t.form.as_str()).collect();
        assert_eq!(forms, ["Gamma", "Delta", "Epsilon"]);
        // The known term keeps its kind and gains the pronunciation.
        assert_eq!(p.terms[0].kind, TermKind::ProperName);
        assert_eq!(p.terms[0].aliases, ["gama", "game ma"]);
        assert_eq!(p.terms[2].kind, TermKind::Place);
        // The rule here wins over the file's.
        assert_eq!(p.replacements[0], rule("ds", "design system"));
        assert_eq!(p.replacements.len(), 2);
        assert_eq!(p.active, ["developpement", "design-ux"]);
        assert_eq!(p.report.terms, 1);
        assert_eq!(p.report.replacements, 1);
        assert_eq!(p.report.ignored, 1);
    }

    #[test]
    fn a_pack_older_than_the_one_here_is_left_out() {
        let file = VocabularyFile::new(
            vec![],
            vec![],
            vec![],
            vec![
                SavedPack {
                    origine: Origin::Importe,
                    pack: pack("maison", "1.0.0"),
                },
                SavedPack {
                    origine: Origin::Importe,
                    pack: pack("jardin", "1.0.0"),
                },
                SavedPack {
                    origine: Origin::Telecharge,
                    pack: pack("bureau", "2.0.0"),
                },
                // An included pack's id, not newer: the included one stays.
                SavedPack {
                    origine: Origin::Importe,
                    pack: pack("developpement", "9.0.0"),
                },
                // A file that says it downloaded it does not take its place.
                SavedPack {
                    origine: Origin::Telecharge,
                    pack: pack("design-ux", "99.0.0"),
                },
            ],
        );
        let list = vec![
            stored("maison", "1.2.0", PackSource::Imported),
            stored("jardin", "1.0.0", PackSource::Imported),
            stored("bureau", "1.0.0", PackSource::Downloaded),
        ];
        let read = core::parse(core::to_json(&file).as_bytes()).unwrap();
        let p = plan(&get_default_settings(), &list, read).unwrap();
        let ids: Vec<&str> = p.packs.iter().map(|(p, _)| p.id.as_str()).collect();
        assert_eq!(ids, ["bureau"]);
        // "maison" is older here, "developpement" and "design-ux" are
        // included packs.
        assert_eq!(p.report.ignored, 3);
    }

    #[test]
    fn an_import_past_the_ceilings_changes_nothing() {
        let termes: Vec<PackTerm> = (0..=vocabulary::MAX_TERMS)
            .map(|i| PackTerm {
                forme: format!("mot{i}"),
                kind: String::new(),
                alias: vec![],
            })
            .collect();
        let file = VocabularyFile::new(termes, vec![], vec![], vec![]);
        let read = core::parse(core::to_json(&file).as_bytes()).unwrap();
        let err = plan(&get_default_settings(), &[], read).err().unwrap();
        assert_eq!(err.code, ApiErrorCode::InvalidInput);

        let regles: Vec<Replacement> = (0..=rules::MAX)
            .map(|i| Replacement::new(format!("w{i}"), "x"))
            .collect();
        let file = VocabularyFile::new(vec![], regles, vec![], vec![]);
        let read = core::parse(core::to_json(&file).as_bytes()).unwrap();
        assert!(plan(&get_default_settings(), &[], read).is_err());
        assert_eq!(
            absolute("relatif.klythivocab").unwrap_err().code,
            ApiErrorCode::InvalidInput
        );
    }
}
