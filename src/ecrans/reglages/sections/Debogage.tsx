import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { listen } from "@tauri-apps/api/event";
import {
  commands,
  type KeyboardDiagnosticReport,
  type LogLevel,
} from "@/bindings";
import { useOsType } from "@/hooks/useOsType";
import { useSettings } from "@/hooks/useSettings";
import { useSettingsStore } from "@/stores/settingsStore";
import { Bouton, Groupe, Interrupteur, Rangee, Selecteur } from "@/ui";
import { AudioCapsule } from "@/ui/AudioCapsule";
import { ChampNombre } from "../controles";
import { useKlythi } from "../useKlythi";

/**
 * The debug page (Ctrl+Shift+D, Cmd+Shift+D on the Mac), on the art
 * direction's primitives like every other section. Handy's own components
 * are gone (audit I22).
 */
export const Debogage = () => {
  const { t } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const os = useOsType();
  if (!settings) return null;

  return (
    <>
      <Groupe titre={t("settings.debug.title")}>
        <Rangee
          libelle={t("settings.debug.logLevel.title")}
          aide={t("settings.debug.logLevel.description")}
        >
          <Selecteur<LogLevel>
            valeur={settings.log_level ?? "info"}
            onChange={(v) => void updateSetting("log_level", v)}
            options={(["error", "warn", "info", "debug", "trace"] as const).map(
              (v) => ({ valeur: v, libelle: v }),
            )}
          />
        </Rangee>
        <ThemeSonore />
        {(os === "macos" || os === "windows") && (
          <Rangee
            libelle={t("settings.debug.reliablePaste.title")}
            aide={t("settings.debug.reliablePaste.description")}
          >
            <Interrupteur
              actif={settings.reliable_paste ?? true}
              onChange={(v) => void updateSetting("reliable_paste", v)}
            />
          </Rangee>
        )}
        {os === "macos" && <ControleLigneCommande />}
        <Rangee
          libelle={t("settings.debug.holdThreshold.title")}
          aide={t("settings.debug.holdThreshold.description", {
            geste: t("commun:gestes.hold_or_toggle"),
          })}
        >
          <ChampNombre
            nom={t("settings.debug.holdThreshold.title")}
            valeur={settings.hold_threshold_ms ?? 300}
            bornes={[100, 1000]}
            unite="ms"
            onChange={(v) => void updateSetting("hold_threshold_ms", v)}
          />
        </Rangee>
        <Rangee
          libelle={t("settings.debug.recordingBuffer.title")}
          aide={t("settings.debug.recordingBuffer.description")}
        >
          <ChampNombre
            nom={t("settings.debug.recordingBuffer.title")}
            valeur={settings.extra_recording_buffer_ms ?? 0}
            bornes={[0, 1500]}
            unite="ms"
            onChange={(v) => void updateSetting("extra_recording_buffer_ms", v)}
          />
        </Rangee>
        <Rangee
          libelle={t("settings.debug.languageDetectionWindow.title")}
          aide={t("settings.debug.languageDetectionWindow.description")}
        >
          <ChampNombre
            nom={t("settings.debug.languageDetectionWindow.title")}
            valeur={settings.language_detection_window_secs ?? 5}
            bornes={[2, 30]}
            unite="s"
            onChange={(v) =>
              void updateSetting("language_detection_window_secs", v)
            }
          />
        </Rangee>
        <MicroCapotFerme />
        {os === "macos" && <DiagnosticClavier />}
      </Groupe>
      <Journaux />
    </>
  );
};

/**
 * `--toggle-transcription` and SIGUSR2 on macOS, off by default: a program
 * refused the microphone would record with Klythi's (audit SEC1). Windows
 * lets them through, every program there opening the microphone itself.
 */
const ControleLigneCommande = () => {
  const { t } = useTranslation();
  const { reglages, modifier } = useKlythi();
  if (!reglages) return null;
  return (
    <Rangee
      libelle={t("settings.debug.commandLineControl.title")}
      aide={t("settings.debug.commandLineControl.description")}
    >
      <Interrupteur
        actif={reglages.command_line_control}
        onChange={(v) =>
          void modifier((s) => {
            s.command_line_control = v;
          })
        }
      />
    </Rangee>
  );
};

