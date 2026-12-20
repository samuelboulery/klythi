// Meeting carnet, the `carnet` window (Mac: Carnet.swift, VueCarnet): the
// pastille's panel, opened against it by its notes button, its microphone
// or the shortcut. Notes typed during the recording, each kept at its
// moment, and the markers, with the button that adds one. As on the Mac a
// line is neither edited nor deleted. The live transcript is not there yet.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  commands,
  events,
  type ApiError,
  type KlythiSettings,
  type NotebookLine,
  type PastilleState,
} from "@/bindings";
import { Bandeau, Icone, cx } from "@/ui";
import { BoutonPastille } from "../BoutonPastille";
import { estMac, executer, phraseEchec, useEvenement } from "../commun";
import { libelleRaccourci, trierCarnet } from "../regles";
import { horloge } from "@/lib/duree";

export const Carnet = () => {
  const { t, i18n } = useTranslation("fenetres");
  const [lignes, setLignes] = useState<NotebookLine[]>([]);
  const [klythi, setKlythi] = useState<KlythiSettings | null>(null);
  const [saisie, setSaisie] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [echec, setEchec] = useState<string | null>(null);
  const [etat, setEtat] = useState<PastilleState | null>(null);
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
    // The carnet takes the keyboard when it opens (Carnet.swift, onAppear).
    champ.current?.focus();
    const reprendre = () => champ.current?.focus();
    window.addEventListener("focus", reprendre);
    return () => window.removeEventListener("focus", reprendre);
    // Read once at mount; events keep it current.
  }, []);

  useEvenement(events.notebookChanged, (n) => setLignes(trierCarnet(n.lines)));
  useEvenement(events.klythiSettingsChanged, (m) => setKlythi(m.settings));
  useEvenement(events.pastilleState, setEtat);

  // The last line stays in sight; each new note or marker scrolls back to it.
  useEffect(() => {
    fin.current?.scrollIntoView?.({ block: "end" });
  }, [lignes.length]);

  const raccourci =
    libelleRaccourci(klythi?.meeting.notebook_shortcut, mac, i18n.language) ??
    (mac ? "⌥N" : "Alt+N");
  const repere =
    libelleRaccourci(klythi?.meeting.marker_shortcut, mac, i18n.language) ??
    (mac ? "⌥M" : "Alt+M");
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
      <header className="flex h-12 shrink-0 items-center gap-petit pl-large pr-petit">
        <span
          aria-hidden
          className={cx(
            "size-2 shrink-0 rounded-full",
            enPause ? "bg-encre-second" : "bg-ambre-repli",
          )}
        />
        <h1 className="text-corps font-semibold text-encre-titre">
          {t("carnet.titre")}
        </h1>
        {etat && (
          <span
            aria-label={t("pastille.duree")}
            className={cx(
              "text-second font-semibold tabular-nums",
              enPause ? "text-encre-second" : "text-ambre-repli",
            )}
          >
            {horloge(etat.elapsed_secs)}
          </span>
        )}
        <span className="flex-1" />
        <BoutonPastille
          symbole="xmark"
          titre={t("carnet.fermer")}
          aide={t("carnet.fermerAide", { raccourci })}
          onClick={() => void fermer()}
        />
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-large">
        {lignes.length === 0 && (
          <p className="py-bloc text-center text-second text-encre-second">
            {t("carnet.invite")}
          </p>
        )}
        <ol
          aria-label={t("carnet.lignes")}
          className="flex min-h-0 flex-1 flex-col gap-petit overflow-y-auto pb-petit"
        >
          {lignes.map((ligne) => (
            <li
              key={ligne.id}
              data-ligne={ligne.text === null ? "repere" : "note"}
              className="flex items-start gap-petit rounded-ligne bg-surface-repos px-moyen py-petit"
            >
              <span
                aria-hidden
                className={cx(
                  "flex pt-fin",
                  ligne.text === null
                    ? "text-ambre-repli"
                    : "text-encre-second",
                )}
              >
                <Icone
                  symbole={ligne.text === null ? "flag" : "note.text"}
                  cote={13}
                />
              </span>
              <span className="flex-1 select-text text-second text-encre-corps">
                {ligne.text ?? t("carnet.repere")}
              </span>
              <span className="text-mention tabular-nums text-encre-second">
                {horloge(ligne.position_ms / 1000)}
              </span>
            </li>
          ))}
          <li ref={fin} aria-hidden className="h-0" />
        </ol>
      </div>
      {echec && (
        <div className="px-large pb-petit">
          <Bandeau message={echec} />
        </div>
      )}
      <div className="flex items-center gap-demi border-t border-arete-filet px-moyen py-moyen">
        <input
          ref={champ}
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          onKeyDown={touche}
          aria-label={t("carnet.note")}
          placeholder={t("carnet.noteInvite")}
          className="focus-contour h-controle min-w-0 flex-1 rounded-controle bg-surface-repos px-petit text-second text-encre-corps placeholder:text-encre-second"
        />
        <BoutonPastille
          symbole="flag"
          titre={t("pastille.poserRepere")}
          aide={t("pastille.poserRepereAide", { raccourci: repere })}
          disabled={enPause}
          onClick={poserRepere}
        />
      </div>
    </div>
  );
};
