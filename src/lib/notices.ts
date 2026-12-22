import type { TFunction } from "i18next";
import { platform } from "@tauri-apps/plugin-os";
import { commands, type NoticeCode } from "@/bindings";
import type { Rubrique } from "@/app/navigation";

interface NoticeDisplay {
  title: string;
  // Without one, the Live overlay shows the notice's detail instead.
  explanation?: (t: TFunction) => string;
  /** The section where the user can fix it: the notice links to it. */
  rubrique?: Rubrique;
  element?: string;
  /**
   * A command that settles it, when it isn't a section (audit ET7): the
   * system's privacy settings, the library's folder.
   */
  commande?: { libelle: string; executer: () => Promise<unknown> };
  /** The detail is for the user (file names), not a raw error: shown plain. */
  detailLisible?: boolean;
}

/** The system's microphone privacy settings, wherever they are. */
const confidentialiteMicro = () =>
  platform() === "macos"
    ? commands.openMacosPrivacySettings("microphone")
    : commands.openMicrophonePrivacySettings();

// See "Error notices" in AGENTS.md for how to add a code.
const NOTICE_DISPLAY: Record<NoticeCode, NoticeDisplay> = {
  TranscriptionFailed: {
    title: "errors.transcriptionFailedTitle",
    explanation: (t) => t("errors.transcriptionFailed"),
    rubrique: "modeles",
  },
  PasteFailed: {
    title: "errors.pasteFailedTitle",
    explanation: (t) => t("errors.pasteFailed"),
    rubrique: "dictees",
  },
  PasteBlockedElevated: {
    title: "errors.pasteBlockedElevatedTitle",
    explanation: (t) => t("errors.pasteBlockedElevated"),
    rubrique: "dictees",
  },
  NoMicrophone: {
    title: "errors.noInputDeviceTitle",
    explanation: (t) => t("errors.noInputDevice"),
    rubrique: "reglages",
  },
  MicrophoneSilent: {
    title: "errors.microphoneSilentTitle",
    explanation: (t) => t("errors.microphoneSilent"),
    rubrique: "reglages",
  },
  MicPermissionDenied: {
    title: "errors.micPermissionDeniedTitle",
    explanation: (t) =>
      t(`errors.micPermissionDenied.${platform()}`, {
        defaultValue: t("errors.micPermissionDenied.generic"),
      }),
    commande: {
      libelle: "errors.ouvrirConfidentialite",
      executer: confidentialiteMicro,
    },
  },
  RecordingFailed: {
    title: "errors.recordingFailedTitle",
    explanation: (t) => t("errors.recordingFailed"),
    rubrique: "reglages",
  },
  ModelLoadFailed: {
    title: "errors.modelLoadFailedTitle",
    explanation: (t) => t("errors.modelLoadFailed"),
    rubrique: "modeles",
  },
  NoModelSelected: {
    title: "errors.noModelSelectedTitle",
    explanation: (t) => t("errors.noModelSelected"),
    rubrique: "modeles",
  },
  PostProcessFailed: {
    title: "errors.postProcessFailedTitle",
    explanation: (t) => t("errors.postProcessFailed"),
    element: "texte",
    rubrique: "modeles",
  },
  InstructionNotApplied: {
    title: "errors.instructionNotAppliedTitle",
    explanation: (t) => t("errors.instructionNotApplied"),
    element: "texte",
    rubrique: "modeles",
  },
  SelectionTooLong: {
    title: "errors.selectionTooLongTitle",
    explanation: (t) => t("errors.selectionTooLong"),
  },
  FileTranscriptionFailed: {
    title: "errors.fileTranscriptionFailedTitle",
    explanation: (t) => t("errors.fileTranscriptionFailed"),
    rubrique: "transcriptions",
    detailLisible: true,
  },
  LibraryUnreadable: {
    title: "errors.libraryUnreadableTitle",
    explanation: (t) => t("errors.libraryUnreadable"),
    commande: {
      libelle: "errors.afficherDossier",
      executer: () => commands.openLibraryFolder(),
    },
    detailLisible: true,
  },
  SettingsRestored: {
    title: "errors.settingsRestoredTitle",
    explanation: (t) => t("errors.settingsRestored"),
  },
  SettingsReset: {
    title: "errors.settingsResetTitle",
    explanation: (t) => t("errors.settingsReset"),
  },
  SettingsLocked: {
    title: "errors.settingsLockedTitle",
    explanation: (t) => t("errors.settingsLocked"),
  },
  HistoryReset: {
    title: "errors.historyResetTitle",
    explanation: (t) => t("errors.historyReset"),
  },
  HistoryUnavailable: {
    title: "errors.historyUnavailableTitle",
    explanation: (t) => t("errors.historyUnavailable"),
  },
  MeetingDiskFull: {
    title: "errors.meetingDiskFullTitle",
    explanation: (t) => t("errors.meetingDiskFull"),
    rubrique: "reunions",
  },
};

export const noticeDisplay = (code: NoticeCode) => NOTICE_DISPLAY[code];