const ThemeSonore = () => {
  const { t } = useTranslation();
  const { getSetting, updateSetting } = useSettings();
  const jouer = useSettingsStore((s) => s.playTestSound);
  const perso = useSettingsStore((s) => s.customSounds);
  const verifier = useSettingsStore((s) => s.checkCustomSounds);
  const [playing, setPlaying] = useState(false);
  const preview = useRef(0);
  useEffect(() => {
    void verifier();
    return () => {
      preview.current = 0;
    };
  }, [verifier]);

  const playPreview = async () => {
    const id = ++preview.current;
    setPlaying(true);
    try {
      await jouer("start");
      if (id === preview.current) await jouer("stop");
    } finally {
      if (id === preview.current) setPlaying(false);
    }
  };

  type Theme = "marimba" | "pop" | "custom";
  const options: { valeur: Theme; libelle: string }[] = [
    {
      valeur: "marimba",
      libelle: t("settings.debug.soundTheme.themes.marimba"),
    },
    { valeur: "pop", libelle: t("settings.debug.soundTheme.themes.pop") },
  ];
  if (perso.start && perso.stop)
    options.push({
      valeur: "custom",
      libelle: t("settings.debug.soundTheme.themes.custom"),
    });

  return (
    <Rangee
      libelle={t("settings.debug.soundTheme.label")}
      aide={t("settings.debug.soundTheme.description")}
    >
      <Selecteur<Theme>
        valeur={getSetting("sound_theme") ?? "marimba"}
        onChange={(v) => void updateSetting("sound_theme", v)}
        options={options}
      />
      <AudioCapsule
        label={t("settings.debug.soundTheme.ecouter")}
        playing={playing}
        toggle={() => void playPreview()}
      />
    </Rangee>
  );
};

const MicroCapotFerme = () => {
  const { t } = useTranslation();
  const { getSetting, updateSetting, audioDevices } = useSettings();
  const [portable, setPortable] = useState(false);
  useEffect(() => {
    commands
      .isLaptop()
      .then((r) => setPortable(r.status === "ok" && r.data))
      .catch((e) => console.error("is_laptop failed:", e));
  }, []);
  if (!portable || audioDevices.length === 0) return null;

  const courant = getSetting("clamshell_microphone");
  return (
    <Rangee
      libelle={t("settings.debug.clamshellMicrophone.title")}
      aide={t("settings.debug.clamshellMicrophone.description")}
    >
      <Selecteur<string>
        largeur={240}
        valeur={!courant || courant === "default" ? "Default" : courant}
        onChange={(v) => void updateSetting("clamshell_microphone", v)}
        options={audioDevices.map((d) => ({ valeur: d.name, libelle: d.name }))}
      />
    </Rangee>
  );
};

/** Counts the keyboard events reaching Klythi for 10 s, never which keys. */
const DiagnosticClavier = () => {
  const { t } = useTranslation();
  const [enCours, setEnCours] = useState(false);
  const [rapport, setRapport] = useState<KeyboardDiagnosticReport | null>(null);
  const [echec, setEchec] = useState<string | null>(null);

  const lancer = async () => {
    setEnCours(true);
    setRapport(null);
    setEchec(null);
    try {
      const r = await commands.runKeyboardDiagnostic(10);
      if (r.status === "ok") setRapport(r.data);
      else setEchec(r.error);
    } catch (e) {
      setEchec(String(e));
    } finally {
      setEnCours(false);
    }
  };

  const k = (cle: string, o?: Record<string, unknown>) =>
    t(`settings.debug.keyboardDiagnostic.${cle}`, o ?? {});
  const verdict = (r: KeyboardDiagnosticReport) =>
    r.secure_input_enabled && r.key_down === 0
      ? k("verdictBlocked")
      : !r.secure_input_enabled && r.key_down === 0 && r.flags_changed > 0
        ? k("verdictSuspicious")
        : r.key_down === 0 && r.flags_changed === 0 && r.mouse === 0
          ? k("verdictNoEvents")
          : k("verdictOk");
  const saisie = (r: KeyboardDiagnosticReport) =>
    !r.secure_input_enabled
      ? k("disabled")
      : `${k("enabled")}, ${
          r.culprit_name !== null
            ? k("holder", { name: r.culprit_name, pid: r.culprit_pid })
            : k("holderUnknown")
        }`;

  return (
    <Rangee libelle={k("title")} aide={k("description")} libre>
      <div className="flex flex-col items-start gap-petit">
        <Bouton onClick={() => void lancer()} disabled={enCours}>
          {k("run")}
        </Bouton>
        <div role="status" className="select-text text-corps">
          {enCours && <p>{k("running")}</p>}
          {echec !== null && <p>{k("failed", { error: echec })}</p>}
          {rapport !== null && (
            <>
              <p>{`${k("secureInputLabel")} : ${saisie(rapport)}`}</p>
              <p className="tabular-nums">
                {[
                  `${k("keyDown")} ${rapport.key_down}`,
                  `${k("keyUp")} ${rapport.key_up}`,
                  `${k("flagsChanged")} ${rapport.flags_changed}`,
                  `${k("mouse")} ${rapport.mouse}`,
                ].join(" · ")}
              </p>
              <p className="font-medium text-encre-titre">{verdict(rapport)}</p>
            </>
          )}
        </div>
      </div>
    </Rangee>
  );
};

