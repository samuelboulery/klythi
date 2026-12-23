// Meeting carnet, the `carnet` window (Mac: Carnet.swift, VueCarnet): the
// pastille's panel, opened against it by its notes button, its microphone
// or the shortcut. Notes typed during the recording, each kept at its
// moment, and the markers, with the button that adds one. As on the Mac a
// line is neither edited nor deleted. With the live transcript on
// (`meeting.live_transcript`), a first tab shows what Moi and Autres say, a
// few seconds behind, among the notes and markers: a preview, the meeting
// is transcribed again after the stop.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  commands,
  events,
  type ApiError,
  type KlythiSettings,
  type LiveTranscript,
  type NotebookLine,
  type PastilleState,
} from "@/bindings";
import { Bandeau, ChampTexte, Icone, Onglets, PanneauOnglet, cx } from "@/ui";
import { BoutonPastille } from "../BoutonPastille";
import { estMac, executer, phraseEchec, useEvenement } from "../commun";
import {
  aUnDirect,
  filDirect,
  libelleRaccourci,
  raccourcisReunion,
  trierCarnet,
} from "../regles";
import { suivreDirect } from "./direct";
import { horloge } from "@/lib/duree";

/** Between the header and the field: the lines, whatever the view. */
const CORPS = "flex min-h-0 flex-1 flex-col px-large";

