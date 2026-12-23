// Meeting pastille, the `pastille` window: a small rail docked on an edge of
// the screen (left, right or top; on a Mac's top edge, around the notch),
// joined to it by rounded corners. Hovered, it unfolds: both tracks' levels,
// marker, pause, stop, the carnet. Whatever needs an answer (the call's
// proposal, the report ready...) opens as a card beside it. The window is
// exactly what the page draws: the page measures itself and tells Rust
// (`set_pastille_size`), so the window never catches the clicks around it.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  commands,
  events,
  type ApiError,
  type KlythiSettings,
  type PastilleEdge,
  type PastilleLayout,
  type PastilleState,
} from "@/bindings";
import { Icone, cx } from "@/ui";
import { nomVoix, titreProjet } from "@/lib/nomsLivres";
import { TrackLevel } from "../TrackLevel";
import { BoutonPastille } from "../BoutonPastille";
import {
  estMac,
  executer,
  phraseEchec,
  useEvenement,
  type Resultat,
} from "../commun";
import {
  libelleRaccourci,
  pourcentPreparation,
  raccourcisReunion,
  replieApres,
} from "../regles";
import { horloge } from "@/lib/duree";
import { phraseErreur } from "@/lib/erreurs";
import {
  Carte,
  ENREGISTREMENT,
  Ligne,
  MicrophoneButton,
  PillFrame,
  ProposalCard,
} from "./PillFrame";

/** Tracks of a meeting, as Rust labels them (VueEnregistrement.swift). */
const MOI = "Moi";
const AUTRES = "Autres";

/** Pixel meters keep a visible label for each track. */
const Piste = ({
  nom,
  valeur,
  mic = false,
}: {
  nom: string;
  valeur: number;
  mic?: boolean;
}) => {
  const { t } = useTranslation("fenetres");
  const v = Math.min(Math.max(valeur, 0), 1);
  return (
    <span
      role="meter"
      aria-label={t("pastille.niveau", { nom })}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      aria-valuetext={
        v > 0 ? `${Math.round(v * 100)} %` : t("pastille.aucunSon")
      }
      className="flex w-11 flex-col items-center gap-fin"
    >
      <TrackLevel mic={mic} value={v} />
      <span className="text-second text-encre-second">{nom}</span>
    </span>
  );
};

/** A hairline between groups of the rail, across its direction. */
const Filet = ({ haut }: { haut: boolean }) => (
  <span
    aria-hidden
    className={cx("shrink-0 bg-arete-controle", haut ? "h-6 w-px" : "h-px w-6")}
  />
);

