// Tray panel, the `panneau` window (Mac: PanneauMenu.swift, VueMenu): what
// one comes to the tray icon for. The alerts first (notices, Secure Input:
// the Mac has no tray menu left to carry them), then one status line (the dictation, else the
// meeting, else the engine: never two dots at once), the main action (record
// a meeting, or stop it), the active mode, the last dictations, then open,
// more, settings, quit. Both clicks on the tray icon open it.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { listen } from "@tauri-apps/api/event";
import {
  commands,
  events,
  type ApiError,
  type AppSettings,
  type Dictation,
  type EngineState,
  type HudState,
  type MainRoute,
  type MeetingsState,
  type MeetingStep,
  type MainScreen,
  type Mode,
  type Notice,
  type PastilleState,
  type SecureInputStatus,
} from "@/bindings";
import {
  Bandeau,
  Bouton,
  Icone,
  Legende,
  Menu,
  Touches,
  cx,
  type ElementMenu,
  type Symbole,
} from "@/ui";
import {
  estMac,
  executer,
  phraseEchec,
  reglagesChanges,
  useEvenement,
  type Resultat,
} from "../commun";
import { aPlat, libelleRaccourci, phraseErreur } from "../regles";
import { horloge } from "@/lib/duree";
import { nomMode } from "@/lib/nomsLivres";
import { noticeDisplay } from "@/lib/notices";
import type { Rubrique } from "@/app/navigation";

/** The main window's screen for a notice's section (Shell.tsx, the other way). */
const ECRAN_DE: Partial<Record<Rubrique, MainScreen>> = {
  dictees: "dictations",
  modes: "modes",
  transcriptions: "transcriptions",
  reunions: "meetings",
  modeles: "models",
  reglages: "settings",
};

/** Width of the panel (PanneauMenu.swift, VueMenu.largeur). */
export const LARGEUR_PANNEAU = 308;
/** Steps of a meeting that quitting would cut short. */
const EN_TRAITEMENT: MeetingStep["state"][] = [
  "transcribing",
  "separating_voices",
  "summarizing",
];

/** How long "Copié" stays (PanneauMenu.swift, derniere). */
const DUREE_COPIE_MS = 1500;

/** Icon keys of `Mode::icon` to the drawn icons; an unknown key shows the default. */
const ICONES_MODES: Record<string, Symbole> = {
  mic: "mic",
  message: "bubble.left",
  mail: "envelope",
  note: "note.text",
  list: "list.bullet",
  terminal: "terminal",
  brain: "brain",
  globe: "globe",
  wand: "wand.and.sparkles",
  text: "text.append",
  append: "text.append",
  doc: "doc.text",
  people: "person.2",
};

/** The last dictations the panel lists. */
const DERNIERES = 3;
const PREMIERE_PAGE = {
  search: null,
  trashed: false,
  cursor: null,
  limit: DERNIERES,
};