export const Carnet = () => {
  const { t, i18n } = useTranslation("fenetres");
  const [lignes, setLignes] = useState<NotebookLine[]>([]);
  const [klythi, setKlythi] = useState<KlythiSettings | null>(null);
  const [saisie, setSaisie] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [echec, setEchec] = useState<string | null>(null);
  const [etat, setEtat] = useState<PastilleState | null>(null);
  const [direct, setDirect] = useState<LiveTranscript | null>(null);
  const [onglet, setOnglet] = useState<"direct" | "notes">("direct");
  const idVues = useId();
  const champ = useRef<HTMLInputElement>(null);
  const fin = useRef<HTMLLIElement>(null);
  const mac = estMac();

  const surEchec = (e: ApiError | string) => setEchec(phraseEchec(t, e));

  useEffect(() => {
    void executer(
      "get_meeting_notebook",
      commands.getMeetingNotebook(),
      surEchec,
    ).then((l) => l && setLignes(trierCarnet(l)));
    void executer(
      "get_klythi_settings",
      commands.getKlythiSettings(),
      surEchec,
    ).then((m) => m && setKlythi(m));
    void executer(
      "get_pastille_state",
      commands.getPastilleState(),
      surEchec,
    ).then((e) => e && setEtat(e));
    void executer(
      "get_meeting_transcript",
      commands.getMeetingTranscript(),
      surEchec,
    ).then((d) => d && setDirect(d));
    // The carnet takes the keyboard when it opens (Carnet.swift, onAppear).
    champ.current?.focus();
    const reprendre = () => champ.current?.focus();
    window.addEventListener("focus", reprendre);
    return () => window.removeEventListener("focus", reprendre);
    // Read once at mount; events keep it current.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once at mount; events keep it current
  }, []);

  useEvenement(events.notebookChanged, (n) => setLignes(trierCarnet(n.lines)));
  useEvenement(events.klythiSettingsChanged, (m) => setKlythi(m.settings));
  useEvenement(events.pastilleState, setEtat);
  useEvenement(events.liveTranscript, (d) =>
    setDirect((avant) => suivreDirect(avant, d)),
  );

  const avecDirect = aUnDirect(direct);
  const vue = avecDirect ? onglet : "notes";
  const paroles = direct?.lines ?? [];
  const fil = filDirect(paroles, lignes);
  const enAttente = (direct?.pending.length ?? 0) > 0;

  // The last line stays in sight; each new line scrolls back to it.
  useEffect(() => {
    fin.current?.scrollIntoView?.({ block: "end" });
  }, [lignes.length, paroles.length, enAttente, vue]);

  const raccourci =
    libelleRaccourci(klythi?.meeting.notebook_shortcut, mac, i18n.language) ??
    libelleRaccourci(raccourcisReunion(mac).carnet, mac, i18n.language);
  const repere =
    libelleRaccourci(klythi?.meeting.marker_shortcut, mac, i18n.language) ??
    libelleRaccourci(raccourcisReunion(mac).repere, mac, i18n.language);
  const enPause = etat?.shape.shape === "paused";

  const fermer = () =>
    executer("close_window", commands.closeWindow("carnet"), surEchec);

  const noter = async () => {
    const texte = saisie.trim();
    if (!texte || envoi) return;
    setEnvoi(true);
    setEchec(null);
    const ligne = await executer(
      "add_meeting_note",
      commands.addMeetingNote(texte),
      surEchec,
    );
    setEnvoi(false);
    // The text stays in the field when the note was refused: nothing is lost.
    if (ligne) {
      setSaisie("");
      setLignes((avant) =>
        avant.some((l) => l.id === ligne.id)
          ? avant
          : trierCarnet([...avant, ligne]),
      );
    }
  };

  const touche = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void noter();
    }
  };

  const poserRepere = () => {
    setEchec(null);
    void executer(
      "add_meeting_marker",
      commands.addMeetingMarker(),
      surEchec,
    ).then((ligne) => {
      if (ligne)
        setLignes((avant) =>
          avant.some((l) => l.id === ligne.id)
            ? avant
            : trierCarnet([...avant, ligne]),
        );
    });
  };

  const ligneCarnet = (ligne: NotebookLine) => (
    <li
      key={ligne.id}
      data-ligne={ligne.text === null ? "repere" : "note"}
      className="flex items-start gap-petit rounded-controle bg-accent/7 px-moyen py-2.5"
    >
      <span
        aria-hidden
        className={cx(
          "flex pt-fin",
          ligne.text === null ? "text-ambre-repli" : "text-accent",
        )}
      >
        <Icone symbole={ligne.text === null ? "flag" : "note.text"} cote={16} />
      </span>
      <span className="min-w-0 flex-1 select-text text-corps wrap-anywhere text-encre-corps">
        {ligne.text ?? t("carnet.repere")}
      </span>
      <span className="text-second font-mono tabular-nums text-encre-second">
        {horloge(ligne.position_ms / 1000)}
      </span>
    </li>
  );

  const corps = (
    <>
      {vue === "notes" && lignes.length === 0 && (
        <p className="py-bloc text-center text-second text-encre-second">
          {t("carnet.invite")}
        </p>
      )}
      {vue === "direct" && fil.length === 0 && !enAttente && (
        <p className="py-bloc text-center text-second text-encre-second">
          {t("carnet.directInvite")}
        </p>
      )}
      {vue === "direct" && direct?.failed && (
        <div className="pb-petit">
          <Bandeau message={t("carnet.directEchec")} />
        </div>
      )}
      <ol
        tabIndex={0}
        aria-label={vue === "direct" ? t("carnet.direct") : t("carnet.lignes")}
        className={cx(
          "focus-contour flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain py-moyen mask-[linear-gradient(to_bottom,transparent,currentColor_14px)] focus-visible:mask-none",
          vue === "direct" ? "gap-3.5" : "gap-moyen",
        )}
      >
        {vue === "notes" && lignes.map(ligneCarnet)}
        {vue === "direct" &&
          fil.map((entree) =>
            entree.genre === "carnet" ? (
              ligneCarnet(entree.ligne)
            ) : (
              <LigneParole
                key={`p${entree.ligne.id}`}
                qui={entree.ligne.track}
                texte={entree.ligne.text}
                ms={entree.ligne.start_ms}
              />
            ),
          )}
        {vue === "direct" && direct?.behind && (
          <li className="text-second text-encre-second">
            {t("carnet.directRetard")}
          </li>
        )}
        {vue === "direct" && enAttente && (
          <li
            data-attente
            className="flex items-center gap-petit text-second text-encre-second"
          >
            <span aria-hidden className="flex gap-serre">
              <span className="size-1 bg-encre-second" />
              <span className="size-1 bg-encre-second" />
              <span className="size-1 bg-encre-second" />
            </span>
            {t("carnet.directAttente")}
          </li>
        )}
        <li ref={fin} aria-hidden className="h-0" />
      </ol>
    </>
  );

  return (
    <div
      data-fenetre="carnet"
      role="region"
      aria-label={t("carnet.nom")}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          void fermer();
        }
      }}
      className="surface-taillee flex h-screen w-screen flex-col overflow-hidden rounded-carte text-encre-corps"
    >
      <header className="flex h-14 shrink-0 items-center gap-petit pl-large pr-petit">
        <span
          aria-hidden
          className={cx(
            "size-2 shrink-0",
            enPause
              ? "bg-encre-second"
              : "bg-ambre-repli ring-4 ring-ambre-repli/10",
          )}
        />
        <h1 className="text-nom font-semibold tracking-tight text-encre-titre">
          {avecDirect ? t("carnet.reunion") : t("carnet.titre")}
        </h1>
        {etat && (
          <span
            role="timer"
            aria-label={t("pastille.duree")}
            className={cx(
              "text-corps font-mono tabular-nums",
              enPause ? "text-encre-second" : "text-ambre-repli",
            )}
          >
            {horloge(etat.elapsed_secs)}
          </span>
        )}
        <span className="flex-1" />
        <BoutonPastille
          symbole="xmark"
          large
          titre={t("carnet.fermer")}
          aide={t("carnet.fermerAide", { raccourci })}
          onClick={() => void fermer()}
        />
      </header>
      {avecDirect && (
        <div className="px-large">
          <Onglets
            segmente
            id={idVues}
            aria-label={t("carnet.vues")}
            valeur={vue}
            onChange={setOnglet}
            options={[
              { valeur: "direct", libelle: t("carnet.direct") },
              {
                valeur: "notes",
                libelle: t("carnet.notesCompte", { compte: lignes.length }),
              },
            ]}
          />
        </div>
      )}
      {avecDirect ? (
        <PanneauOnglet id={idVues} valeur={vue} className={CORPS}>
          {corps}
        </PanneauOnglet>
      ) : (
        <div className={CORPS}>{corps}</div>
      )}
      {echec && (
        <div className="px-large pb-petit">
          <Bandeau message={echec} />
        </div>
      )}
      <div className="flex items-center gap-petit border-t border-arete-filet p-petit [--spacing-controle:42px]">
        <ChampTexte
          ref={champ}
          compacte
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          onKeyDown={touche}
          aria-label={t("carnet.note")}
          placeholder={t("carnet.noteInvite")}
          className="min-w-0 flex-1 text-second"
        />
        <BoutonPastille
          symbole="flag"
          large
          titre={t("pastille.poserRepere")}
          aide={t("pastille.poserRepereAide", { raccourci: repere })}
          disabled={enPause}
          onClick={poserRepere}
        />
      </div>
    </div>
  );
};

/** Green for the microphone, blue for computer sound, as in the two meters. */
const LigneParole = ({
  qui,
  texte,
  ms,
}: {
  qui: string;
  texte: string;
  ms: number;
}) => {
  const { t } = useTranslation("fenetres");
  const moi = qui === "Moi";
  return (
    <li data-ligne="parole" className="flex flex-col gap-fin">
      <span
        className={cx(
          "flex items-center gap-demi text-second font-semibold",
          moi ? "text-succes" : "text-accent",
        )}
      >
        <Icone symbole={moi ? "mic" : "person.2"} cote={16} />
        {moi ? t("panneau.moi") : t("panneau.autres")}
        <span className="font-mono font-normal tabular-nums text-encre-second">
          {horloge(ms / 1000)}
        </span>
      </span>
      <span className="select-text text-corps wrap-anywhere text-encre-corps">
        {texte}
      </span>
    </li>
  );
};
