// Answers of the simulated backend, one per command, typed on src/bindings.ts.
// A screen that calls a command missing here fails loudly, naming it: add the
// command below (data in the file of its section, invented and neutral).
import type {
  AppSettings,
  BindingResponse,
  commands,
  MacPermission,
  OverlayPosition,
  OverlayStyle,
  ShortcutActivation,
} from "@/bindings";
import { emit } from "@tauri-apps/api/event";
import * as dictees from "./dictees";
import * as modes from "./modes";
import * as transcriptions from "./transcriptions";
import {
  modeleCourant,
  auxModels,
  engineState,
  knownPeople,
  localTextModels,
  choisirModele,
  marquerTelecharge,
  modelesSimules,
  oublierTelecharge,
  textModelStatus,
} from "./modeles";
import {
  importerRemplacementsSimule,
  klythiSettings,
  reglagesSimules,
  settings,
  summaryTemplates,
} from "./reglages";
import * as reunions from "./reunions";
import * as vocabulaire from "./vocabulaire";
import { accorder, lireAutorisations } from "./autorisations";
import { lireMiseAJour, rechercherMiseAJour } from "./misesAJour";
import {
  ajouterNote,
  hudState,
  notebook,
  transcriptionDirect,
  pastilleState,
  pasEncore,
} from "./fenetres";

export type Args = Record<string, unknown>;

type Commands = typeof commands;

/** What a command resolves to on the Rust side: `T` for a `Result<T, E>`. */
export type Payload<K extends keyof Commands> =
  Awaited<ReturnType<Commands[K]>> extends infer R
    ? R extends { status: "ok"; data: infer T }
      ? T
      : R
    : never;

/** One answer per command. Throw a string to simulate a Rust `Err`. */
export type CommandFixtures = {
  [K in keyof Commands]?: (args: Args) => Payload<K> | Promise<Payload<K>>;
};

const ok = () => null;

/** Rust's `settings-changed { setting }`, after the command answered. */
const annoncer = (setting: string) =>
  setTimeout(() => void emit("settings-changed", { setting }), 0);

/** A setter of Réglages: writes its argument `arg` into `champ`, as Rust does. */
const regler =
  <C extends keyof AppSettings>(champ: C, arg: string) =>
  (args: Args): null => {
    settings[champ] = args[arg] as AppSettings[C];
    return null;
  };

/** A device picker: "default" is stored as no choice, as in Rust. */
const appareil =
  (champ: "selected_microphone" | "selected_output_device") =>
  (args: Args): null => {
    const nom = args.deviceName as string;
    settings[champ] = nom === "default" ? null : nom;
    return null;
  };

/** `change_binding`: an empty shortcut is refused, any other one kept. */
const lier = (id: string, raccourci: string): BindingResponse => {
  if (!raccourci.trim()) throw "Binding cannot be empty";
  const actuel = settings.bindings?.[id];
  if (!actuel)
    return {
      success: false,
      binding: null,
      error: `Binding with id '${id}' not found in defaults`,
    };
  const binding = { ...actuel, current_binding: raccourci };
  settings.bindings = { ...settings.bindings, [id]: binding };
  return { success: true, binding, error: null };
};