export const Panneau = () => {
  const { t, i18n } = useTranslation("fenetres");
  // Notice titles and the Secure Input line live with the main window's.
  const { t: tCommun } = useTranslation();
  const [hud, setHud] = useState<HudState | null>(null);
  const [moteur, setMoteur] = useState<EngineState | null>(null);
  const [reunions, setReunions] = useState<MeetingsState | null>(null);
  const [modes, setModes] = useState<Mode[]>([]);
  const [actif, setActif] = useState<string | null>(null);
  const [reglages, setReglages] = useState<AppSettings | null>(null);
  const [dernieres, setDernieres] = useState<Dictation[]>([]);
  const [niveaux, setNiveaux] = useState<PastilleState | null>(null);
  /** The dictation just copied, for its check mark. */
  const [copie, setCopie] = useState<number | null>(null);
  const [echec, setEchec] = useState<string | null>(null);
  const mac = estMac();

  const surEchec = (e: ApiError | string) => setEchec(phraseEchec(t, e));
  const lancer = (nom: string, appel: Promise<Resultat<unknown>>) => {
    setEchec(null);
    return executer(nom, appel, surEchec);
  };
  const lireDerniere = () =>
    executer(
      "list_dictations",
      commands.listDictations(PREMIERE_PAGE),
      surEchec,
    ).then((p) => p && setDernieres(p.entries.slice(0, DERNIERES)));
  /** Language and shortcut, read again on `settings-changed`. */
  const lireReglages = () =>
    executer("get_app_settings", commands.getAppSettings(), surEchec).then(
      (r) => r && setReglages(r),
    );

  useEffect(() => {
    void executer("get_hud_state", commands.getHudState(), surEchec).then(
      (h) => h && setHud(h),
    );
    void executer("get_engine_state", commands.getEngineState(), surEchec).then(
      (m) => m && setMoteur(m),
    );
    void executer("list_modes", commands.listModes(), surEchec).then((m) => {
      if (!m) return;
      setModes(m.modes);
      setActif(m.active_id);
    });
    void lireReglages();
    commands
      .getMeetingsState()
      .then(setReunions)
      .catch((e: unknown) => {
        console.error("fenetres: get_meetings_state threw", e);
        surEchec(String(e));
      });
    void lireDerniere();
    void executer(
      "get_pastille_state",
      commands.getPastilleState(),
      surEchec,
    ).then((n) => n && setNiveaux(n));
    // Closes when it loses the keyboard, as the Mac's (PanneauMenu.swift, windowDidResignKey).
    const perdu = () =>
      void executer("close_window", commands.closeWindow("panneau"), surEchec);
    window.addEventListener("blur", perdu);
    return () => window.removeEventListener("blur", perdu);
    // Read once at mount; events keep it current.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once at mount; events keep it current
  }, []);

  useEvenement(events.hudState, setHud);
  useEvenement(reglagesChanges, () => void lireReglages());
  useEvenement(events.engineState, setMoteur);
  useEvenement(events.meetingsState, setReunions);
  useEvenement(events.modesChanged, (m) => {
    setModes(m.modes);
    setActif(m.active_id);
  });
  useEvenement(events.dictationHistoryChanged, () => void lireDerniere());
  useEvenement(events.pastilleState, setNiveaux);

  // The alerts: the active notices, and Secure Input on the Mac
  // (SecureInputWarning.tsx says when it matters).
  const [notices, setNotices] = useState<Notice[]>([]);
  const [secureInput, setSecureInput] = useState<SecureInputStatus | null>(
    null,
  );
  useEffect(() => {
    commands
      .getActiveNotices()
      .then(setNotices)
      .catch((e: unknown) => {
        console.error("fenetres: get_active_notices threw", e);
        surEchec(String(e));
      });
    if (!mac) return;
    commands
      .getSecureInputStatus()
      .then(setSecureInput)
      .catch((e: unknown) =>
        console.error("fenetres: get_secure_input_status threw", e),
      );
    const arret = listen<SecureInputStatus>("secure-input-changed", (e) =>
      setSecureInput(e.payload),
    );
    return () => void arret.then((f) => f());
    // Read once at mount; events keep it current.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once at mount; events keep it current
  }, []);
  useEvenement(events.noticesChanged, (n) => setNotices(n.notices));

  useEffect(() => {
    if (copie === null) return;
    const minuteur = setTimeout(() => setCopie(null), DUREE_COPIE_MS);
    return () => clearTimeout(minuteur);
  }, [copie]);

  /** Closes the panel, then opens the main window (PanneauMenu.swift, faire). */
  const ouvrir = async (route: MainRoute | null) => {
    await lancer("close_window", commands.closeWindow("panneau"));
    await lancer("open_main_window", commands.openMainWindow(route));
  };
  // Quitting stops a recording and cuts a meeting being processed: the
  // panel asks first (audit U16). The recording is kept either way.
  const [confirmerQuitter, setConfirmerQuitter] = useState(false);
  const occupe =
    (reunions?.recording ?? null) !== null ||
    (reunions?.jobs ?? []).some((j) => EN_TRAITEMENT.includes(j.step.state));
  const quitter = async (force = false) => {
    if (occupe && !force) return setConfirmerQuitter(true);
    setConfirmerQuitter(false);
    await lancer("close_window", commands.closeWindow("panneau"));
    await lancer("quit_app", commands.quitApp());
  };

  // ⌘0 (Ctrl+0), ⌘, and ⌘Q as on the Mac; Escape closes.
  useEffect(() => {
    const clavier = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void lancer("close_window", commands.closeWindow("panneau"));
        return;
      }
      if (!(mac ? e.metaKey : e.ctrlKey)) return;
      const action: Record<string, () => void> = {
        "0": () => void ouvrir(null),
        ",": () => void ouvrir({ screen: "settings", project_id: null }),
        q: () => void quitter(),
      };
      const faire = action[e.key.toLowerCase()];
      if (faire) {
        e.preventDefault();
        faire();
      }
    };
    window.addEventListener("keydown", clavier);
    return () => window.removeEventListener("keydown", clavier);
  });

  const phase = hud?.phase.state ?? "hidden";
  const enregistrement = reunions?.recording ?? null;
  // At rest, the line says the engine (Mac: VuePrincipale.libelle, pastille).
  const repos = phase === "hidden" ? (moteur?.status.state ?? "ready") : null;
  const codeLangue = reglages?.selected_language;
  const langue = (() => {
    if (!codeLangue || codeLangue === "auto") return null;
    try {
      return (
        new Intl.DisplayNames([i18n.language], { type: "language" }).of(
          codeLangue,
        ) ?? codeLangue
      );
    } catch (e) {
      console.error("fenetres: language name unknown", codeLangue, e);
      return codeLangue;
    }
  })();
  // One line, one dot: a dictation first, then a meeting, then the engine.
  const enReunion = enregistrement !== null && phase === "hidden";
  const message = (() => {
    switch (hud?.phase.state) {
      case "listening":
        return t("panneau.ecoute");
      case "transcribing":
        return t("panneau.transcription");
      case "formatting":
        return `${hud.mode_name ? nomMode(hud.mode_name) : t("hud.miseEnForme")}…`;
      case "error":
        return phraseErreur(hud.phase.message);
    }
    if (enregistrement)
      return enregistrement.paused
        ? t("panneau.reunionEnPause")
        : t("panneau.reunionEnCours");
    switch (moteur?.status.state) {
      case "missing":
        return t("panneau.sansModele");
      case "loading":
        return t("panneau.chargement");
      case "busy":
        return t("panneau.occupe");
      case "failed":
        return t("panneau.echecModele");
      default:
        return langue
          ? t("panneau.pretEn", {
              // French writes a language in lower case, English capitalised.
              langue: i18n.language.startsWith("fr")
                ? langue.toLowerCase()
                : langue,
            })
          : t("panneau.pret");
    }
  })();
  // Secure Input: only when a shortcut is actually blocked (SecureInputWarning.tsx).
  const bloques = secureInput
    ? new Set([
        ...secureInput.uncovered_bindings,
        ...secureInput.degraded_bindings,
      ]).size
    : 0;
  const alerteSecureInput = (() => {
    if (!secureInput) return null;
    const nom = secureInput.culprit_name;
    if (secureInput.sustained && bloques > 0)
      return nom !== null
        ? tCommun("secureInput.blockedWithCulprit", {
            name: nom,
            count: bloques,
          })
        : tCommun("secureInput.blockedNoCulprit", { count: bloques });
    if (secureInput.recorder_blocked)
      return nom !== null
        ? tCommun("secureInput.recorderBlockedWithCulprit", { name: nom })
        : tCommun("secureInput.recorderBlockedNoCulprit");
    return null;
  })();
  const ecarter = (n: Notice) => {
    setNotices((liste) =>
      liste.filter((m) => m.source !== n.source || m.code !== n.code),
    );
    commands.dismissNotice(n.source, n.code).catch((e: unknown) => {
      console.error("fenetres: dismiss_notice threw", e);
      surEchec(String(e));
    });
  };
  const touche =
    libelleRaccourci(
      reglages?.bindings?.transcribe?.current_binding,
      mac,
      i18n.language,
    ) ?? t("hud.laTouche");
  const geste =
    reglages?.shortcut_activation === "toggle"
      ? t("panneau.gesteBascule", { touche })
      : t("panneau.gesteMaintien", { touche });
  const actifId = actif ?? modes[0]?.id ?? null;
  const modeActif = modes.find((m) => m.id === actifId) ?? null;
  const iconeMode = (m: Mode) => (
    <span
      aria-hidden
      className="flex size-[18px] shrink-0 items-center justify-center rounded-icone bg-surface-piste text-encre-titre"
    >
      <Icone symbole={ICONES_MODES[m.icon ?? ""] ?? "mic"} cote={12} />
    </span>
  );
  const aujourdhui = new Date().toDateString();
  const quand = (d: Dictation) => {
    const date = new Date(d.timestamp * 1000);
    return new Intl.DateTimeFormat(
      i18n.language,
      date.toDateString() === aujourdhui
        ? { hour: "2-digit", minute: "2-digit" }
        : { day: "numeric", month: "short" },
    ).format(date);
  };
  const plus: ElementMenu[] = [
    {
      libelle: modele(moteur?.model_name),
      action: () => void ouvrir({ screen: "models", project_id: null }),
    },
    {
      libelle: t("panneau.langue", {
        langue: langue ?? t("panneau.langueAuto"),
      }),
      action: () => void ouvrir({ screen: "settings", project_id: null }),
    },
    ...(mac
      ? [
          {
            libelle: t("panneau.misesAJour"),
            action: () => {
              void ouvrir({ screen: "settings", project_id: "apropos" });
              void lancer("check_for_update", commands.checkForUpdate());
            },
          },
        ]
      : []),
  ];
  function modele(nom: string | null | undefined) {
    return nom ? t("panneau.modele", { nom }) : t("panneau.modeleAucun");
  }

  return (
    <div
      data-fenetre="panneau"
      role="dialog"
      aria-label={t("panneau.nom")}
      className="surface-taillee flex max-h-screen w-full flex-col gap-large rounded-carte p-large text-corps text-encre-corps"
      style={{ maxWidth: LARGEUR_PANNEAU }}
    >
      {/* The alerts, before anything else: they stay until settled */}
      {(alerteSecureInput !== null || notices.length > 0) && (
        <section
          aria-label={t("panneau.alertes")}
          className="flex flex-col gap-petit"
        >
          {alerteSecureInput !== null && (
            <Bandeau message={alerteSecureInput} />
          )}
          {notices.map((n) => {
            const affichage = noticeDisplay(n.code);
            const ecran = affichage.rubrique
              ? ECRAN_DE[affichage.rubrique]
              : undefined;
            return (
              <Bandeau
                key={`${n.source}-${n.code}`}
                message={tCommun(affichage.title)}
                actions={
                  <>
                    {ecran && (
                      <Bouton
                        variante="fantome"
                        className="px-petit"
                        onClick={() =>
                          void ouvrir({ screen: ecran, project_id: null })
                        }
                      >
                        {t("panneau.voir")}
                      </Bouton>
                    )}
                    <Bouton
                      variante="icone"
                      aria-label={t("panneau.ecarter")}
                      title={t("panneau.ecarter")}
                      icone={<Icone symbole="xmark" cote={14} />}
                      onClick={() => ecarter(n)}
                    />
                  </>
                }
              />
            );
          })}
        </section>
      )}

      {/* The one status line */}
      <section className="flex flex-col gap-petit">
        <div className="flex items-start gap-petit">
          <span
            aria-hidden
            data-point={enReunion ? "meeting" : (repos ?? phase)}
            className={cx(
              "mt-[5px] size-2 shrink-0 rounded-full",
              enReunion && !enregistrement?.paused && "bg-ambre-repli",
              enReunion && enregistrement?.paused && "bg-encre-second",
              !enReunion && repos === "ready" && "bg-accent-obsidienne",
              !enReunion && repos === "missing" && "bg-encre-eteinte",
              !enReunion &&
                (repos === "loading" || repos === "busy") &&
                "bg-encre-second",
              !enReunion && repos === "failed" && "bg-encre-titre",
              phase === "listening" && "bg-ambre-repli",
              (phase === "transcribing" || phase === "formatting") &&
                "bg-encre-second",
              phase === "error" && "bg-encre-titre",
            )}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-fin">
            <p className="font-medium text-encre-titre">{message}</p>
            {!enregistrement && (
              <p className="text-second text-encre-second">{geste}</p>
            )}
          </div>
          {enregistrement && (
            <span className="shrink-0 font-medium tabular-nums text-encre-titre">
              {horloge(enregistrement.elapsed_secs)}
            </span>
          )}
        </div>
        {echec && <Bandeau message={echec} />}
      </section>

      {/* The main action: record a meeting, or stop it */}
      {enregistrement ? (
        <section className="flex flex-col gap-moyen">
          <div className="flex items-center gap-large text-mention text-encre-second">
            {niveaux?.mic_level !== null && (
              <Niveau
                libelle={t("panneau.moi")}
                valeur={niveaux?.mic_level ?? 0}
                teinte="bg-ambre-repli"
              />
            )}
            <Niveau
              libelle={t("panneau.autres")}
              valeur={niveaux?.others_level ?? 0}
              teinte="bg-voix-2"
            />
          </div>
          <div className="flex gap-demi">
            <Bouton
              variante="plein"
              className="min-w-0 flex-1"
              aria-label={t("panneau.arreter")}
              title={t("panneau.arreter")}
              icone={
                <Icone symbole="stop" cote={12} className="fill-current" />
              }
              onClick={() =>
                void lancer(
                  "stop_meeting_recording",
                  commands.stopMeetingRecording(),
                ).then(() =>
                  lancer("close_window", commands.closeWindow("panneau")),
                )
              }
            >
              {t("panneau.arreterCourt")}
            </Bouton>
            <Bouton
              className="px-petit"
              title={t("panneau.repereAide")}
              icone={<Icone symbole="flag" cote={14} />}
              onClick={() =>
                void lancer("add_meeting_marker", commands.addMeetingMarker())
              }
            >
              {t("panneau.repere")}
            </Bouton>
            <Bouton
              className="px-petit"
              title={t("panneau.carnetAide")}
              icone={<Icone symbole="note.text" cote={14} />}
              onClick={() =>
                void lancer(
                  "close_window",
                  commands.closeWindow("panneau"),
                ).then(() =>
                  lancer("open_window", commands.openWindow("carnet")),
                )
              }
            >
              {t("panneau.carnet")}
            </Bouton>
          </div>
        </section>
      ) : (
        <div className="flex gap-petit">
          <Bouton
            variante="plein"
            className="min-w-0 flex-1"
            title={t("panneau.enregistrerAide")}
            icone={<Icone symbole="record.circle" cote={14} />}
            onClick={() =>
              void lancer(
                "start_meeting",
                commands.startMeeting({
                  title: null,
                  app: null,
                  microphone: true,
                }),
              ).then((ok) =>
                ok === undefined
                  ? undefined
                  : lancer("close_window", commands.closeWindow("panneau")),
              )
            }
          >
            {t("panneau.enregistrer")}
          </Bouton>
          <Bouton
            variante="icone"
            aria-label={t("panneau.fichierAide")}
            title={t("panneau.fichierAide")}
            icone={<Icone symbole="doc.badge.plus" cote={15} />}
            onClick={() =>
              void ouvrir({ screen: "transcriptions", project_id: null })
            }
          />
        </div>
      )}

      {/* The active mode */}
      {modeActif && (
        <Menu
          titre={t("panneau.modeActif", { nom: nomMode(modeActif.name) })}
          pleineLargeur
          declencheur={
            <span className="flex min-w-0 flex-1 items-center gap-petit">
              {iconeMode(modeActif)}
              <span className="text-encre-second">{t("panneau.mode")}</span>
              <span className="truncate font-medium text-encre-titre">
                {nomMode(modeActif.name)}
              </span>
            </span>
          }
          elements={modes.map((m) => ({
            libelle: nomMode(m.name),
            icone:
              m.id === actifId ? (
                <Icone symbole="checkmark" cote={14} />
              ) : (
                <span aria-hidden className="size-[14px]" />
              ),
            action: () =>
              void lancer("set_active_mode", commands.setActiveMode(m.id)).then(
                (r) => r === undefined || setActif(m.id),
              ),
          }))}
        />
      )}

      {/* The last dictations */}
      {dernieres.length > 0 && (
        <section
          className="-mx-petit flex flex-col"
          aria-labelledby="panneau-dernieres"
        >
          <div className="flex items-baseline justify-between px-petit pb-serre">
            <Legende id="panneau-dernieres">{t("panneau.dernieres")}</Legende>
            <button
              type="button"
              onClick={() =>
                void ouvrir({ screen: "dictations", project_id: null })
              }
              className="focus-contour -my-serre inline-flex min-h-6 cursor-pointer items-center rounded-touche text-second text-accent-obsidienne hover:text-eclat-comete"
            >
              {t("panneau.toutVoir")}
            </button>
          </div>
          <ul className="flex flex-col">
            {dernieres.map((d) => (
              <li
                key={d.id}
                className="group flex h-8 items-center gap-petit rounded-controle px-petit hover:bg-surface-survol focus-within:bg-surface-survol"
              >
                <button
                  type="button"
                  title={t("panneau.ouvrirDictees")}
                  onClick={() =>
                    void ouvrir({ screen: "dictations", project_id: null })
                  }
                  className="focus-contour min-w-0 flex-1 cursor-pointer self-stretch truncate rounded-touche text-left text-encre-titre"
                >
                  {aPlat(d.text)}
                </button>
                <span className="shrink-0 text-second tabular-nums text-encre-second group-hover:hidden group-focus-within:hidden">
                  {quand(d)}
                </span>
                <button
                  type="button"
                  aria-label={
                    copie === d.id ? t("panneau.copie") : t("panneau.copier")
                  }
                  title={t("panneau.copierAide")}
                  onClick={() =>
                    void lancer(
                      "copy_dictation",
                      commands.copyDictation(d.id, false),
                    ).then((r) => r === undefined || setCopie(d.id))
                  }
                  className={cx(
                    "focus-contour size-6 shrink-0 cursor-pointer items-center justify-center rounded-touche bg-surface-selection text-encre-titre group-hover:flex group-focus-within:flex",
                    copie === d.id ? "flex" : "hidden",
                  )}
                >
                  {copie === d.id ? (
                    <Icone symbole="checkmark" cote={12} />
                  ) : (
                    <Icone symbole="doc.on.doc" cote={12} />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Footer */}
      <footer className="flex flex-col gap-moyen">
        <hr className="-mx-large m-0 h-px border-0 bg-arete-filet" />
        {confirmerQuitter && (
          <div role="alert" className="flex flex-col gap-petit">
            <p className="text-corps text-encre-titre">
              {reunions?.recording
                ? t("panneau.quitterEnregistrement")
                : t("panneau.quitterTraitement")}
            </p>
            <div className="flex justify-end gap-petit">
              <Bouton onClick={() => setConfirmerQuitter(false)}>
                {t("panneau.annuler")}
              </Bouton>
              <Bouton onClick={() => void quitter(true)}>
                {t("panneau.quitterQuandMeme")}
              </Bouton>
            </div>
          </div>
        )}
        <div className="-my-serre flex items-center gap-serre">
          <Bouton variante="fantome" onClick={() => void ouvrir(null)}>
            <span className="text-encre-titre">
              {t("panneau.ouvrirKlythi")}
            </span>
            <Touches libelle={mac ? "⌘0" : "Ctrl+0"} compacte />
          </Bouton>
          <span className="flex-1" />
          <Menu
            titre={t("panneau.plus")}
            icone={<Icone symbole="ellipsis.circle" cote={15} />}
            alignement="droite"
            versLeHaut
            elements={plus}
          />
          <Bouton
            variante="icone"
            aria-label={t("panneau.reglages")}
            title={t("panneau.reglagesAide", {
              raccourci: mac ? "⌘," : "Ctrl+,",
            })}
            icone={<Icone symbole="gearshape" cote={14} />}
            onClick={() =>
              void ouvrir({ screen: "settings", project_id: null })
            }
          />
          <Bouton
            variante="icone"
            aria-label={t("panneau.quitter")}
            title={t("panneau.quitterAide", {
              raccourci: mac ? "⌘Q" : "Ctrl+Q",
            })}
            icone={<Icone symbole="power" cote={14} />}
            onClick={() => void quitter()}
          />
        </div>
      </footer>
    </div>
  );
};

/** Height of each of a level's bars, out of 1. */
const BARRES = [0.45, 0.7, 1, 0.8, 0.6, 0.45, 0.3] as const;

/** A track's level: seven bars, lit up to the level. */
const Niveau = ({
  libelle,
  valeur,
  teinte,
}: {
  libelle: string;
  valeur: number;
  teinte: string;
}) => {
  const allumees = Math.round(Math.min(Math.max(valeur, 0), 1) * BARRES.length);
  return (
    <span className="flex items-center gap-demi">
      {libelle}
      <span
        aria-hidden
        data-jauge
        className="flex h-[18px] items-center gap-fin"
      >
        {BARRES.map((h, i) => (
          <span
            key={i}
            data-eteinte={i >= allumees || undefined}
            className={cx(
              "w-[3px] rounded-full",
              i < allumees ? teinte : "bg-surface-piste",
            )}
            style={{ height: Math.max(3, 18 * h) }}
          />
        ))}
      </span>
    </span>
  );
};
