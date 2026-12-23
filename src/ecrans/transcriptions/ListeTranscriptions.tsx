import { useListSearch } from "@/hooks/useListSearch";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LibraryQuery, ProjectKind } from "@/bindings";
import {
  useNavigation,
  useQuickAction,
  useRetourALaLigne,
} from "@/app/navigation";
import {
  Bandeau,
  Bouton,
  ChampRecherche,
  EtatVide,
  Groupe,
  Icone,
  Onglets,
  Page,
  Roue,
  Selecteur,
} from "@/ui";
import {
  basculerTag,
  etiqueter,
  mettreALaCorbeille,
  renommer,
  reveler,
} from "./actionsProjet";
import type { Reponse } from "./appel";
import { direMisEnCorbeille } from "./avisCorbeille";
import { Corbeille } from "./Corbeille";
import { DialogueEtiquette, DialogueRenommer } from "./DialoguesProjet";
import { FileEnCours } from "./FileEnCours";
import { choisir, mettreEnFile } from "./fichiers";
import { LigneProjet } from "./LigneProjet";
import { totalSecondes } from "./logique";
import { duree } from "@/lib/duree";
import { useKlythi } from "@/ecrans/reglages/useKlythi";
import { useSettings } from "@/hooks/useSettings";
import { useBibliotheque } from "./useBibliotheque";
import { useFilesJobs } from "./useFilesJobs";
import { titreProjet } from "@/lib/nomsLivres";

type Type = "transcription" | "meeting" | "tout";
type Tri = "modified" | "created" | "title";

/**
 * The library of transcribed files (Mac: VueBibliotheque in Bibliotheque.swift
 * under the header of VueFichiers): search, filters, the queue, the list.
 */