export const commandFixtures: CommandFixtures = {
  // Boot
  getAppSettings: () => reglagesSimules(),
  getDefaultSettings: () => settings,
  getWindowsMicrophonePermissionStatus: () => {
    // `?micro=refuse`: the microphone is denied in the Windows privacy settings.
    const acces = location.search.includes("micro=refuse")
      ? "denied"
      : "allowed";
    return {
      supported: true,
      overall_access: acces,
      device_access: acces,
      app_access: acces,
      desktop_app_access: acces,
    };
  },
  getMacosPermissions: () => lireAutorisations(),
  requestMacosPermission: (args) => accorder(args.permission as MacPermission),
  openMacosPrivacySettings: (args) =>
    accorder(args.permission as MacPermission),
  getUpdateState: () => lireMiseAJour(),
  checkForUpdate: () => rechercherMiseAJour(),
  installUpdate: ok,
  sendTestNotification: ok,
  closeMainWindow: ok,
  initializeEnigo: ok,
  initializeShortcuts: ok,
  startHandyKeysRecording: ok,
  checkCustomSounds: () => ({ start: false, stop: false }),
  getActiveNotices: () => [],
  dismissNotice: () => undefined,
  getSecureInputStatus: () => ({
    enabled: false,
    sustained: false,
    culprit_pid: null,
    culprit_name: null,
    fallback_active: false,
    covered_bindings: [],
    degraded_bindings: [],
    uncovered_bindings: [],
    recorder_blocked: false,
  }),
  // Devices and models
  getAvailableMicrophones: () => [
    { index: "0", name: "Micro intégré", is_default: true },
  ],
  getAvailableOutputDevices: () => [
    { index: "0", name: "Haut-parleurs", is_default: true },
  ],
  getAvailableAccelerators: () => ({
    transcribe: ["auto", "cpu"],
    gpu_devices: [],
  }),
  getAvailableModels: () => modelesSimules(),
  getCurrentModel: () => modeleCourant(),
  downloadModel: (args) => {
    marquerTelecharge(args.modelId as string);
    return null;
  },
  cancelDownload: (args) => {
    oublierTelecharge(args.modelId as string);
    return null;
  },
  deleteModel: (args) => {
    oublierTelecharge(args.modelId as string);
    return null;
  },
  setActiveModel: (args) => {
    choisirModele(args.modelId as string);
    return null;
  },

  // Réglages et Modèles
  importReplacements: () => importerRemplacementsSimule(),
  exportReplacements: () => (settings.text_replacements ?? []).length,
  updateTextReplacements: (args) => {
    settings.text_replacements =
      args.replacements as typeof settings.text_replacements;
    return null;
  },
  updateCustomWords: (args) => {
    settings.custom_words = args.words as string[];
    return null;
  },
  updateHistoryLimit: (args) => {
    settings.history_limit = args.limit as number;
    return null;
  },
  updateRecordingRetentionPeriod: (args) => {
    settings.recording_retention_period =
      args.period as typeof settings.recording_retention_period;
    return null;
  },
  changeFillerWordRemovalEnabledSetting: (args) => {
    settings.filler_word_removal_enabled = args.enabled as boolean;
    return null;
  },
  changeAppLanguageSetting: (args) => {
    settings.app_language = args.language as string;
    const payload = { setting: "app_language", value: settings.app_language };
    setTimeout(() => void emit("settings-changed", payload), 0);
    return null;
  },
  changeShortcutActivationSetting: (args) => {
    settings.shortcut_activation = args.activation as ShortcutActivation;
    annoncer("shortcut_activation");
    return null;
  },
  // As Rust: the HUD and the panneau read the settings again.
  changeOverlayStyleSetting: (args) => {
    settings.overlay_style = args.style as OverlayStyle;
    annoncer("overlay_style");
    return null;
  },
  changeOverlayPositionSetting: (args) => {
    settings.overlay_position = args.position as OverlayPosition;
    annoncer("overlay_position");
    return null;
  },
  changeSelectedLanguageSetting: (args) => {
    settings.selected_language = args.language as string;
    annoncer("selected_language");
    return null;
  },
  changeShowWhatsNewOnUpdateSetting: (args) => {
    settings.show_whats_new_on_update = args.enabled as boolean;
    return null;
  },
  changeWhatsNewLastSeenVersionSetting: (args) => {
    settings.whats_new_last_seen_version = args.version as string;
    return null;
  },
  getKlythiSettings: () => klythiSettings,
  changeAirpodsModeSetting: regler("airpods_mode", "enabled"),
  changeAppendTrailingSpaceSetting: regler("append_trailing_space", "enabled"),
  changeAudioFeedbackSetting: regler("audio_feedback", "enabled"),
  changeAudioFeedbackVolumeSetting: regler("audio_feedback_volume", "volume"),
  changeAutoSubmitKeySetting: regler("auto_submit_key", "key"),
  changeAutoSubmitSetting: regler("auto_submit", "enabled"),
  changeAutostartSetting: regler("autostart_enabled", "enabled"),
  changeChineseScriptSetting: regler("chinese_script", "script"),
  changeClipboardHandlingSetting: regler("clipboard_handling", "handling"),
  changeDebugModeSetting: regler("debug_mode", "enabled"),
  changeExperimentalEnabledSetting: regler("experimental_enabled", "enabled"),
  changeExtraRecordingBufferSetting: regler("extra_recording_buffer_ms", "ms"),
  changeHoldThresholdMsSetting: regler("hold_threshold_ms", "ms"),
  changeLanguageDetectionSetting: regler("language_detection", "mode"),
  changeLanguageDetectionWindowSetting: regler(
    "language_detection_window_secs",
    "secs",
  ),
  changeLazyStreamCloseSetting: regler("lazy_stream_close", "enabled"),
  changeLongFormChunkingSetting: regler("long_form_chunking", "enabled"),
  changeMeetingNotesDirSetting: regler("meeting_notes_dir", "dir"),
  changeMeetingTemplateSetting: regler("meeting_template", "template"),
  changeMuteWhileRecordingSetting: regler("mute_while_recording", "enabled"),
  changePasteDelayAfterMsSetting: regler("paste_delay_after_ms", "ms"),
  changePasteDelayMsSetting: regler("paste_delay_ms", "ms"),
  changePasteMethodSetting: regler("paste_method", "method"),
  changeReliablePasteSetting: regler("reliable_paste", "enabled"),
  changeShowTrayIconSetting: regler("show_tray_icon", "enabled"),
  changeSoundThemeSetting: regler("sound_theme", "theme"),
  changeSpokenLanguagesSetting: regler("spoken_languages", "languages"),
  changeStartHiddenSetting: regler("start_hidden", "enabled"),
  changeThemeSetting: regler("theme", "theme"),
  changeTranscribeAcceleratorSetting: regler(
    "transcribe_accelerator",
    "accelerator",
  ),
  changeTranscribeGpuDevice: regler("transcribe_gpu_device", "device"),
  changeTranslateToEnglishSetting: regler("translate_to_english", "enabled"),
  changeTypingToolSetting: regler("typing_tool", "tool"),
  changeVadBackendSetting: regler("vad_backend", "backend"),
  changeVadEnabledSetting: regler("vad_enabled", "enabled"),
  changeWordCorrectionThresholdSetting: regler(
    "word_correction_threshold",
    "threshold",
  ),
  updateMicrophoneMode: regler("always_on_microphone", "alwaysOn"),
  setLogLevel: regler("log_level", "level"),
  setSelectedChannel: regler("selected_channel", "channel"),
  setClamshellMicrophone: regler("clamshell_microphone", "deviceName"),
  setSelectedMicrophone: appareil("selected_microphone"),
  setSelectedOutputDevice: appareil("selected_output_device"),
  changeBinding: (a) => lier(a.id as string, a.binding as string),
  resetBinding: (a) => {
    const id = a.id as string;
    return lier(id, settings.bindings?.[id]?.default_binding ?? "");
  },
  stopHandyKeysRecording: ok,
  playTestSound: () => undefined,
  isLaptop: () => true,
  // A short listen with Secure Input off: counts only, as in Rust.
  runKeyboardDiagnostic: () => ({
    secure_input_enabled: false,
    culprit_pid: null,
    culprit_name: null,
    key_down: 4,
    key_up: 4,
    flags_changed: 2,
    mouse: 0,
    duration_ms: 3000,
  }),
  rescanLocalModels: ok,
  openRecordingsFolder: ok,
  openMicrophonePrivacySettings: ok,

  // Vocabulaire
  getVocabulary: () => vocabulaire.lire(),
  setVocabulary: (args) => vocabulaire.ecrire(args.terms as never),
  addVocabularyTerm: (args) => vocabulaire.ajouter(args.term as never),
  tryVocabulary: (args) => vocabulaire.essayer(args.text as string),
  getVocabularyStatus: () => vocabulaire.etat(),
  listPacks: () => vocabulaire.packs(),
  setPackActive: (args) =>
    vocabulaire.activerPack(args.id as string, args.active as boolean),
  importPack: () => vocabulaire.importerPack(),
  removePack: (args) => vocabulaire.retirerPack(args.id as string),
  listPackCatalogue: () => vocabulaire.catalogueEnLigne(),
  downloadPack: (args) => vocabulaire.telechargerPack(args.id as string),
  exportVocabularyPack: () => vocabulaire.lire().length,
  exportVocabulary: () =>
    vocabulaire.exporterTout((settings.text_replacements ?? []).length),
  importVocabulary: () => vocabulaire.importerTout(),

  setKlythiSettings: (args) => {
    Object.assign(klythiSettings, args.settings);
    // Rust tells every window; the theme and the small windows listen.
    const settings = structuredClone(klythiSettings);
    setTimeout(() => void emit("klythi-settings-changed", { settings }), 0);
    return klythiSettings;
  },
  listSummaryTemplates: () => summaryTemplates,
  getTextModelStatus: () => ({
    ...textModelStatus,
    source: klythiSettings.text_model.source,
    ...(klythiSettings.text_model.source === "apple"
      ? { model: "Apple Intelligence" }
      : {}),
  }),
  listLocalTextModels: () => {
    // `?echec=modeles`: the catalog cannot be read.
    if (location.search.includes("echec=modeles"))
      throw { code: "io", message: "cannot read the models folder" };
    return localTextModels;
  },
  downloadTextModel: ok,
  cancelTextModelDownload: ok,
  deleteTextModel: ok,
  startTextServer: ok,
  stopTextServer: ok,
  textEngineLog: () =>
    "load_backend: loaded CPU backend from ggml-cpu-haswell.dll\nmain: exiting due to model loading error",
  downloadAuxModels: ok,
  cancelAuxModelsDownload: ok,
  deleteAuxModels: ok,
  forgetKnownPerson: ok,
  testTextModel: () => ({ answer: "Bonjour.", elapsed_ms: 840 }),
  listOllamaModels: () => ["gemma3:4b", "qwen3:8b"],
  getVoicesStatus: () => ({
    enabled: true,
    tool_found: true,
    models_ready: false,
  }),
  listAuxModels: () => auxModels,
  listKnownPeople: () => knownPeople,

  // Dictées
  listLibrary: (a) => transcriptions.listLibrary(a.query as never),
  listLibraryTags: () => transcriptions.listLibraryTags(),
  listTrashedProjects: () => [
    ...reunions.listerCorbeille(),
    ...transcriptions.listTrashedProjects(),
  ],
  restoreProject: (a) => {
    const id =
      reunions.restaurer(a.file as string) ??
      transcriptions.restoreProject(a.file as string);
    if (id === undefined)
      throw { code: "not_found", message: "Not in the trash" };
    return id;
  },
  purgeProject: (a) => {
    const fait =
      reunions.supprimerDeLaCorbeille(a.file as string) ??
      transcriptions.purgeProject(a.file as string);
    if (fait === undefined)
      throw { code: "not_found", message: "Not in the trash" };
    return null;
  },
  // A project of the Meetings fixtures answers from them, any other from the
  // Transcriptions fixtures: one entry per command, two sets of data.
  openProject: (a) =>
    reunions.connait(a.id as string)
      ? reunions.ouvrirProjet(a.id as string)
      : transcriptions.openProject(a.id as string),
  closeProject: (a) =>
    reunions.connait(a.id as string)
      ? null
      : transcriptions.closeProject(a.id as string),
  editProject: (a) => transcriptions.editProject(a.id as string, a.op as never),
  undoProject: (a) => transcriptions.undoProject(a.id as string),
  redoProject: (a) => transcriptions.redoProject(a.id as string),
  setProjectTags: (a) =>
    transcriptions.setProjectTags(a.id as string, a.tags as string[]),
  revealProjectSource: (a) =>
    reunions.connait(a.id as string)
      ? null
      : transcriptions.revealProjectSource(a.id as string),
  renameMeeting: (a) =>
    reunions.connait(a.id as string)
      ? reunions.renommer(a.id as string, a.title as string)
      : transcriptions.renameMeeting(a.id as string, a.title as string),
  deleteMeeting: (a) =>
    reunions.connait(a.id as string)
      ? reunions.supprimer(a.id as string)
      : transcriptions.deleteMeeting(a.id as string),
  queueFiles: (a) =>
    transcriptions.queueFiles(a.paths as string[], a.asTracks as boolean),
  listFileJobs: () => transcriptions.listFileJobs(),
  cancelFileJob: (a) => transcriptions.cancelFileJob(a.id as string),
  dismissFileJob: (a) => transcriptions.dismissFileJob(a.id as string),
  retryFileJob: (a) => transcriptions.retryFileJob(a.id as string),
  exportProjectText: (a) =>
    reunions.connait(a.id as string)
      ? reunions.texteExporte(a.id as string)
      : transcriptions.exportProjectText(
          a.id as string,
          a.format as never,
          a.options as never,
        ),
  exportProject: (a) =>
    reunions.connait(a.id as string)
      ? (a.path as string)
      : transcriptions.exportProject(
          a.id as string,
          a.format as never,
          a.path as string,
        ),
  exportProjectBeside: (a) =>
    transcriptions.exportProject(
      a.id as string,
      a.format as never,
      a.path as string,
    ),
  exportFileName: (a) =>
    reunions.connait(a.id as string)
      ? reunions.nomDeFichier(a.id as string, a.format as string)
      : transcriptions.exportFileName(
          a.id as string,
          a.format as never,
          a.withWords as boolean,
        ),
  listDictations: (a) => dictees.listDictations(a.query as never),
  getDictation: (a) => dictees.getDictation(a.id as number),
  trashDictations: (a) => dictees.trashDictations(a.ids as number[]),
  trashAllDictations: () => dictees.trashAllDictations(),
  restoreDictation: (a) => dictees.restoreDictation(a.id as number),
  purgeDictation: (a) => dictees.purgeDictation(a.id as number),
  emptyDictationTrash: () => dictees.emptyDictationTrash(),
  copyDictation: ok,
  reprocessDictation: (a) =>
    dictees.reprocessDictation(a.id as number, a.modeId as string),
  setDictationText: (a) =>
    dictees.setDictationText(a.id as number, a.text as string),
  exportDictations: ok,
  // Modes
  listModes: () => modes.listModes(),
  createMode: (a) => modes.createMode(a.draft as never),
  updateMode: (a) => modes.updateMode(a.mode as never),
  deleteMode: (a) => modes.deleteMode(a.id as string),
  reorderModes: (a) => modes.reorderModes(a.ids as string[]),
  setActiveMode: (a) => modes.setActiveMode(a.id as string),
  listRunningApps: () => modes.listRunningApps(),
  suspendAllBindings: ok,
  resumeAllBindings: ok,

  // Réunions
  getMeetingsState: () => reunions.meetingsState,
  listMeetings: (a) => reunions.listMeetings(a.query as string),
  setMeetingActionDone: (a) =>
    reunions.cocher(a.id as string, a.index as number, a.done as boolean),
  renameMeetingSpeaker: (a) =>
    reunions.renommerVoix(a.id as string, a.from as string, a.to as string),
  summarizeMeeting: (a) => reunions.resumer(a.id as string),
  titleMeeting: (a) => reunions.titrer(a.id as string),
  askMeeting: (a) => reunions.demander(a.id as string, a.question as string),
  askMeetings: (a) => reunions.demanderATous(a.question as string),
  listUnnamedVoices: (a) => reunions.voixSansNom(a.id as string),
  separateVoices: ok,
  openMeetingRecordingsFolder: ok,
  openLibraryFolder: ok,
  retryMeetingJob: ok,
  dismissMeetingJob: () => undefined,

  // Fenêtres (HUD, pastille, carnet, panneau)
  getHudState: hudState,
  getEngineState: engineState,
  getPastilleState: () => pastilleState,
  answerMeetingProposal: ({ answer }) =>
    answer === "never_for_app" ? pasEncore("answer_meeting_proposal")() : null,
  continueMeetingRecording: ok,
  stopMeetingRecording: ok,
  pauseMeetingRecording: ok,
  resumeMeetingRecording: ok,
  addMeetingMarker: () => ({ id: 9, position_ms: 767_000, text: null }),
  setPastilleCollapsed: ok,
  dismissPastille: ok,
  processMeetingJob: ok,
  pastilleDragEnded: () => ({ edge: "right", position: 0.3 }),
  setPastilleSize: ok,
  setPastilleDragging: ok,
  getPastilleLayout: () => ({ edge: "right", notch_width: null }),
  getMeetingNotebook: () => notebook,
  getMeetingTranscript: () => transcriptionDirect,
  getLiveTranscriptDefault: () => true,
  addMeetingNote: ({ text }) => ajouterNote(text),
  startMeeting: (a) => reunions.demarrer(a.request),
  openMainWindow: ok,
  openWindow: ok,
  closeWindow: ok,
  quitApp: ok,
};

