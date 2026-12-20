//! The vocabulary: the terms Klythi must write as the user does (names,
//! acronyms, jargon). Their forms, in priority order, stay
//! `AppSettings::custom_words` (what Whisper hears, what summaries are told);
//! how each one may be heard (`aliases`) and its kind live in
//! `KlythiSettings::vocabulary`, for the terms that have any. Only
//! `set_vocabulary` writes either, so both always agree.

use klythi_core::vocabulary::{self as core, Term};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;

use super::settings::KlythiSettingsChanged;
use super::{ApiError, ApiErrorCode, ApiResult};
use crate::managers::model::ModelManager;
use crate::settings::{self, AppSettings};

/// Most terms in the list (the Mac's `Reglages.maximumVocabulaire`).
pub const MAX_TERMS: usize = 200;
/// Most pronunciations declared for one term.
pub const MAX_ALIASES: usize = 8;
/// Longest form or pronunciation, in characters.
const MAX_LEN: usize = 80;

/// What a term is, for the list's filters and labels. Changes nothing in the
/// correction.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum TermKind {
    #[default]
    Other,
    ProperName,
    Acronym,
    Place,
    Jargon,
}

/// One term: how it is written, how the engine may hear it ("figue ma" for
/// Figma, matched exactly), and its kind.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct VocabularyTerm {
    pub form: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub kind: TermKind,
}

impl VocabularyTerm {
    fn plain(form: &str) -> Self {
        Self {
            form: form.to_string(),
            aliases: Vec::new(),
            kind: TermKind::Other,
        }
    }

    fn has_details(&self) -> bool {
        !self.aliases.is_empty() || self.kind != TermKind::Other
    }
}

/// When the selected transcription model meets the terms.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum VocabularyHearing {
    /// The model is given the list while it listens (Whisper and a few
    /// others), and Klythi corrects what it still misspells.
    WhileListening,
    /// The model never sees the list: Klythi corrects its text right after.
    AfterOnly,
    /// No transcription model is chosen.
    NoModel,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct VocabularyStatus {
    pub hearing: VocabularyHearing,
    /// The selected model's id (`apple-speech` for macOS's own), if any.
    pub model_id: Option<String>,
    /// Its name as the catalog gives it.
    pub model_name: Option<String>,
}

/// A sentence as Klythi would write it, and the forms it put in.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct VocabularyTrial {
    pub text: String,
    pub corrected: Vec<String>,
}

/// Model families of transcribe-cpp 0.4.2 that take `Feature::Vocabulary`
/// (`src/arch/*/capabilities.cpp`). Granite takes it when its file says so.
const LISTENING_FAMILIES: [&str; 5] = [
    "whisper",
    "qwen3_asr",
    "funasr_nano",
    "moss",
    "granite_speech",
];

