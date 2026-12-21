//! klythi's own settings: the field `klythi` of `AppSettings`, read and
//! written as a whole by `api::settings`. Every field has a default, so a
//! store written by an older build still loads. Defaults follow the Mac
//! (`Reglages.swift`, `VueReglages.swift`, `Reunion.swift`, `ModeleTexte.swift`,
//! `FinTranscription.swift`). What Handy already holds (language, key, paste,
//! sounds, microphone, filler words, replacements, vocabulary, HUD style and
//! position, history limit, audio retention, meeting template, notes folder,
//! auto summary) stays in `AppSettings` with its commands.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::api::export::{ExportFormat, ExportOptions};
use crate::api::modes::{default_modes, Mode};
use crate::api::recording::PastilleDock;
use crate::api::text_model::{TextModelSource, DEFAULT_LOCAL_MODEL, OLLAMA_DEFAULT_URL};
use crate::api::vocabulary::VocabularyTerm;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, Type)]
#[serde(default)]
pub struct KlythiSettings {
    /// The dictation modes, in order (`api::modes`). Never empty once
    /// validated.
    pub modes: Vec<Mode>,
    /// The mode chosen by hand. `None`: the first of the list.
    pub active_mode_id: Option<String>,
    pub dictation: DictationSettings,
    pub meeting: MeetingSettings,
    pub text_model: TextModelSettings,
    pub files: FileSettings,
    /// The color theme of every window (`src/styles/tokens.css`).
    pub theme: ColorTheme,
    /// Zoom of the main window, in percent: the text size macOS does not
    /// pass on to the webview (audit A11Y-03). Kept within `ZOOM_RANGE`.
    pub zoom: u16,
    pub updates: UpdateSettings,
    /// What Klythi announces in the system's notification centre
    /// (`system_notifications.rs`).
    pub notifications: NotificationSettings,
    /// How the terms of the vocabulary may be heard, and their kind, for the
    /// terms that have any (`api::vocabulary`). Written by `set_vocabulary`
    /// only; `set_klythi_settings` keeps what is stored.
    pub vocabulary: Vec<VocabularyTerm>,
    /// Ids of the vocabulary packs turned on (`api::packs`). Written by
    /// `set_pack_active` and `import_pack` only.
    pub vocabulary_packs: Vec<String>,
    /// The user was told, at their first close of the main window, that
    /// Klythi keeps running. Written by `api::windows::close_main_window`
    /// only; `set_klythi_settings` keeps what is stored.
    pub close_explained: bool,
    /// Let another program start or stop a dictation, by
    /// `--toggle-transcription` or SIGUSR2 (`signal_handle`). Off by default
    /// on macOS: a program refused the microphone would record with
    /// Klythi's. Elsewhere it is always allowed, and `--cancel` everywhere.
    pub command_line_control: bool,
}

/// A color theme: only the color tokens change, never the interface.
/// `Systeme` follows the OS, Obsidienne when dark and Porcelaine when light.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum ColorTheme {
    Systeme,
    #[default]
    Obsidienne,
    Nuit,
    Ardoise,
    Aubergine,
    Lagune,
    Porcelaine,
    Sauge,
    Glycine,
    Lin,
    Brume,
    ContrasteSombre,
    ContrasteClair,
}

/// The zooms the main window accepts, in percent.
pub const ZOOM_RANGE: std::ops::RangeInclusive<u16> = 80..=200;