export const ListeTranscriptions = () => {
  const { t, i18n } = useTranslation("transcriptions");
  const { t: tc } = useTranslation("commun");
  const ouvrir = useNavigation((s) => s.ouvrir);
  const { reglages } = useKlythi();
  const { settings } = useSettings();
  // Files are transcribed in Fichiers' language, else in the dictation's.
  const langueParDefaut =
    reglages?.files.language ?? settings?.selected_language ?? null;
  const [saisie, setSaisie] = useListSearch("transcriptions");
  const [recherche, setRecherche] = useState(saisie.trim());
  const [type, setType] = useState<Type>("transcription");
  const [favoris, setFavoris] = useState(false);
  const [tag, setTag] = useState("");
  const [tri, setTri] = useState<Tri>("modified");
  const [erreurAction, setErreurAction] = useState<string | null>(null);
  const [renommage, setRenommage] = useState<{
    id: string;
    titre: string;
  } | null>(null);
  const [etiquetage, setEtiquetage] = useState<string | null>(null);

  useEffect(() => {
    const attente = setTimeout(
      () => setRecherche(saisie.trim()),
      saisie.trim() === "" ? 0 : 250,
    );
    return () => clearTimeout(attente);
  }, [saisie]);

  const kind: ProjectKind | null = type === "tout" ? null : type;
  const requete: LibraryQuery = {
    search: recherche || null,
    kind,
    tag: tag || null,
    favorites_only: favoris,
    sort: tri,
  };
  const { loadedSearch, liste, tags, erreur, setErreur, recharger } =
    useBibliotheque(requete);
  useRetourALaLigne(liste !== null);
  const files = useFilesJobs();
  // A tag no project carries any more must not keep an empty list.
  const tagActif = tags.includes(tag) ? tag : "";

  const lancer = async (multiple: boolean, pistes: boolean) => {
    const choix = await choisir(multiple, t("fichiers.filtre"));
    if ("erreur" in choix) return setErreurAction(choix.erreur);
    if (choix.chemins.length === 0) return;
    setErreurAction(await mettreEnFile(choix.chemins, pistes));
  };

  useQuickAction((action) => {
    if (action === "transcriptions") void lancer(true, false);
  });
  const agir = async (suite: Promise<Reponse<unknown>>) => {
    const r = await suite;
    if (r.ok) {
      setErreurAction(null);
      void recharger();
    } else setErreurAction(r.message);
    return r.ok;
  };
  const jeter = async (id: string, genre: ProjectKind) => {
    if (await agir(mettreALaCorbeille(id)))
      direMisEnCorbeille(id, genre, () => void recharger());
  };

  const message = erreur ?? erreurAction ?? files.erreur;
  const filtre = favoris || tagActif !== "" || type !== "transcription";
  const effacerFiltres = () => {
    setFavoris(false);
    setTag("");
    setType("transcription");
  };
  const total = liste ? totalSecondes(liste) : 0;

  return (
    <Page
      titre={tc("rubriques.transcriptions.titre")}
      sousTitre={tc("rubriques.transcriptions.sousTitre")}
      actions={
        <>
          <Bouton
            icone={<Icone symbole="person.2" cote={14} />}
            title={t("fichiers.pistesAide")}
            onClick={() => void lancer(true, true)}
          >
            {t("fichiers.pistes")}
          </Bouton>
          <Bouton
            variante="plein"
            icone={<Icone symbole="doc.badge.plus" cote={18} />}
            title={t("fichiers.choisirAide")}
            onClick={() => void lancer(true, false)}
          >
            {t("fichiers.choisir")}
          </Bouton>
        </>
      }
    >
      {message && (
        <Bandeau
          message={message}
          actions={
            <Bouton
              onClick={() => {
                setErreur(null);
                setErreurAction(null);
                void recharger();
              }}
            >
              {t("reessayer")}
            </Bouton>
          }
        />
      )}

      <div className="grain-trame flex flex-col gap-demi rounded-carte border border-dashed border-arete-controle bg-fond px-page py-5 text-corps font-medium text-encre-titre">
        {t("fichiers.depot")}
        <span className="text-meta font-normal text-encre-second">
          {t("fichiers.local")}
        </span>
      </div>
      <FileEnCours
        jobs={files.jobs}
        surAnnuler={(id) => void files.annuler(id)}
        surRetirer={(id) => void files.retirer(id)}
        surReessayer={(id, langue) => void files.reessayer(id, langue)}
        surOuvrir={(projet, job) => {
          void files.retirer(job);
          ouvrir(projet);
        }}
      />

      <div className="flex flex-wrap items-center gap-x-petit gap-y-moyen">
        <ChampRecherche
          valeur={saisie}
          onChange={setSaisie}
          invite={t("rechercheInvite")}
          loadedSearch={loadedSearch}
          suggestions={
            liste?.slice(0, 3).map((p) => titreProjet(p.title)) ?? []
          }
        />
        <Onglets
          filtre
          aria-label={t("filtres.vue")}
          valeur={favoris ? "favoris" : "tout"}
          onChange={(v) => setFavoris(v === "favoris")}
          options={[
            { valeur: "tout", libelle: t("filtres.tout") },
            { valeur: "favoris", icon: "star", libelle: t("filtres.favoris") },
          ]}
        />
        <Selecteur<Type>
          aria-label={t("filtres.type")}
          largeur={130}
          valeur={type}
          onChange={setType}
          options={[
            { valeur: "transcription", libelle: t("filtres.fichiers") },
            { valeur: "meeting", libelle: t("filtres.reunions") },
            { valeur: "tout", libelle: t("filtres.tousTypes") },
          ]}
        />
        {tags.length > 0 && (
          <Selecteur<string>
            aria-label={t("filtres.etiquette")}
            largeur={110}
            valeur={tagActif}
            onChange={setTag}
            options={[
              { valeur: "", libelle: t("filtres.etiquettes") },
              ...tags.map((x) => ({ valeur: x, libelle: x })),
            ]}
          />
        )}
        <span className="ml-auto flex items-center gap-petit">
          <span
            aria-hidden="true"
            className="text-corps text-encre-second @max-[720px]:hidden"
          >
            {t("tri.titre")}
          </span>
          <Selecteur<Tri>
            aria-label={t("tri.titre")}
            largeur={130}
            valeur={tri}
            onChange={setTri}
            options={[
              { valeur: "modified", libelle: t("tri.modified") },
              { valeur: "created", libelle: t("tri.created") },
              { valeur: "title", libelle: t("tri.title") },
            ]}
          />
        </span>
      </div>

      {liste === null ? (
        !erreur && (
          <div className="flex justify-center py-bloc">
            <Roue cote={18} libelle={t("chargement")} />
          </div>
        )
      ) : liste.length === 0 ? (
        filtre || recherche !== "" ? (
          <EtatVide
            titre={
              recherche !== ""
                ? t("aucunResultat.titreRecherche", { recherche })
                : t("aucunResultat.titre")
            }
            texte={t(
              recherche === ""
                ? "aucunResultat.texteFiltres"
                : filtre
                  ? "aucunResultat.texteRechercheFiltres"
                  : "aucunResultat.texteRecherche",
            )}
            icone={<Icone symbole="magnifyingglass" cote={28} />}
            actions={
              filtre && (
                <Bouton onClick={effacerFiltres}>
                  {t("aucunResultat.effacerFiltres")}
                </Bouton>
              )
            }
          />
        ) : (
          <EtatVide
            titre={t("vide.titre")}
            texte={t("vide.texte")}
            icone={<Icone symbole="waveform" cote={28} />}
          />
        )
      ) : (
        <Groupe
          liste
          titre={
            t("decompte", { count: liste.length }) +
            (total >= 60 ? `, ${duree(total, i18n.language)}` : "")
          }
        >
          {liste.map((p) => (
            <LigneProjet
              key={p.id}
              projet={p}
              langueParDefaut={langueParDefaut}
              tagsConnus={tags}
              surOuvrir={() => ouvrir(p.id)}
              surRenommer={() =>
                setRenommage({ id: p.id, titre: titreProjet(p.title) })
              }
              surNouvelleEtiquette={() => setEtiquetage(p.id)}
              surBasculerTag={(x) =>
                void agir(etiqueter(p.id, basculerTag(p.tags, x)))
              }
              surReveler={() => void agir(reveler(p.id))}
              surCorbeille={() => void jeter(p.id, p.kind)}
            />
          ))}
        </Groupe>
      )}

      <Corbeille
        genre="transcription"
        signal={liste}
        surRestaure={() => void recharger()}
      />

      <DialogueRenommer
        ouvert={renommage !== null}
        titre={renommage?.titre ?? ""}
        onFermer={() => setRenommage(null)}
        surRenommer={(titre) => {
          const id = renommage?.id;
          setRenommage(null);
          if (id) void agir(renommer(id, titre));
        }}
      />
      <DialogueEtiquette
        ouvert={etiquetage !== null}
        onFermer={() => setEtiquetage(null)}
        surAjouter={(nouveaux) => {
          const p = liste?.find((x) => x.id === etiquetage);
          setEtiquetage(null);
          if (p) void agir(etiqueter(p.id, [...p.tags, ...nouveaux]));
        }}
      />
    </Page>
  );
};
