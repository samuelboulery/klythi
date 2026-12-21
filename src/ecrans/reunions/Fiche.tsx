import { phraseLocale } from "@/lib/erreurs";
import { save } from "@tauri-apps/plugin-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  commands,
  type ExportFormat,
  type ExportOptions,
  type ProjectDetail,
  type SummaryTemplate,
} from "@/bindings";
import { useNavigation } from "@/app/navigation";
import { Bandeau, Bouton, cx, Groupe, Menu, Page, Roue } from "@/ui";
import { appeler } from "./appel";
import { CompteRendu } from "./CompteRendu";
import { DialogueRenommer, DialogueSupprimer } from "./Dialogues";
import { libelleErreur } from "./erreurs";
import { LecteurPiste } from "./LecteurPiste";
import { EDITER, segmentAu } from "./liste";
import { duree } from "@/lib/duree";
import { QuestionReunion } from "./QuestionReunion";
import { QuiParlait } from "./QuiParlait";
import { idSegment, NotesEtReperes, Transcription } from "./Transcription";
import { useEtatReunions } from "./useEtat";
import { Icone } from "@/ui/icones/Icone";
import { titreProjet, nomVoix } from "@/lib/nomsLivres";

/** Formats of the contract, in the menu's order. `perso` is written as .txt. */
const FORMATS: ExportFormat[] = [
  "md",
  "txt",
  "srt",
  "vtt",
  "docx",
  "json",
  "csv",
  "html",
  "perso",
];
/** How long a result such as "Copié" or "Exporté" stays in the footer. */
const DUREE_STATUT_MS = 4000;

const EXTENSION: Partial<Record<ExportFormat, string>> = { perso: "txt" };

/** The contract's defaults: plain exports (docs/contrat.md, "Export"). */
const OPTIONS: ExportOptions = {
  timestamps: false,
  end_time: false,
  milliseconds: false,
  chars_per_line: 0,
  multiple_lines: true,
  template: "[{debut}] {texte}",
  favorites_only: false,
  with_words: false,
};

/**
 * One meeting (Mac: the page of a meeting in VueFichiers, with its metadata
 * line of VueReunions): report, actions, voices, notes, audio, transcript,
 * exports. Fine editing of the transcript is the Transcriptions screen's.
 */
