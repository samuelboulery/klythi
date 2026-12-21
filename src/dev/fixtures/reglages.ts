import type {
  AppSettings,
  KlythiSettings,
  ReplacementsImport,
  ShortcutBinding,
  SummaryTemplate,
  ColorTheme,
} from "@/bindings";

const binding = (
  id: string,
  name: string,
  current: string,
): ShortcutBinding => ({
  id,
  name,
  description: "",
  default_binding: current,
  current_binding: current,
});

/** A user who finished onboarding, on Windows, with a downloaded model. */
export const settings: AppSettings = {
  onboarding_completed: true,
  selected_model: "canary-1b-v2",
  selected_language: "fr",
  spoken_languages: ["fr", "en"],
  // `?langue=en` shows the interface in English, as on a Mac set to English.
  app_language: new URLSearchParams(location.search).get("langue") ?? "fr",
  bindings: {
    // Each system's own default: Control+Option+Space on the Mac (`?plateforme=macos`).
    transcribe: binding(
      "transcribe",
      "Dictée",
      new URLSearchParams(location.search).get("plateforme") === "macos"
        ? "ctrl+option+space"
        : "ctrl+space",
    ),
    cancel: binding("cancel", "Annuler", "escape"),
  },
  shortcut_activation: "hold_or_toggle",
  audio_feedback: true,
  audio_feedback_volume: 0.5,
  sound_theme: "marimba",
  start_hidden: false,
  autostart_enabled: false,
  always_on_microphone: false,
  selected_microphone: null,
  selected_output_device: null,
  translate_to_english: false,
  overlay_position: "bottom",
  debug_mode: false,
  log_level: "info",
  custom_words: [],
  text_replacements: [],
  model_unload_timeout: "min_5",
  history_limit: 200,
  recording_retention_period: "preserve_limit",
  paste_method: "ctrl_v",
  clipboard_handling: "dont_modify",
  auto_submit: false,
  mute_while_recording: false,
  append_trailing_space: true,
  experimental_enabled: false,
};

/** klythi's own settings, as a Windows user who changed nothing. */
export const klythiSettings: KlythiSettings = {
  modes: [],
  active_mode_id: null,
  dictation: {
    next_mode_shortcut: "ctrl+alt+s",
    keep_history: true,
    history_days: 0,
    trash_days: 30,
  },
  meeting: {
    detect_calls: false,
    process_after_stop: true,
    live_transcript: null,
    pastille_dock: { edge: "right", position: 0.3 },
    recognize_voices: true,
    summary_instructions: "",
    always_record_apps: [],
    never_record_apps: [],
    app_names: {},
    marker_shortcut: "ctrl+alt+m",
    notebook_shortcut: "ctrl+alt+n",
  },
  text_model: {
    source: "local",
    local_model: "gemma-4-E2B-it-Q4_0.gguf",
    ollama_url: "http://127.0.0.1:11434",
    ollama_model: "",
  },
  files: {
    language: null,
    auto_cleanup: false,
    auto_export: false,
    auto_export_formats: ["txt"],
    auto_export_dir: null,
    export_options: {
      timestamps: false,
      end_time: false,
      milliseconds: false,
      chars_per_line: 0,
      multiple_lines: true,
      template: "[{debut}] {texte}",
      favorites_only: false,
      with_words: false,
    },
  },
  // `?theme=nuit` opens the simulator on a theme.
  theme:
    (new URLSearchParams(location.search).get("theme") as ColorTheme | null) ??
    "obsidienne",
  zoom: 100,
  updates: { auto_check: true },
  notifications: { updates: true, meetings: true, files: true },
  vocabulary: [],
  vocabulary_packs: [],
  close_explained: false,
  command_line_control: false,
};

export const summaryTemplates: SummaryTemplate[] = [
  { id: "decisions", name: "Compte rendu et actions", parts: [] },
  { id: "general", name: "Résumé court", parts: [] },
  { id: "equipe", name: "Point d'équipe", parts: [] },
  { id: "perso", name: "Instructions à moi", parts: [] },
];

/**
 * The settings, or those of a first launch with `?accueil`. `?nouveautes`:
 * an update was just installed, its news not read yet.
 */
export const reglagesSimules = (): AppSettings => {
  const recherche = typeof location === "undefined" ? "" : location.search;
  if (recherche.includes("nouveautes")) {
    settings.show_whats_new_on_update = true;
    settings.whats_new_last_seen_version = "1.0.0";
  }
  return recherche.includes("accueil")
    ? { ...settings, onboarding_completed: false }
    : { ...settings };
};

/** A simulated import: two neutral rules join the list, one line is left out. */
export const importerRemplacementsSimule = (): ReplacementsImport => {
  settings.text_replacements = [
    ...(settings.text_replacements ?? []),
    { from: "alpha", to: "Alpha" },
    { from: "beta", to: "Beta" },
  ];
  return { added: 2, ignored: 1 };
};