export const Pastille = () => {
  const { t, i18n } = useTranslation("fenetres");
  const [etat, setEtat] = useState<PastilleState | null>(null);
  const [klythi, setKlythi] = useState<KlythiSettings | null>(null);
  const [place, setPlace] = useState<PastilleLayout | null>(null);
  const [echec, setEchec] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);
  const [glisse, setGlisse] = useState(false);
  const glisseRef = useRef(false);
  const bouge = useRef(false);
  const racine = useRef<HTMLDivElement>(null);
  const sortie = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mac = estMac();

  const surEchec = (e: ApiError | string) => setEchec(phraseEchec(t, e));

  useEffect(() => {
    void executer(
      "get_pastille_state",
      commands.getPastilleState(),
      surEchec,
    ).then((e) => e && setEtat(e));
    void executer(
      "get_klythi_settings",
      commands.getKlythiSettings(),
      surEchec,
    ).then((m) => m && setKlythi(m));
    void executer(
      "get_pastille_layout",
      commands.getPastilleLayout(),
      surEchec,
    ).then((p) => p && setPlace(p));
    // Let go after a drag: the window docks on the nearest edge, kept for
    // the next meetings. Only a move that follows a press on the rail
    // counts, not Rust placing the window.
    let attente: ReturnType<typeof setTimeout> | undefined;
    let retirer: (() => void) | undefined;
    let fini = false;
    getCurrentWindow()
      .onMoved(() => {
        if (!glisseRef.current) return;
        bouge.current = true;
        setGlisse(true);
        clearTimeout(attente);
        attente = setTimeout(() => {
          glisseRef.current = false;
          setGlisse(false);
          void executer(
            "pastille_drag_ended",
            commands.pastilleDragEnded(),
            surEchec,
          );
        }, 250);
      })
      .then((r) => (fini ? r() : (retirer = r)))
      .catch((e: unknown) =>
        console.error("fenetres: pastille move listener failed", e),
      );
    return () => {
      fini = true;
      clearTimeout(attente);
      clearTimeout(sortie.current);
      retirer?.();
    };
    // Read once at mount; events keep it current.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once at mount; events keep it current
  }, []);

  useEvenement(events.pastilleState, (e) => {
    setEtat((avant) => {
      if (avant?.shape.shape !== e.shape.shape) setEchec(null);
      return e;
    });
  });
  useEvenement(events.klythiSettingsChanged, (m) => setKlythi(m.settings));
  useEvenement(events.pastilleLayout, setPlace);

  // The window takes the size of what is drawn, at each change.
  useLayoutEffect(() => {
    const el = racine.current;
    if (!el) return;
    let derniere = "";
    const dire = () => {
      if (glisseRef.current) return;
      const w = Math.ceil(el.offsetWidth);
      const h = Math.ceil(el.offsetHeight);
      const cle = `${w}x${h}`;
      if (!w || !h || cle === derniere) return;
      derniere = cle;
      void executer(
        "set_pastille_size",
        commands.setPastilleSize(w, h),
        surEchec,
      );
    };
    dire();
    const suivi = new ResizeObserver(dire);
    suivi.observe(el);
    return () => suivi.disconnect();
  });

  if (!etat || etat.shape.shape === "hidden") {
    return null;
  }

  const forme = etat.shape;
  const cote: PastilleEdge =
    place?.edge ?? klythi?.meeting.pastille_dock.edge ?? "right";
  const haut = cote === "top";
  const encoche = haut && mac;
  const largeurEncoche = encoche ? (place?.notch_width ?? null) : null;
  const enregistrement = ENREGISTREMENT.includes(forme.shape);
  const enPause = forme.shape === "paused";
  const deplie = enregistrement && (survol || etat.notebook_open || glisse);
  const pourcent =
    forme.shape === "preparing" ? pourcentPreparation(forme.step) : null;
  const niveau = Math.max(etat.mic_level ?? 0, etat.others_level);
  const repere =
    libelleRaccourci(klythi?.meeting.marker_shortcut, mac, i18n.language) ??
    libelleRaccourci(raccourcisReunion(mac).repere, mac, i18n.language);
  const carnet =
    libelleRaccourci(klythi?.meeting.notebook_shortcut, mac, i18n.language) ??
    libelleRaccourci(raccourcisReunion(mac).carnet, mac, i18n.language);

  const faire = (nom: string, appel: Promise<Resultat<unknown>>) => {
    setEchec(null);
    void executer(nom, appel, surEchec);
  };
  const arreter = () =>
    faire("stop_meeting_recording", commands.stopMeetingRecording());
  const basculerCarnet = () =>
    etat.notebook_open
      ? faire("close_window", commands.closeWindow("carnet"))
      : faire("open_window", commands.openWindow("carnet"));

  const entrer = () => {
    clearTimeout(sortie.current);
    setSurvol(true);
  };
  const sortir = () => {
    clearTimeout(sortie.current);
    sortie.current = setTimeout(() => setSurvol(false), replieApres);
  };

  const libellePuce = enregistrement
    ? t(etat.notebook_open ? "pastille.fermerCarnet" : "pastille.ouvrirCarnet")
    : t("pastille.nom");

  const horlogeVue = enregistrement && (
    <span
      role="timer"
      aria-label={t("pastille.duree")}
      className={cx(
        "min-w-10 text-center text-second font-mono tracking-tight tabular-nums",
        enPause ? "text-encre-second" : "text-ambre-repli",
      )}
    >
      {horloge(etat.elapsed_secs)}
    </span>
  );

  const commandesVue = deplie && (
    <div
      className={cx(
        "flex items-center justify-center gap-demi border-arete-filet",
        haut ? "flex-row border-t pt-demi" : "flex-col border-t pt-demi",
      )}
    >
      {etat.mic_level !== null && (
        <Piste nom={nomVoix(MOI)} valeur={etat.mic_level} mic />
      )}
      <Piste nom={nomVoix(AUTRES)} valeur={etat.others_level} />
      <Filet haut={haut} />
      <BoutonPastille
        symbole="flag"
        titre={t("pastille.poserRepere")}
        aide={t("pastille.poserRepereAide", { raccourci: repere })}
        disabled={enPause}
        onClick={() => faire("add_meeting_marker", commands.addMeetingMarker())}
      />
      {enPause ? (
        <BoutonPastille
          symbole="play"
          titre={t("pastille.reprendre")}
          onClick={() =>
            faire("resume_meeting_recording", commands.resumeMeetingRecording())
          }
        />
      ) : (
        <BoutonPastille
          symbole="pause"
          titre={t("pastille.pause")}
          onClick={() =>
            faire("pause_meeting_recording", commands.pauseMeetingRecording())
          }
        />
      )}
      <BoutonPastille
        symbole="stop"
        titre={t("pastille.arreter")}
        onClick={arreter}
      />
    </div>
  );

  const carte = (): ReactNode => {
    if (echec) {
      return (
        <Carte libelle={t("pastille.nom")}>
          <Ligne>
            <span className="flex text-encre-titre" aria-hidden>
              <Icone symbole="exclamationmark.triangle" cote={11} />
            </span>
            <span className="flex-1 text-encre-titre">{echec}</span>
            <BoutonPastille
              symbole="xmark"
              titre={t("pastille.fermerAlerte")}
              onClick={() => setEchec(null)}
            />
          </Ligne>
        </Carte>
      );
    }
    switch (forme.shape) {
      case "proposed":
        return (
          <ProposalCard
            name={forme.app.name}
            onAnswer={(answer) =>
              faire(
                "answer_meeting_proposal",
                commands.answerMeetingProposal(answer),
              )
            }
          />
        );
      case "starting":
        return (
          <Carte libelle={t("pastille.nom")}>
            <span className="text-encre-titre">{t("pastille.prevenez")}</span>
          </Carte>
        );
      case "paused":
        return (
          <Carte libelle={t("pastille.nom")}>
            <span className="text-encre-second">{t("pastille.enPause")}</span>
          </Carte>
        );
      case "marker":
        return (
          <Carte libelle={t("pastille.nom")}>
            <span className="flex items-center gap-serre">
              <span className="flex text-ambre-repli" aria-hidden>
                <Icone symbole="flag" cote={12} />
              </span>
              {t("pastille.repereA", { position: forme.position })}
            </span>
          </Carte>
        );
      case "silent":
        return (
          <Carte libelle={t("pastille.nom")}>
            <span className="text-encre-titre">
              {t("pastille.aucunSonRecu", { piste: forme.track })}
            </span>
          </Carte>
        );
      case "ending":
        return (
          <Carte libelle={t("pastille.nom")}>
            <span className="text-encre-titre">
              {t("pastille.aLacheLeMicro", { nom: forme.app_name })}{" "}
              <span className="font-mono tabular-nums text-ambre-repli">
                {t("pastille.arretDans", { secondes: forme.seconds_left })}
              </span>
            </span>
            <Ligne>
              <BoutonPastille
                titre={t("pastille.continuer")}
                principal
                onClick={() =>
                  faire(
                    "continue_meeting_recording",
                    commands.continueMeetingRecording(),
                  )
                }
              />
              <BoutonPastille
                symbole="stop"
                titre={t("pastille.arreter")}
                onClick={arreter}
              />
            </Ligne>
          </Carte>
        );
      case "preparing":
        return (
          <Carte libelle={t("pastille.nom")}>
            <span className="tabular-nums">
              {pourcent === null
                ? t("pastille.compteRendu")
                : t("pastille.transcription", { pourcent })}
            </span>
          </Carte>
        );
      case "ready":
        return (
          <Carte libelle={t("pastille.nom")}>
            <span className="truncate font-semibold text-encre-titre">
              {titreProjet(forme.title)}
            </span>
            <Ligne>
              <BoutonPastille
                titre={t("pastille.ouvrir")}
                principal
                onClick={() =>
                  faire(
                    "open_main_window",
                    commands.openMainWindow({
                      screen: "meetings",
                      project_id: forme.meeting_id,
                    }),
                  )
                }
              />
              <BoutonPastille
                titre={t("pastille.plusTard")}
                aide={t("pastille.plusTardAide")}
                onClick={() =>
                  faire("dismiss_pastille", commands.dismissPastille())
                }
              />
            </Ligne>
          </Carte>
        );
      case "to_transcribe":
        return (
          <Carte libelle={t("pastille.nom")}>
            <span>{t("pastille.enregistrementFini")}</span>
            <Ligne>
              <BoutonPastille
                titre={t("pastille.transcrire")}
                principal
                onClick={() =>
                  faire(
                    "process_meeting_job",
                    commands.processMeetingJob(forme.job_id),
                  )
                }
              />
              <BoutonPastille
                titre={t("pastille.plusTard")}
                aide={t("pastille.plusTardAide")}
                onClick={() =>
                  faire("dismiss_pastille", commands.dismissPastille())
                }
              />
            </Ligne>
          </Carte>
        );
      case "failed": {
        // No transcription model: said in the app's words, and Models opened.
        const sansModele = forme.code === "no_transcription_model";
        // Any other code in the app's words; Rust's English only logged.
        const texte = sansModele
          ? t("pastille.sansModele")
          : phraseErreur(forme.code ? { code: forme.code } : null, "reunions");
        return (
          <Carte libelle={t("pastille.nom")}>
            <span className="flex items-start gap-serre text-encre-titre">
              <span className="flex pt-fin" aria-hidden>
                <Icone symbole="exclamationmark.triangle" cote={11} />
              </span>
              <span className="line-clamp-3">{texte}</span>
            </span>
            <Ligne>
              {sansModele && (
                <BoutonPastille
                  titre={t("pastille.modeles")}
                  onClick={() =>
                    faire(
                      "open_main_window",
                      commands.openMainWindow({
                        screen: "models",
                        project_id: null,
                      }),
                    )
                  }
                />
              )}
              {!sansModele && forme.openable && (
                <BoutonPastille
                  titre={t("pastille.ouvrir")}
                  onClick={() =>
                    faire(
                      "open_main_window",
                      commands.openMainWindow({
                        screen: "meetings",
                        project_id: null,
                      }),
                    )
                  }
                />
              )}
              <BoutonPastille
                titre={t("pastille.ranger")}
                onClick={() =>
                  faire("dismiss_pastille", commands.dismissPastille())
                }
              />
            </Ligne>
          </Carte>
        );
      }
      default:
        return null;
    }
  };

  // Press on the rail (not on a button): the window follows the cursor.
  // Let go without moving: Rust places it again.
  const appui = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    glisseRef.current = true;
    bouge.current = false;
    void executer(
      "set_pastille_dragging",
      commands.setPastilleDragging(true),
      surEchec,
    );
    // A press that never moved the window: Rust places it again. Windows
    // may keep the mouseup while it moves the window, hence the timer too.
    const sansDeplacement = () => {
      if (!glisseRef.current || bouge.current) return;
      glisseRef.current = false;
      void executer(
        "set_pastille_dragging",
        commands.setPastilleDragging(false),
        surEchec,
      );
    };
    const lacher = () => {
      window.removeEventListener("mouseup", lacher);
      setTimeout(sansDeplacement, 300);
    };
    window.addEventListener("mouseup", lacher);
    setTimeout(sansDeplacement, 1500);
  };

  return (
    <PillFrame
      ref={racine}
      edge={cote}
      shape={forme.shape}
      interactions={{ onMouseDown: appui, onEnter: entrer, onLeave: sortir }}
      dragging={glisse}
      encoche={encoche}
      highContrast={klythi?.theme.startsWith("contraste-")}
      card={carte()}
      controls={commandesVue}
    >
      <MicrophoneButton
        forme={forme.shape}
        niveau={niveau}
        pourcent={pourcent}
        titre={libellePuce}
        aide={
          enregistrement
            ? t(
                etat.notebook_open
                  ? "pastille.fermerCarnetAide"
                  : "pastille.ouvrirCarnetAide",
                { raccourci: carnet },
              )
            : undefined
        }
        ouvert={enregistrement ? etat.notebook_open : undefined}
        onClick={() =>
          enregistrement ? basculerCarnet() : setSurvol((s) => !s)
        }
      />
      {largeurEncoche !== null && (
        <span aria-hidden style={{ width: largeurEncoche }} />
      )}
      {horlogeVue}
    </PillFrame>
  );
};
