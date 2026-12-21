import { platform } from "@tauri-apps/plugin-os";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { EditOp, ExportFormat } from "@/bindings";
import { useNavigation } from "@/app/navigation";
import { libelleRaccourci } from "@/lib/utils/keyboard";
import { notify } from "@/stores/noticeStore";
import {
  Bandeau,
  Bouton,
  ChampTexte,
  Dialogue,
  EtatVide,
  Icone,
  Menu,
  Page,
  Roue,
  type ElementMenu,
} from "@/ui";
import { basculerTag, etiqueter, renommer, reveler } from "../actionsProjet";
import type { Reponse } from "../appel";
import { DialogueEtiquette, DialogueRenommer } from "../DialoguesProjet";
import { useBibliothequeTags } from "./useTags";
import { LigneSegment, type ActionsSegment } from "./LigneSegment";
import {
  courant as segmentEntendu,
  gesteHistorique,
  horodatage,
  modificateur,
  motsDe,
  nomDecalage,
  nomVitesse,
  occurrences as trouverOccurrences,
  pastilles,
  remplacerPlage,
} from "../logique";
import { duree } from "@/lib/duree";
import { PixelTrack } from "@/ui/PixelTrack";
import { useExports } from "./useExports";
import { useFenetre } from "./useFenetre";
import { useLecteur } from "./useLecteur";
import { useProjet } from "./useProjet";
import { titreProjet, nomVoix } from "@/lib/nomsLivres";

const FORMATS: ExportFormat[] = [
  "txt",
  "md",
  "srt",
  "vtt",
  "docx",
  "json",
  "csv",
  "html",
  "perso",
];

/**
 * Transcript editor (Mac: the editor of VueFichiers): segments with speaker
 * and time, text edited in place, player, search and replace, exports. The
 * project is Rust's (`open_project`, `edit_project`, `undo_project`,
 * `redo_project`).
 */