fn clean(text: &str) -> String {
    text.trim()
        .trim_matches('"')
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn same(a: &str, b: &str) -> bool {
    a.to_lowercase() == b.to_lowercase()
}

/// Trims every form and pronunciation, drops the empty ones, the second of
/// two forms equal but for case, and a pronunciation equal to its form or to
/// another one. `InvalidInput` past `MAX_TERMS`, `MAX_ALIASES` or `MAX_LEN`.
pub fn normalized(terms: Vec<VocabularyTerm>) -> ApiResult<Vec<VocabularyTerm>> {
    let mut list: Vec<VocabularyTerm> = Vec::new();
    for term in terms {
        let form = clean(&term.form);
        if form.is_empty() || list.iter().any(|t| same(&t.form, &form)) {
            continue;
        }
        let mut aliases: Vec<String> = Vec::new();
        for alias in term.aliases {
            let alias = clean(&alias);
            if !alias.is_empty() && !same(&alias, &form) && !aliases.iter().any(|a| same(a, &alias))
            {
                aliases.push(alias);
            }
        }
        if form.chars().count() > MAX_LEN || aliases.iter().any(|a| a.chars().count() > MAX_LEN) {
            return Err(invalid(format!(
                "A term or a pronunciation is longer than {MAX_LEN} characters"
            )));
        }
        if aliases.len() > MAX_ALIASES {
            return Err(invalid(format!(
                "{} pronunciations for one term, {MAX_ALIASES} at most",
                aliases.len()
            )));
        }
        list.push(VocabularyTerm {
            form,
            aliases,
            kind: term.kind,
        });
    }
    if list.len() > MAX_TERMS {
        return Err(invalid(format!(
            "{} terms, {MAX_TERMS} at most: nothing is saved",
            list.len()
        )));
    }
    Ok(list)
}

fn invalid(message: impl Into<String>) -> ApiError {
    ApiError::new(ApiErrorCode::InvalidInput, message)
}

/// The list as the settings hold it: every custom word, in order, with the
/// details stored for it.
pub fn terms_of(settings: &AppSettings) -> Vec<VocabularyTerm> {
    settings
        .custom_words
        .iter()
        .map(|form| {
            settings
                .klythi
                .vocabulary
                .iter()
                .find(|t| same(&t.form, form))
                .map(|t| VocabularyTerm {
                    form: form.clone(),
                    ..t.clone()
                })
                .unwrap_or_else(|| VocabularyTerm::plain(form))
        })
        .collect()
}

/// The terms for `klythi_core::vocabulary`, with their pronunciations: the
/// person's own, then the ones Klythi knows by itself (its name), then
/// those of the active packs.
pub fn correction_terms(settings: &AppSettings) -> Vec<Term> {
    let mut terms: Vec<Term> = terms_of(settings)
        .into_iter()
        .map(|t| Term {
            form: t.form,
            aliases: t.aliases,
            exact: false,
        })
        .collect();
    terms.extend(built_in_terms(settings));
    for t in super::packs::active_terms(settings) {
        if !terms.iter().any(|known| same(&known.form, &t.form)) {
            terms.push(t);
        }
    }
    terms
}

/// The terms every vocabulary holds without the person adding them
/// (`klythi_core::vocabulary::built_in`), unless they wrote one themselves,
/// in which case theirs wins.
pub fn built_in_terms(settings: &AppSettings) -> Vec<Term> {
    core::built_in()
        .into_iter()
        .filter(|t| !settings.custom_words.iter().any(|w| same(w, &t.form)))
        .collect()
}

/// The forms a model that takes a list hears, in priority order: the
/// person's own first, then Klythi's name, then the active packs' (the
/// model drops the end of a list past its budget).
pub fn listening_forms(settings: &AppSettings) -> Vec<String> {
    let mut forms = settings.custom_words.clone();
    forms.extend(built_in_terms(settings).into_iter().map(|t| t.form));
    for t in super::packs::active_terms(settings) {
        if !forms.iter().any(|f| same(f, &t.form)) {
            forms.push(t.form);
        }
    }
    forms
}

/// Writes `terms` into `settings`: the forms as the custom words, the
/// details of the terms that have any.
pub(super) fn store(settings: &mut AppSettings, terms: &[VocabularyTerm]) {
    settings.custom_words = terms.iter().map(|t| t.form.clone()).collect();
    settings.klythi.vocabulary = terms.iter().filter(|t| t.has_details()).cloned().collect();
}

fn hearing_of(family: Option<&str>) -> VocabularyHearing {
    match family {
        Some(f) if LISTENING_FAMILIES.contains(&f) => VocabularyHearing::WhileListening,
        _ => VocabularyHearing::AfterOnly,
    }
}

/// The vocabulary, in priority order.
#[tauri::command]
#[specta::specta]
pub fn get_vocabulary(app: AppHandle) -> ApiResult<Vec<VocabularyTerm>> {
    Ok(terms_of(&settings::get_settings(&app)))
}

/// Replaces the vocabulary with `terms` (see `normalized`) and returns it as
/// kept. `InvalidInput` past 200 terms, 8 pronunciations or 80 characters:
/// nothing is saved then. Emits `KlythiSettingsChanged`.
#[tauri::command]
#[specta::specta]
pub fn set_vocabulary(
    app: AppHandle,
    terms: Vec<VocabularyTerm>,
) -> ApiResult<Vec<VocabularyTerm>> {
    let terms = normalized(terms)?;
    let _write = settings::write_lock();
    let mut current = settings::get_settings(&app);
    store(&mut current, &terms);
    let klythi = current.klythi.clone();
    settings::write_settings(&app, current);
    if let Err(e) = (KlythiSettingsChanged { settings: klythi }).emit(&app) {
        log::warn!("Failed to emit KlythiSettingsChanged: {e}");
    }
    Ok(terms)
}

/// The list with `term` in it: its pronunciations and kind join a term of
/// the same form (case aside), or it comes first, as the most recent.
fn with_term(mut list: Vec<VocabularyTerm>, term: VocabularyTerm) -> Vec<VocabularyTerm> {
    match list.iter_mut().find(|t| same(&t.form, &term.form)) {
        Some(known) => {
            known.aliases.extend(term.aliases);
            if known.kind == TermKind::Other {
                known.kind = term.kind;
            }
        }
        None => list.insert(0, term),
    }
    list
}

/// Adds one term, or its pronunciations to the term of the same form (from a
/// word picked in a dictation or a transcript). Returns the list as kept.
/// Same errors and event as `set_vocabulary`.
#[tauri::command]
#[specta::specta]
pub fn add_vocabulary_term(app: AppHandle, term: VocabularyTerm) -> ApiResult<Vec<VocabularyTerm>> {
    if clean(&term.form).is_empty() {
        return Err(invalid("A term needs a written form"));
    }
    let list = with_term(terms_of(&settings::get_settings(&app)), term);
    set_vocabulary(app, list)
}

/// `text` as Klythi would write it after a model that never heard the list,
/// for the "try a sentence" box. Nothing is saved or logged.
#[tauri::command]
#[specta::specta]
pub fn try_vocabulary(app: AppHandle, text: String) -> ApiResult<VocabularyTrial> {
    let terms = correction_terms(&settings::get_settings(&app));
    let done = core::correct(&text, &terms);
    let mut corrected: Vec<String> = Vec::new();
    for i in done.hits {
        if let Some(t) = terms.get(i) {
            if !corrected.contains(&t.form) {
                corrected.push(t.form.clone());
            }
        }
    }
    Ok(VocabularyTrial {
        text: done.text,
        corrected,
    })
}

/// Whether the selected model hears the list while it listens, or only gets
/// corrected after.
#[tauri::command]
#[specta::specta]
pub fn get_vocabulary_status(app: AppHandle) -> ApiResult<VocabularyStatus> {
    let selected = settings::get_settings(&app).selected_model;
    if selected.is_empty() {
        return Ok(VocabularyStatus {
            hearing: VocabularyHearing::NoModel,
            model_id: None,
            model_name: None,
        });
    }
    let info = app
        .try_state::<std::sync::Arc<ModelManager>>()
        .and_then(|m| m.get_model_info(&selected));
    // A model the catalog doesn't list in GGML `.bin` is one of Handy's
    // Whisper files.
    let family = crate::catalog::family_of(&selected).or_else(|| {
        info.as_ref()
            .filter(|m| m.filename.ends_with(".bin"))
            .map(|_| "whisper")
    });
    Ok(VocabularyStatus {
        hearing: hearing_of(family),
        model_id: Some(selected),
        model_name: info.map(|m| m.name),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::get_default_settings;

    fn term(form: &str, aliases: &[&str], kind: TermKind) -> VocabularyTerm {
        VocabularyTerm {
            form: form.into(),
            aliases: aliases.iter().map(|a| a.to_string()).collect(),
            kind,
        }
    }

    #[test]
    fn the_list_is_cleaned_before_it_is_kept() {
        let list = normalized(vec![
            term(
                "  Klythi ",
                &["clitie", " Clitie", "klythi", ""],
                TermKind::ProperName,
            ),
            term("klythi", &[], TermKind::Other),
            term("\"RGAA\"", &["R  G A A"], TermKind::Acronym),
            term("   ", &["rien"], TermKind::Other),
        ])
        .unwrap();
        assert_eq!(
            list,
            [
                term("Klythi", &["clitie"], TermKind::ProperName),
                term("RGAA", &["R G A A"], TermKind::Acronym),
            ]
        );
    }

    #[test]
    fn a_list_past_the_limits_is_refused() {
        let many: Vec<_> = (0..=MAX_TERMS)
            .map(|i| term(&format!("terme{i}"), &[], TermKind::Other))
            .collect();
        assert_eq!(
            normalized(many).unwrap_err().code,
            ApiErrorCode::InvalidInput
        );
        let aliases: Vec<String> = (0..=MAX_ALIASES).map(|i| format!("a{i}")).collect();
        let aliases: Vec<&str> = aliases.iter().map(String::as_str).collect();
        assert!(normalized(vec![term("Terme", &aliases, TermKind::Other)]).is_err());
    }

    #[test]
    fn the_forms_stay_the_custom_words_and_the_details_follow_them() {
        let mut settings = get_default_settings();
        let terms = vec![
            term("Lefèvre", &["lefebvre"], TermKind::ProperName),
            term("Kubernetes", &[], TermKind::Other),
        ];
        store(&mut settings, &terms);
        assert_eq!(settings.custom_words, ["Lefèvre", "Kubernetes"]);
        assert_eq!(settings.klythi.vocabulary.len(), 1);
        assert_eq!(terms_of(&settings), terms);

        // A list written by the old command keeps the details of the forms
        // it still holds, and loses the others.
        settings.custom_words = vec!["kubernetes".into(), "Figma".into()];
        assert_eq!(
            terms_of(&settings),
            [
                term("kubernetes", &[], TermKind::Other),
                term("Figma", &[], TermKind::Other)
            ]
        );
        let correction = correction_terms(&settings);
        assert_eq!(correction[1], Term::new("Figma"));
    }

    #[test]
    fn klythi_hears_its_name_without_being_told() {
        let mut settings = get_default_settings();
        assert!(terms_of(&settings).is_empty());
        assert_eq!(listening_forms(&settings), ["Klythi"]);
        assert_eq!(correction_terms(&settings)[0].form, "Klythi");

        // A person who wrote it, aliases and all, keeps their own entry.
        settings.custom_words = vec!["Lefèvre".into(), "klythi".into()];
        assert_eq!(listening_forms(&settings), ["Lefèvre", "klythi"]);
        let correction = correction_terms(&settings);
        assert_eq!(correction.len(), 2);
        assert_eq!(correction[1].form, "klythi");
    }

    #[test]
    fn an_added_term_joins_its_namesake_or_comes_first() {
        let list = vec![term("Lefèvre", &["lefebvre"], TermKind::Other)];
        let list = with_term(list, term("lefèvre", &["le fèvre"], TermKind::ProperName));
        assert_eq!(
            list,
            [term(
                "Lefèvre",
                &["lefebvre", "le fèvre"],
                TermKind::ProperName
            )]
        );
        let list = with_term(list, term("Supabase", &["sous pas base"], TermKind::Other));
        assert_eq!(list[0].form, "Supabase");
        assert_eq!(list.len(), 2);
    }

    #[test]
    fn only_some_families_hear_the_list() {
        assert_eq!(
            hearing_of(Some("whisper")),
            VocabularyHearing::WhileListening
        );
        assert_eq!(hearing_of(Some("parakeet")), VocabularyHearing::AfterOnly);
        assert_eq!(hearing_of(None), VocabularyHearing::AfterOnly);
    }
}
