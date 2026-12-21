import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type } from "@tauri-apps/plugin-os";
import "./App.css";
import { Autorisations } from "./app/Autorisations";
import { PremierModele, premierModeleDemande } from "./app/PremierModele";
import { PriseEnMain } from "./app/priseEnMain/PriseEnMain";
import {
  priseEnMainAuLancement,
  usePriseEnMain,
} from "./app/priseEnMain/memoire";
import { useNouveautesPremierLancement } from "./app/useNouveautes";
import { necessaires } from "./app/useAutorisationsMac";
import { Shell } from "./app/Shell";
import { Verification } from "./app/Verification";
import { useSettings } from "./hooks/useSettings";
import { useSettingsStore } from "./stores/settingsStore";
import { commands } from "@/bindings";
import { NoticePanel } from "@/app/Notices";
import { useAvisFermeture } from "@/app/AvisFermeture";
import { getLanguageDirection, initializeRTL } from "@/lib/utils/rtl";

function App() {
  const { i18n } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const direction = getLanguageDirection(i18n.language);
  // Listens from the first render: a close is held until it answers.
  const avisFermeture = useAvisFermeture();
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

  // At launch: what the permissions (macOS) and the transcription model
  // say. A first launch, with either missing, opens the getting-started
  // (`PriseEnMain`). Later launches only ask again for what went missing:
  // the permissions screen on macOS (`Autorisations`), then a step that
  // offers a model (`PremierModele`), before the app.
  const [ecran, setEcran] = useState<
    | "verification"
    | "priseEnMain"
    | "autorisations"
    | "verificationModele"
    | "modele"
    | "app"
  >("verification");
  useEffect(() => {
    if (ecran !== "verification" && ecran !== "verificationModele") return;
    // After the permissions screen, whatever it ended with, only the model.
    const permissions: Promise<boolean> =
      ecran === "verification" && type() === "macos"
        ? commands
            .getMacosPermissions()
            .then(necessaires)
            .catch((e) => {
              console.warn("macOS permissions could not be read:", e);
              return false;
            })
        : Promise.resolve(true);
    const modeleManquant: Promise<boolean> = !premierModeleDemande()
      ? Promise.resolve(false)
      : commands
          .getEngineState()
          .then((r) => r.status === "ok" && r.data.status.state === "missing")
          .catch((e) => {
            console.warn("the transcription model could not be read:", e);
            return false;
          });
    void Promise.all([permissions, modeleManquant]).then(([ok, manquant]) => {
      setEcran(
        ecran === "verification" && priseEnMainAuLancement(!ok || manquant)
          ? "priseEnMain"
          : !ok
            ? "autorisations"
            : manquant
              ? "modele"
              : "app",
      );
    });
  }, [ecran]);
  // Opened again from the invitation or from Settings.
  const priseEnMain = usePriseEnMain((s) => s.ouverte);
  const fermerPriseEnMain = usePriseEnMain((s) => s.fermer);

  // A first launch has no news to show: what this build brings is marked read.
  // Without a model yet, it is one too, even when the web storage of an
  // earlier install says the getting-started was seen (audit T-12).
  useNouveautesPremierLancement(ecran === "priseEnMain" || ecran === "modele");

  // Initialize Enigo, shortcuts, and refresh audio devices once the app opens
  useEffect(() => {
    if (ecran !== "app") return;
    Promise.all([
      commands.initializeEnigo(),
      commands.initializeShortcuts(),
    ]).catch((e) => {
      console.warn("Failed to initialize:", e);
    });
    void refreshAudioDevices();
    void refreshOutputDevices();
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
        void updateSetting("debug_mode", !currentDebugMode);
      }
    };

    // Add event listener when component mounts
    document.addEventListener("keydown", handleKeyDown);

    // Cleanup event listener when component unmounts
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [settings?.debug_mode, updateSetting]);

  if (ecran === "verification" || ecran === "verificationModele")
    return (
      <>
        <Verification />
        {avisFermeture}
      </>
    );

  return (
    <>
      <div dir={direction}>
        {ecran === "priseEnMain" ? (
          <PriseEnMain depart="debut" onTerminer={() => setEcran("app")} />
        ) : priseEnMain ? (
          <PriseEnMain depart={priseEnMain} onTerminer={fermerPriseEnMain} />
        ) : ecran === "autorisations" ? (
          <Autorisations onTerminer={() => setEcran("verificationModele")} />
        ) : ecran === "modele" ? (
          <PremierModele onTerminer={() => setEcran("app")} />
        ) : (
          <Shell />
        )}
      </div>
      <NoticePanel />
      {avisFermeture}
    </>
  );
}

export default App;
