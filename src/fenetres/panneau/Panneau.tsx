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
  Marque,
  Touche,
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
import { PixelMeter } from "../hud/PixelMeter";
import {
  useMouvementReduit,
  useNiveauxReunion,
  type NiveauPiste,
} from "../niveauxReunion";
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
  const [dernieres, setDernieres] = useState<Dictation[] | null>(null);
  const [pastille, setPastille] = useState<PastilleState | null>(null);
  const niveaux = useNiveauxReunion(pastille);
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
    ).then((n) => n && setPastille(n));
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
  useEvenement(events.pastilleState, setPastille);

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
      case "copied":
        return t("panneau.copie");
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
  // Split on the placeholder, never on a user's shortcut (possibly a
  // single letter which is also present in the surrounding sentence).
  const keySlot = "{{touche}}";
  const geste = t(
    reglages?.shortcut_activation === "toggle"
      ? "panneau.gesteBascule"
      : "panneau.gesteMaintien",
    { touche: keySlot },
  ).split(keySlot);
  const actifId = actif ?? modes[0]?.id ?? null;
  const modeActif = modes.find((m) => m.id === actifId) ?? null;
  const modeFor = (d: Dictation) => modes.find((m) => m.name === d.mode_name);
  const iconeMode = (m: Mode | undefined, small = false) => (
    <span
      aria-hidden
      className={cx(
        "flex shrink-0 items-center justify-center rounded-icone",
        small ? "size-4 text-accent" : "size-7 bg-accent/10 text-accent",
      )}
    >
      <Icone symbole={ICONES_MODES[m?.icon ?? ""] ?? "mic"} cote={16} />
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
      className={cx(
        "surface-taillee grain-trame flex h-screen max-h-[434px] w-full flex-col overflow-hidden rounded-carte text-corps text-encre-corps before:h-20 before:w-36",
        (enReunion || !repos) && "before:opacity-attente",
      )}
      style={{ maxWidth: LARGEUR_PANNEAU }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-large">
        {/* The alerts, before anything else: they stay until settled */}
        {(alerteSecureInput !== null || notices.length > 0) && (
          <section
            aria-label={t("panneau.alertes")}
            className="flex flex-col gap-petit pt-moyen"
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
        <section className="flex min-h-20 flex-col justify-center gap-serre py-moyen">
          <div className="flex items-start gap-petit">
            <span
              aria-hidden
              data-point={enReunion ? "meeting" : (repos ?? phase)}
              className={cx(
                "mt-petit ml-serre size-2 shrink-0 rounded-full",
                enReunion &&
                  !enregistrement?.paused &&
                  "bg-ambre-repli ring-3 ring-ambre-repli/15",
                enReunion && enregistrement?.paused && "bg-encre-second",
                !enReunion &&
                  repos === "ready" &&
                  "bg-succes ring-3 ring-succes/15",
                !enReunion && repos === "missing" && "bg-encre-eteinte",
                !enReunion &&
                  (repos === "loading" || repos === "busy") &&
                  "bg-encre-second",
                !enReunion && repos === "failed" && "bg-erreur",
                phase === "listening" &&
                  "bg-ambre-repli ring-3 ring-ambre-repli/15",
                (phase === "transcribing" || phase === "formatting") &&
                  "bg-encre-second",
                phase === "copied" && "bg-succes",
                phase === "error" && "bg-erreur",
              )}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-fin">
              <div role="status">
                <h1 className="font-display text-titre-section tracking-tight text-encre-titre">
                  {message}
                </h1>
              </div>
              {!enregistrement && (
                <p className="text-second text-encre-second">
                  {geste.map((part, i) => (
                    <span key={i}>
                      {i > 0 &&
                        (mac ? (
                          <Touches libelle={touche} compacte />
                        ) : (
                          <Touche libelle={touche} compacte />
                        ))}
                      {part}
                    </span>
                  ))}
                </p>
              )}
            </div>
            {enregistrement && (
              <span className="shrink-0 pt-fin font-mono tabular-nums text-encre-titre">
                {horloge(enregistrement.elapsed_secs)}
              </span>
            )}
          </div>
          {enregistrement && (
            <div className="flex items-center gap-moyen text-second text-encre-second">
              {niveaux.moi && (
                <Niveau libelle={t("panneau.moi")} piste={niveaux.moi} mic />
              )}
              <Niveau libelle={t("panneau.autres")} piste={niveaux.autres} />
            </div>
          )}
          {echec && <Bandeau message={echec} />}
        </section>

        {/* The main action: record a meeting, or stop it */}
        <div className="flex flex-col gap-petit [--spacing-controle:40px]">
          {enregistrement ? (
            <div className="grid grid-cols-3 gap-demi [&>button]:px-serre! [&>button]:text-second!">
              <Bouton
                variante="plein"
                className="min-w-0 bg-erreur! text-fond! hover:opacity-appui"
                data-stop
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
                className="bg-surface-repos!"
                aria-label={t("panneau.fichierAide")}
                title={t("panneau.fichierAide")}
                icone={
                  <Icone
                    symbole="doc.badge.plus"
                    className="text-accent"
                    cote={18}
                  />
                }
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
                  {iconeMode(modeActif, true)}
                  <span className="text-encre-second">{t("panneau.mode")}</span>
                  <span className="ml-auto truncate font-semibold text-encre-titre">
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
                  void lancer(
                    "set_active_mode",
                    commands.setActiveMode(m.id),
                  ).then((r) => r === undefined || setActif(m.id)),
              }))}
            />
          )}
        </div>

        {/* The last dictations */}
        {dernieres && (
          <section
            className="mt-large flex flex-col border-t border-arete-filet pt-petit"
            aria-labelledby="panneau-dernieres"
          >
            <div className="flex min-h-8 items-center justify-between">
              <h2
                className="font-semibold text-encre-titre"
                id="panneau-dernieres"
              >
                {t("panneau.dernieres")}
              </h2>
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
            {dernieres.length === 0 && (
              <p className="px-moyen py-bloc text-center text-balance text-encre-second">
                {t("panneau.vide")}
              </p>
            )}
            <ul className="flex flex-col">
              {dernieres.map((d) => (
                <li
                  key={d.id}
                  className="group mouvement-vif -mx-petit flex min-h-12 items-center gap-serre rounded-controle px-petit transition-colors hover:bg-surface-survol focus-within:bg-surface-survol"
                >
                  <button
                    type="button"
                    title={t("panneau.ouvrirDictees")}
                    onClick={() =>
                      void ouvrir({ screen: "dictations", project_id: null })
                    }
                    className="focus-contour flex min-w-0 flex-1 cursor-pointer items-center gap-petit self-stretch rounded-touche text-left text-encre-titre"
                  >
                    {iconeMode(modeFor(d))}
                    <span className="min-w-0">
                      <span className="block truncate">{aPlat(d.text)}</span>
                      <span className="block truncate text-second text-encre-second">
                        {d.app_name || (d.mode_name && nomMode(d.mode_name))}
                      </span>
                    </span>
                  </button>
                  <span className="relative flex min-w-12 shrink-0 justify-end">
                    <time
                      className={cx(
                        "mouvement-vif font-mono text-second tracking-tight text-encre-second transition-opacity group-hover:opacity-0 group-focus-within:opacity-0 pointer-coarse:opacity-0",
                        copie === d.id && "opacity-0",
                      )}
                    >
                      {quand(d)}
                    </time>
                    <button
                      type="button"
                      aria-label={
                        copie === d.id
                          ? t("panneau.copie")
                          : t("panneau.copier")
                      }
                      title={t("panneau.copierAide")}
                      onClick={() =>
                        void lancer(
                          "copy_dictation",
                          commands.copyDictation(d.id, false),
                        ).then((r) => r === undefined || setCopie(d.id))
                      }
                      className={cx(
                        "focus-contour mouvement-vif absolute top-1/2 right-0 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-controle transition-opacity hover:bg-surface-selection group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100",
                        copie === d.id
                          ? "text-succes"
                          : "text-accent opacity-0",
                      )}
                    >
                      {copie === d.id ? (
                        <Icone symbole="checkmark" cote={16} />
                      ) : (
                        <Icone symbole="doc.on.doc" cote={16} />
                      )}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {/* Keep app controls reachable when several alerts fill the panel. */}
      <footer className="flex shrink-0 flex-col gap-moyen border-t border-arete-filet bg-fond/30 p-petit">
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
        <div className="flex items-center gap-fin [--spacing-controle:36px]">
          <Bouton
            variante="fantome"
            icone={
              <Marque symboleSeul className="text-titre-section text-accent" />
            }
            onClick={() => void ouvrir(null)}
          >
            <span className="text-encre-titre">
              {t("panneau.ouvrirKlythi")}
            </span>
            <Touche libelle={mac ? "⌘0" : "Ctrl+0"} compacte />
          </Bouton>
          <span className="flex-1" />
          <Menu
            titre={t("panneau.plus")}
            icone={<Icone symbole="ellipsis.circle" cote={16} />}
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
            icone={<Icone symbole="gearshape" cote={16} />}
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
            icone={<Icone symbole="power" cote={16} />}
            onClick={() => void quitter()}
          />
        </div>
      </footer>
    </div>
  );
};

/** A track's sound, as the dictation bubble draws it. */
const Niveau = ({
  libelle,
  piste,
  mic = false,
}: {
  libelle: string;
  piste: NiveauPiste;
  mic?: boolean;
}) => {
  const reduit = useMouvementReduit();
  return (
    <span className="flex min-w-0 flex-1 items-center gap-serre">
      <Icone
        symbole={mic ? "mic" : "person.2"}
        cote={14}
        className={mic ? "text-succes" : "text-accent"}
      />
      {libelle}
      <span className="flex min-w-0 flex-1 rounded-controle bg-(--hud-fond) p-serre">
        <PixelMeter
          samples={piste.onde}
          level={piste.niveau}
          still={reduit}
          format="short"
        />
      </span>
    </span>
  );
};