impl Default for KlythiSettings {
    fn default() -> Self {
        Self {
            modes: default_modes(),
            active_mode_id: None,
            dictation: DictationSettings::default(),
            meeting: MeetingSettings::default(),
            text_model: TextModelSettings::default(),
            files: FileSettings::default(),
            theme: ColorTheme::default(),
            zoom: 100,
            updates: UpdateSettings::default(),
            notifications: NotificationSettings::default(),
            vocabulary: Vec::new(),
            vocabulary_packs: Vec::new(),
            close_explained: false,
            command_line_control: false,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(default)]
pub struct DictationSettings {
    /// Global shortcut of `api::modes::next_mode`, in Handy's binding format.
    /// `None`: none (the Mac's `combinaisonMode`).
    pub next_mode_shortcut: Option<String>,
    /// Write each dictation to the history (the Mac's `historiqueActif`).
    pub keep_history: bool,
    /// Entries older than this many days go to the trash; 0: never. At most
    /// 3650.
    pub history_days: u32,
    /// Days an entry stays in the trash, 1 to 365.
    pub trash_days: u32,
}

impl Default for DictationSettings {
    fn default() -> Self {
        Self {
            next_mode_shortcut: None,
            keep_history: true,
            history_days: 0,
            trash_days: 30,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, Type)]
#[serde(default)]
pub struct MeetingSettings {
    /// Propose a recording when a call app takes the microphone (the Mac's
    /// `detecterReunions`).
    pub detect_calls: bool,
    /// Transcribe and summarize as soon as the recording stops (the Mac's
    /// `enchainerArret`). Off: the pastille offers "Transcrire".
    pub process_after_stop: bool,
    /// Write what is said in the carnet while the meeting records (the
    /// Mac's `enregistrementDirect`, there off by default and for the
    /// others only). A preview: the meeting is transcribed again after the
    /// stop, so it doubles the work. `None`: nobody chose, on with a model
    /// that keeps up only (`meetings::direct::on_by_default`).
    pub live_transcript: Option<bool>,
    /// Where the pastille sits, kept from its last drop.
    pub pastille_dock: PastilleDock,
    /// Give a known person's name to a voice that matches (the Mac's
    /// `reconnaitreVoix`).
    pub recognize_voices: bool,
    /// Instructions of the `perso` template, at most
    /// `api::voices::SUMMARY_INSTRUCTIONS_CHARS` (the Mac's
    /// `consigneCompteRendu`).
    pub summary_instructions: String,
    /// `AppRef::id` of the apps whose calls are recorded without asking.
    pub always_record_apps: Vec<String>,
    /// `AppRef::id` of the apps never proposed.
    pub never_record_apps: Vec<String>,
    /// Displayed name of each app of the two lists above, by `AppRef::id`
    /// ("teams.exe" → "Microsoft Teams"), for the settings. Kept as the
    /// proposal named it; an id without a name shows as it is.
    pub app_names: BTreeMap<String, String>,
    /// Shortcuts active while recording only: Ctrl+Alt+M and Ctrl+Alt+N
    /// (Control+Option on macOS). Not Alt alone: Alt+N opens Word's Insert
    /// tab, Option+N types the tilde on a French Mac keyboard.
    pub marker_shortcut: Option<String>,
    pub notebook_shortcut: Option<String>,
}

impl MeetingSettings {
    /// Keeps the name of an app of the lists.
    pub fn remember_app_name(&mut self, id: &str, name: &str) {
        let name = name.trim();
        if !name.is_empty() && name != id {
            self.app_names.insert(id.to_string(), name.to_string());
        }
        self.forget_unlisted_app_names();
    }

    /// Forgets the names of the apps no list holds any more.
    pub fn forget_unlisted_app_names(&mut self) {
        let (always, never) = (&self.always_record_apps, &self.never_record_apps);
        self.app_names
            .retain(|id, _| always.contains(id) || never.contains(id));
    }
}

/// The Alt key in Handy's binding format.
#[cfg(target_os = "macos")]
const ALT: &str = "option";
#[cfg(not(target_os = "macos"))]
const ALT: &str = "alt";

impl Default for MeetingSettings {
    fn default() -> Self {
        Self {
            detect_calls: false,
            process_after_stop: true,
            live_transcript: None,
            pastille_dock: PastilleDock::default(),
            recognize_voices: true,
            summary_instructions: String::new(),
            always_record_apps: Vec::new(),
            never_record_apps: Vec::new(),
            app_names: BTreeMap::new(),
            marker_shortcut: Some(format!("ctrl+{ALT}+m")),
            notebook_shortcut: Some(format!("ctrl+{ALT}+n")),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(default)]
pub struct TextModelSettings {
    /// The Mac defaults to Apple Intelligence, which klythi does not have.
    pub source: TextModelSource,
    /// A file name of `LOCAL_CATALOG`, or the absolute path of a `.gguf`.
    pub local_model: String,
    pub ollama_url: String,
    /// Empty: none chosen (the first listed is taken on the Models screen).
    pub ollama_model: String,
}

impl Default for TextModelSettings {
    fn default() -> Self {
        Self {
            source: TextModelSource::Local,
            local_model: DEFAULT_LOCAL_MODEL.to_string(),
            ollama_url: OLLAMA_DEFAULT_URL.to_string(),
            ollama_model: String::new(),
        }
    }
}

/// Updates (`api::updates`), macOS only: Windows updates through the
/// Microsoft Store and ignores this.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(default)]
pub struct UpdateSettings {
    /// Ask GitHub for a newer version at launch and every few hours. The
    /// request carries no data of the user's; off, the check is by hand only.
    pub auto_check: bool,
}

impl Default for UpdateSettings {
    fn default() -> Self {
        Self { auto_check: true }
    }
}

/// System notifications (`system_notifications.rs`), each shown only while
/// Klythi's window is not in front: there the screen already says it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(default)]
pub struct NotificationSettings {
    /// A newer version found by the automatic check (macOS), once per version.
    pub updates: bool,
    /// A meeting transcribed and summarized, or one that failed.
    pub meetings: bool,
    /// A file of Transcriptions done, or one that failed.
    pub files: bool,
}

impl Default for NotificationSettings {
    fn default() -> Self {
        Self {
            updates: true,
            meetings: true,
            files: true,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(default)]
pub struct FileSettings {
    /// Language of transcribed files and meetings; `None`: the dictation's
    /// (`AppSettings::selected_language`), as the Mac's `langueFichiers`.
    pub language: Option<String>,
    /// Merge repeated segments after each transcription (`nettoyerAuto`).
    pub auto_cleanup: bool,
    /// Export each finished file in `auto_export_formats` (`exportAuto`).
    pub auto_export: bool,
    pub auto_export_formats: Vec<ExportFormat>,
    /// `None`: next to the media.
    pub auto_export_dir: Option<String>,
    /// The layout of every export, as the Mac keeps it.
    pub export_options: ExportOptions,
}

impl Default for FileSettings {
    fn default() -> Self {
        Self {
            language: None,
            auto_cleanup: false,
            auto_export: false,
            auto_export_formats: vec![ExportFormat::Txt],
            auto_export_dir: None,
            export_options: ExportOptions::default(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_store_without_klythi_fields_takes_the_defaults_of_the_mac() {
        let settings: KlythiSettings =
            serde_json::from_str(r#"{"meeting":{"detect_calls":true}}"#).unwrap();
        assert!(settings.meeting.detect_calls);
        assert!(settings.meeting.process_after_stop && settings.meeting.recognize_voices);
        assert_eq!(settings.modes.len(), 6);
        assert_eq!(settings.dictation.trash_days, 30);
        assert_eq!(settings.text_model.ollama_url, "http://127.0.0.1:11434");
        assert_eq!(settings.files.auto_export_formats, vec![ExportFormat::Txt]);
        assert_eq!(settings.theme, ColorTheme::Obsidienne);
        assert_eq!(settings.zoom, 100);
    }

    #[test]
    fn an_app_name_is_kept_while_a_list_holds_it() {
        let mut meeting = MeetingSettings {
            always_record_apps: vec!["teams.exe".into()],
            ..MeetingSettings::default()
        };
        meeting.remember_app_name("teams.exe", " Microsoft Teams ");
        meeting.remember_app_name("teams.exe", "teams.exe");
        assert_eq!(meeting.app_names["teams.exe"], "Microsoft Teams");
        meeting.always_record_apps.clear();
        meeting.never_record_apps = vec!["zoom.exe".into()];
        meeting.remember_app_name("zoom.exe", "Zoom");
        assert_eq!(meeting.app_names.len(), 1);
        assert_eq!(meeting.app_names["zoom.exe"], "Zoom");
    }

    #[test]
    fn a_theme_is_kept_by_its_kebab_case_name() {
        let settings: KlythiSettings =
            serde_json::from_str(r#"{"theme":"contraste-sombre"}"#).unwrap();
        assert_eq!(settings.theme, ColorTheme::ContrasteSombre);
    }
}
