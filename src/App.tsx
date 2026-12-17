import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import "./App.css";
import { Autorisations } from "./app/Autorisations";
import { Bienvenue, bienvenueVue } from "./app/Bienvenue";
import { PremierModele, premierModeleDemande } from "./app/PremierModele";
import { useNouveautesPremierLancement } from "./app/useNouveautes";
import { necessaires } from "./app/useAutorisationsMac";
import { Shell } from "./app/Shell";
import { useSettings } from "./hooks/useSettings";
import { useSettingsStore } from "./stores/settingsStore";
import { commands } from "@/bindings";
import { NoticePanel } from "@/components/notices/NoticePanel";
import { getLanguageDirection, initializeRTL } from "@/lib/utils/rtl";

function App() {
  const { i18n } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const direction = getLanguageDirection(i18n.language);
  const refreshAudioDevices = useSettingsStore(
    (state) => state.refreshAudioDevices,
  );
  const refreshOutputDevices = useSettingsStore(
    (state) => state.refreshOutputDevices,
  );

  // Initialize RTL direction when language changes
  useEffect(() => {
    initializeRTL(i18n.language);
  }, [i18n.language]);

  // macOS first: the permissions screen until the microphone and
  // Accessibility are granted (or the user goes on without them). Nothing
  // that needs them starts before, so no system prompt jumps ahead of it.
  // Windows and Linux ask for nothing: their first launch says what klythi
  // listens to and keeps (`Bienvenue`), then they go straight to the app.
  // Everywhere, while no transcription model is chosen, a step offers one
  // (`PremierModele`) before the app.
  const [ecran, setEcran] = useState<
    | "verification"
    | "autorisations"
    | "bienvenue"
    | "verificationModele"
    | "modele"
    | "app"
  >(() =>
    type() === "macos"
      ? "verification"
      : bienvenueVue()
        ? "verificationModele"
        : "bienvenue",
  );
  useEffect(() => {
    if (ecran !== "verification") return;
    commands
      .getMacosPermissions()
      .then((p) =>
        setEcran(necessaires(p) ? "verificationModele" : "autorisations"),
      )
      .catch((e) => {
        console.warn("macOS permissions could not be read:", e);
        setEcran("autorisations");
      });
  }, [ecran]);
  useEffect(() => {
    if (ecran !== "verificationModele") return;
    if (!premierModeleDemande()) {
      setEcran("app");
      return;
    }
    commands
      .getEngineState()
      .then((r) =>
        setEcran(
          r.status === "ok" && r.data.status.state === "missing"
            ? "modele"
            : "app",
        ),
      )
      .catch((e) => {
        console.warn("the transcription model could not be read:", e);
        setEcran("app");
      });
  }, [ecran]);

  // A first launch has no news to show: what this build brings is marked read.
  useNouveautesPremierLancement(
    ecran === "autorisations" || ecran === "bienvenue",
  );

  // Initialize Enigo, shortcuts, and refresh audio devices once the app opens
  useEffect(() => {
    if (ecran !== "app") return;
    Promise.all([
      commands.initializeEnigo(),
      commands.initializeShortcuts(),
    ]).catch((e) => {
      console.warn("Failed to initialize:", e);
    });
    refreshAudioDevices();
    refreshOutputDevices();
  }, [ecran, refreshAudioDevices, refreshOutputDevices]);

  // Handle keyboard shortcuts for debug mode toggle
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Check for Ctrl+Shift+D (Windows/Linux) or Cmd+Shift+D (macOS)
      const isDebugShortcut =
        event.shiftKey &&
        event.key.toLowerCase() === "d" &&
        (event.ctrlKey || event.metaKey);

      if (isDebugShortcut) {
        event.preventDefault();
        const currentDebugMode = settings?.debug_mode ?? false;
        updateSetting("debug_mode", !currentDebugMode);
      }
    };

    // Add event listener when component mounts
    document.addEventListener("keydown", handleKeyDown);

    // Cleanup event listener when component unmounts
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [settings?.debug_mode, updateSetting]);

  if (ecran === "verification" || ecran === "verificationModele") return null;

  return (
    <>
      <div dir={direction}>
        {ecran === "autorisations" ? (
          <Autorisations onTerminer={() => setEcran("verificationModele")} />
        ) : ecran === "bienvenue" ? (
          <Bienvenue onTerminer={() => setEcran("verificationModele")} />
        ) : ecran === "modele" ? (
          <PremierModele onTerminer={() => setEcran("app")} />
        ) : (
          <Shell />
        )}
      </div>
      <NoticePanel />
    </>
  );
}

export default App;