/** Plugin commands, by their full name ("plugin:window|is_decorated"). */
export const pluginFixtures: Record<string, (args: Args) => unknown> = {
  "plugin:app|version": () => "0.10.2",
  "plugin:window|is_decorated": () => false,
  "plugin:window|is_maximized": () => false,
  "plugin:window|minimize": ok,
  "plugin:window|toggle_maximize": ok,
  "plugin:window|close": ok,
  // The zoom asked of the webview, on <html> for the tests to read.
  "plugin:webview|set_webview_zoom": (a) => {
    document.documentElement.dataset.zoom = String(a.value);
    return null;
  },
  // The system pickers: a fixed answer, `?dialogue=annule` for a cancelled one.
  "plugin:dialog|open": (a) =>
    location.search.includes("dialogue=annule")
      ? null
      : // The plugin answers one path to a single pick, a list to several.
        (a.options as { multiple?: boolean; directory?: boolean } | undefined)
            ?.multiple === false &&
          !(a.options as { directory?: boolean }).directory
        ? "/media/dictionnaire.csv"
        : ["/media/essai-un.m4a", "/media/essai-deux.wav"],
  "plugin:dialog|save": (a) =>
    location.search.includes("dialogue=annule")
      ? null
      : `/exports/${String(
          (a.options && (a.options as { defaultPath?: string }).defaultPath) ||
            "export.txt",
        )
          .split("/")
          .pop()}`,
  "plugin:macos-permissions|check_accessibility_permission": () => true,
  "plugin:macos-permissions|check_microphone_permission": () => true,
};