// tauri-plugin-log's `log://log` event: level 1 (trace) to 5 (error).
interface EvenementJournal {
  message: string;
  level: number;
}
interface Ligne {
  id: number;
  niveau: string;
  heure: string;
  message: string;
}
const NIVEAUX = ["LOG", "TRACE", "DEBUG", "INFO", "WARN", "ERROR"];
const MAX_LIGNES = 1000;
// Lines are buffered and shown on this cadence, never one render per line.
const RYTHME_MS = 250;

const heure = (d: Date) =>
  [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

const Journaux = () => {
  const { t } = useTranslation();
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [pause, setPause] = useState(false);
  const [copie, setCopie] = useState(false);
  const attente = useRef<Ligne[]>([]);
  const suivant = useRef(0);
  const enPause = useRef(false);
  const colle = useRef(true);
  const zone = useRef<HTMLDivElement>(null);
  enPause.current = pause;

  useEffect(() => {
    const ecoute = listen<EvenementJournal>("log://log", (e) => {
      attente.current.push({
        id: suivant.current++,
        niveau: NIVEAUX[e.payload.level] ?? NIVEAUX[0],
        heure: heure(new Date()),
        message: e.payload.message,
      });
      if (attente.current.length > MAX_LIGNES)
        attente.current.splice(0, attente.current.length - MAX_LIGNES);
    });
    return () => void ecoute.then((f) => f());
  }, []);

  useEffect(() => {
    const minuterie = setInterval(() => {
      if (enPause.current || attente.current.length === 0) return;
      const arrivees = attente.current;
      attente.current = [];
      setLignes((avant) => avant.concat(arrivees).slice(-MAX_LIGNES));
    }, RYTHME_MS);
    return () => clearInterval(minuterie);
  }, []);

  // Pinned to the latest line unless the user scrolled up.
  useEffect(() => {
    const el = zone.current;
    if (colle.current && el) el.scrollTop = el.scrollHeight;
  }, [lignes]);

  const defiler = useCallback(() => {
    const el = zone.current;
    if (el)
      colle.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  }, []);

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(
        lignes.map((l) => `${l.heure} ${l.niveau} ${l.message}`).join("\n"),
      );
      setCopie(true);
      setTimeout(() => setCopie(false), 1500);
    } catch (e) {
      console.error("copy logs failed:", e);
    }
  };

  const l = (cle: string, o?: Record<string, unknown>) =>
    t(`settings.debug.liveLogs.${cle}`, o ?? {});
  return (
    <Groupe
      titre={l("title")}
      intro={l("description")}
      actions={
        <>
          <Bouton onClick={() => setPause((p) => !p)}>
            {pause ? l("resume") : l("pause")}
          </Bouton>
          <Bouton onClick={() => void copier()} disabled={!lignes.length}>
            {copie ? l("copied") : t("common.copy")}
          </Bouton>
          <Bouton
            onClick={() => {
              attente.current = [];
              setLignes([]);
              colle.current = true;
            }}
            disabled={!lignes.length}
          >
            {t("common.clear")}
          </Bouton>
        </>
      }
    >
      <Rangee
        libelle={`${pause ? l("paused") : l("live")} · ${l("lineCount", {
          count: lignes.length,
        })}`}
        libre
      >
        <div
          ref={zone}
          onScroll={defiler}
          className="h-72 select-text overflow-y-auto rounded-controle border border-arete-filet bg-surface-repos p-moyen font-mono text-corps"
        >
          {lignes.length === 0 ? (
            <p className="text-encre-second">{l("empty")}</p>
          ) : (
            lignes.map((ligne) => (
              <p key={ligne.id} className="flex gap-petit">
                <span className="shrink-0 tabular-nums text-encre-second">
                  {ligne.heure}
                </span>
                <span className="w-[3.5rem] shrink-0 text-encre-second">
                  {ligne.niveau}
                </span>
                <span className="min-w-0 whitespace-pre-wrap break-words text-encre-corps">
                  {ligne.message}
                </span>
              </p>
            ))
          )}
        </div>
      </Rangee>
    </Groupe>
  );
};