export const Fiche = ({ id }: { id: string }) => {
  const { t, i18n } = useTranslation("reunions");
  const { t: tc } = useTranslation("commun");
  const fermer = useNavigation((s) => s.fermer);
  const ouvrirElement = useNavigation((s) => s.ouvrir);
  const { etat } = useEtatReunions();
  const [projet, setProjet] = useState<ProjectDetail | null>(null);
  const [erreurLecture, setErreurLecture] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [statut, setStatut] = useState<string | null>(null);
  const [titreEnCours, setTitreEnCours] = useState(false);
  // A click's result fades; the title being written stays until it is done.
  useEffect(() => {
    if (!statut || titreEnCours) return;
    const minuteur = setTimeout(() => setStatut(null), DUREE_STATUT_MS);
    return () => clearTimeout(minuteur);
  }, [statut, titreEnCours]);
  const [modeles, setModeles] = useState<SummaryTemplate[]>([]);
  const [actif, setActif] = useState<number | null>(null);
  const [renommer, setRenommer] = useState(false);
  const [supprimer, setSupprimer] = useState(false);

  const revision = etat?.revision ?? null;
  const charger = useCallback(async () => {
    const r = await appeler(commands.openProject(id));
    if (r.ok) {
      setProjet(r.data);
      setErreurLecture(null);
      // A report being written holds the project: the revision moves again
      // when it is saved, and the page reads it then.
    } else if (r.code !== "busy") setErreurLecture(libelleErreur(t, r));
  }, [id, t]);
  useEffect(() => {
    void charger();
    // The library changed (a report written, a voice named): read it again.
  }, [charger, revision]);
  useEffect(
    () => () => {
      void appeler(commands.closeProject(id));
    },
    [id],
  );
  useEffect(() => {
    void appeler(commands.listSummaryTemplates()).then((r) => {
      if (r.ok) setModeles(r.data);
      else setErreur(libelleErreur(t, r));
    });
  }, [t]);

  const dire = (message: string) => {
    setErreur(message);
    setStatut(null);
  };

  const copier = async (texte: string) => {
    try {
      await navigator.clipboard.writeText(texte);
      setErreur(null);
      setStatut(t("fiche.copie"));
    } catch (e) {
      console.error("clipboard write failed:", e);
      dire(phraseLocale("pressePapiers"));
    }
  };

  const copierTranscription = async () => {
    const r = await appeler(commands.exportProjectText(id, "txt", OPTIONS));
    if (r.ok) await copier(r.data);
    else dire(libelleErreur(t, r));
  };

  // Stable, so the memoized transcript skips the 4 Hz meetings state.
  const copierRef = useRef(copierTranscription);
  copierRef.current = copierTranscription;
  const surCopier = useCallback(() => void copierRef.current(), []);

  const exporter = async (format: ExportFormat, avecMots = false) => {
    const nom = await appeler(commands.exportFileName(id, format, avecMots));
    if (!nom.ok) return dire(libelleErreur(t, nom));
    const extension = EXTENSION[format] ?? format;
    let chemin: string | null;
    try {
      chemin = await save({
        defaultPath: nom.data,
        filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
      });
    } catch (e) {
      console.error("save dialog failed:", e);
      return dire(phraseLocale("dialogue"));
    }
    if (!chemin) return;
    const r = await appeler(
      commands.exportProject(id, format, chemin, {
        ...OPTIONS,
        with_words: avecMots,
      }),
    );
    if (r.ok) {
      setErreur(null);
      setStatut(t("fiche.exporte", { chemin: r.data || chemin }));
    } else dire(libelleErreur(t, r));
  };

  const cocher = async (index: number, fait: boolean) => {
    // Shown at once, then settled by what Rust kept.
    setProjet((p) =>
      p?.meeting
        ? {
            ...p,
            meeting: {
              ...p.meeting,
              actions: p.meeting.actions.map((a, i) =>
                i === index ? { ...a, done: fait } : a,
              ),
            },
          }
        : p,
    );
    const r = await appeler(commands.setMeetingActionDone(id, index, fait));
    if (!r.ok) dire(libelleErreur(t, r));
    void charger();
  };

  const renommerReunion = async (titre: string) => {
    setRenommer(false);
    const r = await appeler(commands.renameMeeting(id, titre));
    if (r.ok) void charger();
    else dire(libelleErreur(t, r));
  };

  const titrerAuto = async () => {
    // The model takes a while: say it is working.
    setErreur(null);
    setStatut(t("fiche.titreEnCours"));
    setTitreEnCours(true);
    const r = await appeler(commands.titleMeeting(id));
    setTitreEnCours(false);
    if (r.ok) {
      setStatut(null);
      void charger();
    } else dire(libelleErreur(t, r));
  };

  const supprimerReunion = async () => {
    setSupprimer(false);
    const r = await appeler(commands.deleteMeeting(id));
    if (r.ok) fermer();
    else dire(libelleErreur(t, r));
  };

  const afficherSource = async () => {
    const r = await appeler(commands.revealProjectSource(id));
    if (!r.ok) dire(libelleErreur(t, r));
  };

  const allerAu = (rang: number | null, ms: number | null) => {
    if (!projet) return;
    const cible = rang ?? segmentAu(projet.segments, ms ?? 0);
    if (cible < 0) return;
    setActif(cible);
    document
      .getElementById(idSegment(cible))
      ?.scrollIntoView({ block: "center" });
  };

  const retour = { libelle: t("fiche.retour"), action: fermer };

  if (!projet) {
    return (
      <Page titre={t("fiche.chargement")} retour={retour}>
        {erreurLecture ? (
          <Bandeau
            message={erreurLecture}
            actions={
              <Bouton onClick={() => void charger()}>{t("reessayer")}</Bouton>
            }
          />
        ) : (
          <Roue cote={18} libelle={t("fiche.chargement")} />
        )}
      </Page>
    );
  }

  const debut = new Date(projet.meeting?.started_at ?? projet.created_at);
  const meta = [
    new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "full",
      timeStyle: "short",
    }).format(debut),
    projet.duration_secs !== null
      ? duree(projet.duration_secs, i18n.language)
      : null,
    projet.meeting?.app ?? null,
  ]
    .filter(Boolean)
    .join(" · ");
  const tache = etat?.jobs.find((j) => j.id === id);
  const message = erreur ?? erreurLecture;

  return (
    <Page
      titre={(projet.title && titreProjet(projet.title)) || t("sansTitre")}
      sousTitre={meta}
      retour={retour}
      // Out of the scrolling content: a result or a failure shows wherever
      // the page is scrolled to (audit U11).
      pied={
        <div
          className={cx(
            "flex flex-col gap-petit px-page",
            (message || statut) && "py-moyen",
          )}
        >
          {message && (
            <Bandeau
              message={message}
              actions={
                <Bouton onClick={() => setErreur(null)}>{t("fermer")}</Bouton>
              }
            />
          )}
          <p
            role="status"
            className="text-corps text-encre-second empty:hidden"
          >
            {statut ?? ""}
          </p>
        </div>
      }
      actions={
        <>
          <Bouton onClick={() => ouvrirElement(EDITER + id)}>
            {t("fiche.modifierTranscription")}
          </Bouton>
          <Menu
            titre={t("fiche.exporter")}
            alignement="droite"
            elements={[
              ...FORMATS.map((f) => ({
                // A meeting's Markdown holds its summary too: said here.
                libelle:
                  f === "md" ? t("fiche.formats.md") : tc(`formats.${f}`),
                action: () => void exporter(f),
              })),
              ...(projet.words_exportable
                ? [
                    {
                      libelle: tc("formats.jsonMots"),
                      action: () => void exporter("json", true),
                    },
                  ]
                : []),
            ]}
          />
          <Menu
            titre={t("fiche.plus")}
            icone={<Icone symbole="ellipsis.circle" cote={16} />}
            alignement="droite"
            elements={[
              { libelle: t("fiche.renommer"), action: () => setRenommer(true) },
              {
                libelle: t("fiche.titreAuto"),
                action: () => void titrerAuto(),
              },
              {
                libelle: t("fiche.afficherSource"),
                action: () => void afficherSource(),
                desactive: projet.tracks.length === 0,
              },
              {
                libelle: t("fiche.supprimer"),
                action: () => setSupprimer(true),
              },
            ]}
          />
        </>
      }
    >
      <CompteRendu
        projet={projet}
        modeles={modeles}
        tache={tache}
        surCoche={(i, fait) => void cocher(i, fait)}
        surChange={() => void charger()}
        surErreur={dire}
        surCopie={(texte) => void copier(texte)}
      />
      <QuiParlait
        projet={projet}
        surChange={() => void charger()}
        surErreur={dire}
      />
      <QuestionReunion id={id} />
      <NotesEtReperes
        notes={projet.notes}
        segments={projet.segments}
        surAller={allerAu}
      />
      {projet.tracks.length > 0 && (
        <Groupe titre={t("audio.titre")}>
          {projet.tracks.map((p) => (
            <LecteurPiste
              key={p.path}
              piste={(p.label && nomVoix(p.label)) || t("audio.piste")}
              chemin={p.path}
              dureeSecs={projet.duration_secs}
            />
          ))}
        </Groupe>
      )}
      <Transcription
        segments={projet.segments}
        voix={projet.speakers}
        actif={actif}
        surCopier={surCopier}
      />

      <DialogueRenommer
        titre={titreProjet(projet.title)}
        ouvert={renommer}
        surFermer={() => setRenommer(false)}
        surRenommer={(titre) => void renommerReunion(titre)}
      />
      <DialogueSupprimer
        titre={titreProjet(projet.title)}
        ouvert={supprimer}
        surFermer={() => setSupprimer(false)}
        surSupprimer={() => void supprimerReunion()}
      />
    </Page>
  );
};