export const Editeur = ({
  id,
  surFiche,
}: {
  id: string;
  /** Opened from a meeting's page, in Meetings: goes back to that page. */
  surFiche?: () => void;
}) => {
  const { t, i18n } = useTranslation("transcriptions");
  const { t: tc } = useTranslation("commun");
  const fermer = useNavigation((s) => s.fermer);
  const aller = useNavigation((s) => s.aller);
  const projet = useProjet(id);
  const { detail, brouillon, executer } = projet;
  const lecteur = useLecteur(detail?.tracks ?? []);
  const tags = useBibliothequeTags();

  const [millisecondes, setMillisecondes] = useState(false);
  const [suivre, setSuivre] = useState(true);
  const [favorisSeuls, setFavorisSeuls] = useState(false);
  const [personne, setPersonne] = useState<string | null>(null);
  const [rechercheOuverte, setRechercheOuverte] = useState(false);
  const [cherche, setCherche] = useState("");
  const [remplace, setRemplace] = useState("");
  const [occurrence, setOccurrence] = useState(0);
  const [bilan, setBilan] = useState<string | null>(null);
  const [focusRang, setFocusRang] = useState<number | null>(null);
  const [dialogue, setDialogue] = useState<
    | { type: "titre" }
    | { type: "etiquette" }
    | { type: "locuteurNouveau"; rang: number }
    | { type: "locuteurRenommer"; nom: string }
    | null
  >(null);

  const exports = useExports(detail, favorisSeuls, projet.setErreur);
  const lectureSeule = projet.occupe;
  const segments = useMemo(() => detail?.segments ?? [], [detail]);

  // Rows shown: the favorites view and the speaker filter, as the Mac's list.
  const visibles = useMemo(
    () =>
      segments.flatMap((s, i) =>
        (!favorisSeuls || s.favorite) &&
        (personne === null || s.speaker === personne)
          ? [i]
          : [],
      ),
    [segments, favorisSeuls, personne],
  );
  const { defilant, fenetre, surDefilement, montrer } = useFenetre(
    visibles.length,
  );

  const trouvees = useMemo(
    () => (rechercheOuverte ? trouverOccurrences(segments, cherche) : []),
    [rechercheOuverte, segments, cherche],
  );
  const visee = trouvees.length ? Math.min(occurrence, trouvees.length - 1) : 0;
  const segmentVise = trouvees.length ? trouvees[visee].segment : null;
  const segmentsTrouves = useMemo(
    () => new Set(trouvees.map((o) => o.segment)),
    [trouvees],
  );
  const entendu =
    lecteur.lecture || lecteur.tempsMs > 0
      ? segmentEntendu(segments, lecteur.tempsMs)
      : null;

  const rangVisible = (segment: number) => visibles.indexOf(segment);
  useEffect(() => {
    if (segmentVise === null) return;
    const r = rangVisible(segmentVise);
    if (r >= 0) montrer(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the aimed segment only
  }, [segmentVise, visee]);
  useEffect(() => {
    if (!suivre || !lecteur.lecture || entendu === null) return;
    const r = rangVisible(entendu);
    if (r >= 0) montrer(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the heard segment only
  }, [entendu]);
  useEffect(() => {
    if (focusRang === null) return;
    const id = setTimeout(() => setFocusRang(null), 300);
    return () => clearTimeout(id);
  }, [focusRang]);
  useEffect(() => {
    setOccurrence(0);
    setBilan(null);
  }, [cherche]);

  if (!detail) {
    return (
      <Page
        titre={tc(
          `rubriques.${surFiche ? "reunions" : "transcriptions"}.titre`,
        )}
        large
        fixe
        retour={
          surFiche
            ? { libelle: t("retour.fiche"), action: surFiche }
            : { libelle: t("retour.transcriptions"), action: fermer }
        }
      >
        {projet.erreurOuverture ? (
          <EtatVide
            titre={t("ouverture.echec")}
            texte={projet.erreurOuverture}
            icone={<Icone symbole="exclamationmark.triangle" cote={28} />}
            actions={
              <Bouton onClick={() => void projet.relire()}>
                {t("reessayer")}
              </Bouton>
            }
          />
        ) : (
          <div className="flex justify-center py-bloc">
            <Roue cote={18} libelle={t("chargement")} />
          </div>
        )}
      </Page>
    );
  }

  const duration = lecteur.dureeSecs ?? detail.duration_secs;
  const reunion = detail.kind === "meeting";
  const mac = platform() === "macos";
  const gestionnaire = mac ? t("finder") : t("explorateur");
  const rangDe = (i: number) => segments[i];

  const choisirLocuteur = (rang: number, speaker: string | null) =>
    void executer({ op: "set_speaker", index: rang, speaker });
  const bord = (rang: number, b: "debut" | "fin", delta: number): EditOp => {
    const s = rangDe(rang);
    return {
      op: "set_bounds",
      index: rang,
      start_ms: b === "debut" ? Math.max(0, s.start_ms + delta) : s.start_ms,
      end_ms: b === "fin" ? Math.max(0, s.end_ms + delta) : s.end_ms,
    };
  };
  const actionsDe = (rang: number): ActionsSegment => ({
    taper: (texte) => projet.taper(rang, texte),
    valider: () => void projet.valider(),
    lireDepuis: () => lecteur.lireDepuis(rangDe(rang).start_ms),
    favori: () =>
      void executer({
        op: "set_favorite",
        index: rang,
        favorite: !rangDe(rang).favorite,
      }),
    scinder: (texte, auCar) => {
      projet.taper(rang, texte);
      void executer({ op: "split", index: rang, at_char: auCar }).then((ok) => {
        if (ok) setFocusRang(rang + 1);
      });
    },
    fusionner: () => void executer({ op: "merge_with_next", index: rang }),
    inserer: () =>
      void executer({ op: "insert_after", index: rang }).then((ok) => {
        if (ok) setFocusRang(rang + 1);
      }),
    supprimer: () => void executer({ op: "delete_segment", index: rang }),
    supprimerTout: () => void executer({ op: "delete_matching", index: rang }),
    locuteur: (nom) => choisirLocuteur(rang, nom),
    nouveauLocuteur: () => setDialogue({ type: "locuteurNouveau", rang }),
    bord: (b, delta) => void executer(bord(rang, b, delta)),
  });

  const suivant = () =>
    setOccurrence(trouvees.length ? (visee + 1) % trouvees.length : 0);
  const remplacerUne = async () => {
    const o = trouvees[visee];
    if (!o) return;
    const ok = await executer({
      op: "set_text",
      index: o.segment,
      text: remplacerPlage(segments[o.segment].text, o, remplace),
    });
    if (ok) setBilan(null);
  };
  const toutRemplacer = async () => {
    const n = trouvees.length;
    if (await executer({ op: "replace_all", find: cherche, replace: remplace }))
      setBilan(t("recherche.bilan", { count: n }));
  };

  /** An operation on the whole text says so when it found nothing to do. */
  const executerOuDire = async (op: EditOp, rien: string) => {
    if ((await executer(op)) === "inchange")
      notify({ title: rien, level: "info" });
  };

  /**
   * The key is the field's own: search and dialogs, whose text is no part of
   * the project, and a segment while what is typed in it was not sent yet.
   */
  const annulationDuChamp = (cible: EventTarget) =>
    cible instanceof HTMLInputElement ||
    (cible instanceof HTMLTextAreaElement &&
      brouillon !== null &&
      brouillon.texte !== segments[brouillon.index]?.text);

  const modifierProjet = async (suite: Promise<Reponse<unknown>>) => {
    const r = await suite;
    if (r.ok) await projet.relire();
    else projet.setErreur(r.message);
  };
  const nom = (ms: number) => nomDecalage(ms, i18n.language);

  const affichage: ElementMenu[] = [
    {
      libelle: t("affichage.millisecondes"),
      action: () => setMillisecondes((v) => !v),
      icone: <Coche vrai={millisecondes} />,
    },
    {
      libelle: t("affichage.suivre"),
      action: () => setSuivre((v) => !v),
      icone: <Coche vrai={suivre} />,
    },
    {
      libelle: t("affichage.favorisSeuls"),
      action: () => setFavorisSeuls((v) => !v),
      icone: <Coche vrai={favorisSeuls} />,
    },
    ...(detail.speakers.length > 0
      ? [
          {
            libelle: t("affichage.tout"),
            action: () => setPersonne(null),
            icone: <Coche vrai={personne === null} />,
          },
          ...detail.speakers.map((s) => ({
            libelle: t("affichage.personne", { nom: nomVoix(s) }),
            action: () => setPersonne(s),
            icone: <Coche vrai={personne === s} />,
          })),
        ]
      : []),
    // What is shown above, what changes the whole transcription under the
    // line (UI audit PE14).
    ...detail.speakers.map((s, i) => ({
      libelle: t("affichage.renommer", { nom: nomVoix(s) }),
      action: () => setDialogue({ type: "locuteurRenommer", nom: s }),
      desactive: lectureSeule,
      separe: i === 0,
    })),
    {
      libelle: t("edition.phrases"),
      action: () =>
        void executerOuDire(
          { op: "merge_into_sentences" },
          t("edition.rienAFusionner"),
        ),
      desactive: lectureSeule,
      separe: detail.speakers.length === 0,
    },
    {
      libelle: t("edition.nettoyer"),
      aide: t("edition.nettoyerAide"),
      action: () =>
        void executerOuDire({ op: "clean" }, t("edition.rienANettoyer")),
      desactive: lectureSeule,
    },
    ...[-100, 100].map((ms) => ({
      libelle: t("edition.decaler", { decalage: nom(ms) }),
      action: () => void executer({ op: "shift_all", delta_ms: ms }),
      desactive: lectureSeule,
    })),
  ];

  const menuExport: ElementMenu[] = [
    ...FORMATS.map((f) => ({
      libelle: tc(`formats.${f}`),
      action: () => void exports.exporter(f),
    })),
    { libelle: t("export.apercu"), action: () => void exports.apercuPerso() },
    {
      libelle: t("export.aCote"),
      aide: t("export.aCoteAide"),
      action: () => void exports.ecrireACote(),
      desactive: !detail.source,
    },
    {
      libelle: tc("formats.jsonMots"),
      action: () => void exports.exporter("json", true),
      desactive: !detail.words_exportable,
    },
  ];

  const etiquettesMenu: ElementMenu[] = [
    ...tags.tags.map((tag) => ({
      libelle: tag,
      action: () =>
        void modifierProjet(etiqueter(id, basculerTag(detail.tags, tag))).then(
          tags.recharger,
        ),
      icone: <Coche vrai={detail.tags.includes(tag)} />,
    })),
    {
      libelle: t("etiquettes.nouvelle"),
      action: () => setDialogue({ type: "etiquette" }),
    },
  ];

  const sousTitre = [
    // A meeting's file has a name of Klythi's own: its date says more.
    reunion
      ? new Intl.DateTimeFormat(i18n.language, {
          dateStyle: "full",
          timeStyle: "short",
        }).format(new Date(detail.meeting?.started_at ?? detail.created_at))
      : detail.source?.split(/[\\/]/).pop(),
    detail.duration_secs != null
      ? duree(detail.duration_secs, i18n.language)
      : null,
    t("ligne.mots", {
      count: segments.reduce((n, s) => n + motsDe(s.text), 0),
    }),
    detail.processing_secs != null
      ? t("details.transcritEn", {
          duree: duree(detail.processing_secs, i18n.language),
        })
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const message = projet.erreur;

  return (
    <div
      className="h-full overflow-y-auto"
      onKeyDown={(e) => {
        const geste = gesteHistorique(e, mac);
        if (geste) {
          if (annulationDuChamp(e.target)) return;
          e.preventDefault();
          void (geste === "annuler" ? projet.defaire() : projet.retablir());
        } else if (modificateur(e, mac) && e.key.toLowerCase() === "f") {
          e.preventDefault();
          setRechercheOuverte((v) => (e.shiftKey ? !v : true));
        }
      }}
    >
      <Page
        large
        fixe
        titre={titreProjet(detail.title)}
        sousTitre={sousTitre}
        retour={
          surFiche
            ? { libelle: t("retour.fiche"), action: surFiche }
            : {
                libelle: reunion
                  ? t("retour.reunions")
                  : t("retour.transcriptions"),
                action: reunion ? () => aller("reunions") : fermer,
              }
        }
        actions={
          <Menu
            titre={t("export.titre")}
            elements={menuExport}
            alignement="droite"
          />
        }
      >
        {projet.occupe && (
          <Bandeau
            message={t("occupe")}
            actions={
              <Bouton onClick={() => void projet.relire()}>
                {t("reessayer")}
              </Bouton>
            }
          />
        )}
        {message && !projet.occupe && (
          <Bandeau
            message={message}
            actions={
              <Bouton onClick={() => projet.setErreur(null)}>
                {t("fermer")}
              </Bouton>
            }
          />
        )}
        {lecteur.erreur && (
          <Bandeau
            message={t("lecture.impossible", { chemin: lecteur.erreur })}
          />
        )}
        {exports.statut && (
          <p
            role="status"
            className="flex items-center gap-petit text-corps text-encre-second"
          >
            <Icone symbole="checkmark" cote={12} />
            <span className="min-w-0 flex-1 truncate">{exports.statut}</span>
            <Bouton variante="fantome" onClick={() => exports.setStatut(null)}>
              {t("fermer")}
            </Bouton>
          </p>
        )}

        <div className="surface-taillee flex flex-wrap items-center gap-petit rounded-carte p-petit">
          <div className="flex min-w-0 flex-[4_1_380px] items-center gap-petit">
            <Bouton
              variante="plein"
              className="w-24"
              icone={
                lecteur.lecture ? (
                  <Icone symbole="pause" cote={12} />
                ) : (
                  <Icone symbole="play" cote={12} />
                )
              }
              disabled={!lecteur.possible}
              onClick={lecteur.basculer}
            >
              {lecteur.lecture ? t("lecture.pause") : t("lecture.lire")}
            </Bouton>
            <span className="shrink-0 font-mono text-corps text-encre-second tabular-nums">
              <span role="timer" aria-label={t("lecture.position")}>
                {horodatage(lecteur.tempsMs, millisecondes)}
              </span>
              {duration != null && ` / ${horodatage(duration * 1000, false)}`}
            </span>
            <PixelTrack
              label={t("lecture.deplacer")}
              duration={duration}
              position={lecteur.tempsMs / 1000}
              segments={segments}
              disabled={!lecteur.possible}
              seek={lecteur.seek}
            />
          </div>
          <div className="flex flex-[1_1_460px] flex-wrap items-center gap-petit">
            <div className="flex items-center">
              <Bouton
                variante="icone"
                aria-label={t("lecture.plusLent")}
                title={t("lecture.plusLent")}
                disabled={!lecteur.possible}
                onClick={() => lecteur.changerVitesse(false)}
                icone={
                  <Icone
                    symbole="chevron.down"
                    cote={12}
                    className="rotate-90"
                  />
                }
              />
              <span
                role="status"
                aria-label={t("lecture.vitesse", {
                  v: nomVitesse(lecteur.vitesse, i18n.language),
                })}
                className="min-w-10 text-center font-mono text-corps text-encre-second tabular-nums"
              >
                {nomVitesse(lecteur.vitesse, i18n.language)}
              </span>
              <Bouton
                variante="icone"
                aria-label={t("lecture.plusRapide")}
                title={t("lecture.plusRapide")}
                disabled={!lecteur.possible}
                onClick={() => lecteur.changerVitesse(true)}
                icone={<Icone symbole="chevron.right" cote={12} />}
              />
            </div>
            <div className="ml-auto flex items-center gap-serre">
              <Menu
                titre={t("affichage.titre")}
                elements={affichage}
                alignement="droite"
              />
              <Bouton
                variante="icone"
                aria-label={t("edition.annuler")}
                title={t("edition.annulerAide", {
                  touches: libelleRaccourci(
                    mac ? "command+z" : "ctrl+z",
                    mac,
                    i18n.language,
                  ),
                })}
                disabled={!detail.can_undo || lectureSeule}
                onClick={() => void projet.defaire()}
                icone={<Icone symbole="arrow.uturn.backward" cote={14} />}
              />
              <Bouton
                variante="icone"
                aria-label={t("edition.retablir")}
                title={t("edition.retablirAide", {
                  touches: libelleRaccourci(
                    mac ? "shift+command+z" : "ctrl+y",
                    mac,
                    i18n.language,
                  ),
                })}
                disabled={!detail.can_redo || lectureSeule}
                onClick={() => void projet.retablir()}
                icone={
                  <Icone
                    symbole="arrow.uturn.backward"
                    cote={14}
                    className="-scale-x-100"
                  />
                }
              />
              <Bouton
                variante="icone"
                aria-label={t("recherche.ouvrir")}
                title={t("recherche.aide", {
                  touches: libelleRaccourci(
                    mac ? "shift+command+f" : "ctrl+shift+f",
                    mac,
                    i18n.language,
                  ),
                })}
                aria-pressed={rechercheOuverte}
                onClick={() => setRechercheOuverte((v) => !v)}
                icone={<Icone symbole="magnifyingglass" cote={14} />}
              />
            </div>
          </div>
        </div>

        {rechercheOuverte && (
          <div className="flex flex-col gap-demi" role="search">
            <div className="flex flex-wrap items-center gap-petit">
              <ChampTexte
                autoFocus
                className="min-w-40 flex-1"
                placeholder={t("recherche.chercher")}
                aria-label={t("recherche.chercher")}
                value={cherche}
                onChange={(e) => setCherche(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") suivant();
                  if (e.key === "Escape") setRechercheOuverte(false);
                }}
              />
              <ChampTexte
                className="min-w-40 flex-1"
                placeholder={t("recherche.remplacerPar")}
                aria-label={t("recherche.remplacerPar")}
                value={remplace}
                disabled={lectureSeule}
                onChange={(e) => setRemplace(e.target.value)}
              />
              <span
                className="min-w-18 text-corps text-encre-second tabular-nums"
                aria-live="polite"
              >
                {trouvees.length === 0
                  ? t("recherche.aucun")
                  : t("recherche.position", {
                      n: visee + 1,
                      total: trouvees.length,
                    })}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-petit">
              <Bouton disabled={trouvees.length === 0} onClick={suivant}>
                {t("recherche.suivant")}
              </Bouton>
              <Bouton
                disabled={trouvees.length === 0 || lectureSeule}
                onClick={() => void remplacerUne()}
              >
                {t("recherche.remplacer")}
              </Bouton>
              <Bouton
                disabled={cherche.trim() === "" || lectureSeule}
                onClick={() => void toutRemplacer()}
              >
                {t("recherche.toutRemplacer")}
              </Bouton>
              {bilan && (
                <span className="text-corps text-encre-second">{bilan}</span>
              )}
            </div>
          </div>
        )}

        <div
          ref={defilant}
          onScroll={surDefilement}
          role="list"
          aria-label={t("segments.liste")}
          className="surface-taillee relative min-h-28 flex-1 select-text overflow-y-auto rounded-carte"
        >
          {visibles.length === 0 ? (
            <EtatVide
              titre={
                segments.length === 0
                  ? t("segments.aucun")
                  : t("segments.aucunVisible")
              }
              icone={<Icone symbole="doc.text" cote={28} />}
            />
          ) : (
            <div
              style={{
                paddingTop: fenetre.avant,
                paddingBottom: fenetre.apres,
              }}
            >
              {visibles.slice(fenetre.debut, fenetre.fin).map((rang) => {
                const s = segments[rang];
                return (
                  <div key={rang} role="listitem">
                    <LigneSegment
                      rang={rang}
                      segment={s}
                      texte={
                        brouillon?.index === rang ? brouillon.texte : s.text
                      }
                      speakers={detail.speakers}
                      millisecondes={millisecondes}
                      lectureSeule={lectureSeule}
                      focus={focusRang === rang}
                      dernier={rang === segments.length - 1}
                      ton={
                        rang === segmentVise
                          ? "vise"
                          : rang === entendu
                            ? "entendu"
                            : segmentsTrouves.has(rang)
                              ? "trouve"
                              : null
                      }
                      actions={actionsDe(rang)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-petit">
          <Menu
            titre={
              detail.tags.length
                ? pastilles(detail.tags).join(", ")
                : t("etiquettes.titre")
            }
            elements={etiquettesMenu}
          />
          <Bouton
            disabled={lectureSeule}
            onClick={() => setDialogue({ type: "titre" })}
          >
            {t("menu.renommer")}
          </Bouton>
          <Bouton
            disabled={!detail.source}
            onClick={() =>
              void reveler(id).then((r) => !r.ok && projet.setErreur(r.message))
            }
          >
            {t("menu.reveler", { gestionnaire })}
          </Bouton>
          <span className="flex-1" />
          <Bouton
            icone={<Icone symbole="doc.text" cote={14} />}
            onClick={() => void exports.copier()}
          >
            {reunion ? t("export.copierReunion") : t("export.copier")}
          </Bouton>
        </div>
      </Page>

      <DialogueRenommer
        ouvert={dialogue?.type === "titre"}
        titre={titreProjet(detail.title)}
        onFermer={() => setDialogue(null)}
        surRenommer={(titre) => {
          setDialogue(null);
          void modifierProjet(renommer(id, titre));
        }}
      />
      <DialogueRenommer
        ouvert={dialogue?.type === "locuteurNouveau"}
        titre=""
        libelle={t("segment.nouveauLocuteur")}
        action={t("segment.assigner")}
        onFermer={() => setDialogue(null)}
        surRenommer={(nomLocuteur) => {
          const d = dialogue;
          setDialogue(null);
          if (d?.type === "locuteurNouveau")
            choisirLocuteur(d.rang, nomLocuteur);
        }}
      />
      <DialogueRenommer
        ouvert={dialogue?.type === "locuteurRenommer"}
        titre={
          dialogue?.type === "locuteurRenommer" ? nomVoix(dialogue.nom) : ""
        }
        libelle={t("affichage.renommerTitre", {
          nom:
            dialogue?.type === "locuteurRenommer" ? nomVoix(dialogue.nom) : "",
        })}
        onFermer={() => setDialogue(null)}
        surRenommer={(vers) => {
          const d = dialogue;
          setDialogue(null);
          if (
            d?.type !== "locuteurRenommer" ||
            vers === d.nom ||
            vers === nomVoix(d.nom)
          )
            return;
          void executer({ op: "rename_speaker", from: d.nom, to: vers });
          if (personne === d.nom) setPersonne(null);
        }}
      />
      <DialogueEtiquette
        ouvert={dialogue?.type === "etiquette"}
        onFermer={() => setDialogue(null)}
        surAjouter={(nouveaux) => {
          setDialogue(null);
          void modifierProjet(
            etiqueter(id, [...detail.tags, ...nouveaux]),
          ).then(tags.recharger);
        }}
      />
      <Dialogue
        ouvert={exports.apercu !== null}
        titre={t("export.apercuTitre")}
        texte={t("export.apercuAide")}
        annuler={t("fermer")}
        onFermer={exports.fermerApercu}
        confirmer={{
          libelle: t("export.copier"),
          action: () => void exports.copier(),
        }}
      >
        <pre className="max-h-55 select-text overflow-auto whitespace-pre-wrap rounded-controle bg-surface-repos p-moyen text-corps text-encre-corps">
          {exports.apercu}
        </pre>
      </Dialogue>
    </div>
  );
};

/** A check or its place, so that the labels of a menu stay aligned. */
const Coche = ({ vrai }: { vrai: boolean }) =>
  vrai ? <Icone symbole="checkmark" cote={12} /> : <span className="w-3" />;
