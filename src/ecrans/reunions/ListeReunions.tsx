import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  commands,
  events,
  type MeetingListItem,
  type KlythiSettings,
} from "@/bindings";
import {
  attributLigne,
  useNavigation,
  useQuickAction,
  useRetourALaLigne,
} from "@/app/navigation";
import {
  Bandeau,
  Bouton,
  Stamp,
  Onglets,
  EtatVide,
  Groupe,
  Icone,
  LigneListe,
  Menu,
  Page,
  Roue,
} from "@/ui";
import { useDirect } from "@/hooks/useDirect";
import { appeler, lire } from "./appel";
import { DialogueRenommer } from "./Dialogues";
import {
  CarteEnregistrement,
  DialogueEnregistrer,
  Traitements,
} from "./Enregistrement";
import { libelleErreur } from "./erreurs";
import { parJour, titreJour } from "./liste";
import { duree } from "@/lib/duree";
import { Corbeille } from "@/ecrans/transcriptions/Corbeille";
import { direMisEnCorbeille } from "@/ecrans/transcriptions/avisCorbeille";
import { QuestionATous, type SourceContext } from "./QuestionATous";
import { useEtatReunions } from "./useEtat";
import { titreProjet } from "@/lib/nomsLivres";

const ATTENTE_RECHERCHE_MS = 250;

/**
 * Meetings list (Mac: VueReunions in Reunions.swift, and the recording window
 * of VueEnregistrement): recording, jobs, then the meetings by day.
 */
export const ListeReunions = ({
  source,
  onSource,
  saisie,
  setSaisie,
}: {
  saisie: string;
  setSaisie: (value: string) => void;
  source: SourceContext | null;
  onSource: (source: SourceContext | null) => void;
}) => {
  const { t, i18n } = useTranslation("reunions");
  const { t: tc } = useTranslation("commun");
  const ouvrir = useNavigation((s) => s.ouvrir);
  const { etat, erreur: erreurEtat } = useEtatReunions();
  const [recherche, setRecherche] = useState(saisie.trim());
  const [pendingOnly, setPendingOnly] = useState(false);
  const [asking, setAsking] = useState(source !== null);
  const generation = useRef(0);
  const [reunions, setReunions] = useState<MeetingListItem[] | null>(null);
  // The library holds meetings, whatever the search shows: the search field
  // and the question stay mounted (and keep their text) while a search that
  // found nothing is cleared.
  const [peuplee, setPeuplee] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurAction, setErreurAction] = useState<string | null>(null);
  const [reglages, setReglages] = useState<KlythiSettings | null>(null);
  const [enregistrer, setEnregistrer] = useState(false);
  const [aRenommer, setARenommer] = useState<MeetingListItem | null>(null);
  useQuickAction((action) => {
    if (action === "reunions" && !etat?.recording) setEnregistrer(true);
  });
  const direct = useDirect(reglages?.meeting.live_transcript);

  useEffect(() => {
    const attente = setTimeout(
      () => setRecherche(saisie.trim()),
      saisie.trim() === "" ? 0 : ATTENTE_RECHERCHE_MS,
    );
    return () => clearTimeout(attente);
  }, [saisie]);

  const revision = etat?.revision ?? null;
  const recharger = useCallback(async () => {
    const request = ++generation.current;
    const r = await lire(commands.listMeetings(recherche));
    if (request !== generation.current) return;
    if (r.ok) {
      setReunions(r.data);
      if (r.data.length > 0) setPeuplee(true);
      else if (recherche === "") setPeuplee(false);
      setErreur(null);
    } else setErreur(libelleErreur(t, r));
  }, [recherche, t]);
  useEffect(() => {
    void recharger();
    // The library changed under us (a job ended, a rename): read it again.
  }, [recharger, revision]);

  const lireReglages = useCallback(async () => {
    const r = await appeler(commands.getKlythiSettings());
    if (r.ok) setReglages(r.data);
    else setErreurAction(libelleErreur(t, r));
  }, [t]);
  useEffect(() => {
    void lireReglages();
    const ecoute = events.klythiSettingsChanged.listen(
      () => void lireReglages(),
    );
    return () => void ecoute.then((retirer) => retirer());
  }, [lireReglages]);

  const proposerDetection = async () => {
    if (!reglages) return;
    const r = await appeler(
      commands.setKlythiSettings({
        ...reglages,
        meeting: { ...reglages.meeting, detect_calls: true },
      }),
    );
    if (r.ok) setReglages(r.data);
    else setErreurAction(libelleErreur(t, r));
  };

  const renommer = async (item: MeetingListItem, titre: string) => {
    setARenommer(null);
    const r = await appeler(commands.renameMeeting(item.id, titre));
    if (r.ok) void recharger();
    else setErreurAction(libelleErreur(t, r));
  };
  const supprimer = async (item: MeetingListItem) => {
    const r = await appeler(commands.deleteMeeting(item.id));
    if (r.ok) {
      void recharger();
      direMisEnCorbeille(item.id, "meeting", () => void recharger());
    } else setErreurAction(libelleErreur(t, r));
  };
  const ouvrirDossier = async () => {
    const r = await appeler(commands.openMeetingRecordingsFolder());
    if (!r.ok) setErreurAction(libelleErreur(t, r));
  };

  const langue = i18n.language;
  const maintenant = new Date();
  const pending = useMemo(
    () => reunions?.filter((meeting) => meeting.actions_left > 0) ?? [],
    [reunions],
  );
  const groupes = useMemo(
    () => parJour(pendingOnly ? pending : (reunions ?? [])),
    [reunions, pendingOnly, pending],
  );
  useRetourALaLigne(source !== null || reunions !== null);
  const enregistrement = etat?.recording ?? null;
  const detecte = reglages?.meeting.detect_calls ?? false;
  const message = erreur ?? erreurAction ?? erreurEtat;
  const heure = (iso: string) =>
    new Intl.DateTimeFormat(langue, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  const sousTitre = (r: MeetingListItem) =>
    [
      r.duration_secs !== null ? duree(r.duration_secs, langue) : null,
      r.has_summary ? null : t("sous.sansCompteRendu"),
    ]
      .filter(Boolean)
      .join(" · ");
  const sansReunion = reunions !== null && reunions.length === 0;
  const rechercheVide = sansReunion && recherche !== "";

  return (
    <Page
      titre={tc("rubriques.reunions.titre")}
      sousTitre={tc("rubriques.reunions.sousTitre")}
      actions={
        <>
          <Bouton
            variante="fantome"
            title={t("ouvrirDossier")}
            icone={<Icone symbole="folder" cote={18} />}
            onClick={() => void ouvrirDossier()}
          >
            {t("fichiersAudio")}
          </Bouton>
          {!enregistrement && (
            <Bouton
              variante="plein"
              icone={<Icone symbole="record.circle" cote={18} />}
              onClick={() => setEnregistrer(true)}
            >
              {t("enregistrer")}
            </Bouton>
          )}
        </>
      }
    >
      {enregistrement && (
        <CarteEnregistrement
          enregistrement={enregistrement}
          traitementAuto={reglages?.meeting.process_after_stop ?? true}
          direct={direct}
          surErreur={setErreurAction}
        />
      )}
      {etat && etat.jobs.length > 0 && (
        <Traitements jobs={etat.jobs} surErreur={setErreurAction} />
      )}

      {(peuplee || recherche !== "" || asking) && (
        <>
          <QuestionATous
            valeur={saisie}
            onChange={setSaisie}
            source={source}
            onSource={onSource}
            surOuvrir={ouvrir}
            onAsking={setAsking}
          />
          {!asking && (
            <Onglets
              filtre
              underline
              aria-label={t("filtre")}
              valeur={pendingOnly ? "pending" : "all"}
              onChange={(v) => setPendingOnly(v === "pending")}
              options={[
                {
                  valeur: "all",
                  libelle: t("toutes", { count: reunions?.length ?? 0 }),
                },
                {
                  valeur: "pending",
                  libelle: t("restantes", { count: pending.length }),
                },
              ]}
            />
          )}
        </>
      )}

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

      {asking ? null : reunions === null ? (
        !erreur && (
          <div className="flex justify-center py-bloc">
            <Roue cote={18} libelle={t("chargement")} />
          </div>
        )
      ) : pendingOnly && !pending.length && !sansReunion ? (
        <EtatVide
          titre={t("aucuneAction")}
          icone={<Icone symbole="magnifyingglass" cote={28} />}
          actions={
            <Bouton onClick={() => setPendingOnly(false)}>
              {t("voirToutes")}
            </Bouton>
          }
        />
      ) : rechercheVide ? (
        <EtatVide
          titre={t("aucunResultat.titre", { recherche })}
          texte={t("aucunResultat.texte")}
          icone={<Icone symbole="magnifyingglass" cote={28} />}
        />
      ) : sansReunion && !peuplee ? (
        !erreur && (
          <EtatVide
            titre={t("vide.titre")}
            texte={detecte ? t("vide.texteDetecte") : t("vide.texte")}
            icone={<Icone symbole="person.2" cote={28} />}
            actions={
              <>
                {!enregistrement && (
                  <Bouton onClick={() => setEnregistrer(true)}>
                    {t("vide.enregistrer")}
                  </Bouton>
                )}
                {!detecte && reglages && (
                  <Bouton onClick={() => void proposerDetection()}>
                    {t("vide.proposer")}
                  </Bouton>
                )}
              </>
            }
          />
        )
      ) : (
        groupes.map((groupe) => (
          <Groupe
            liste
            key={groupe.cle}
            titre={titreJour(groupe.jour, maintenant, langue, {
              aujourdhui: t("jours.aujourdhui"),
              hier: t("jours.hier"),
            })}
          >
            {groupe.reunions.map((r) => (
              <LigneListe
                key={r.id}
                onClick={() => ouvrir(r.id)}
                {...attributLigne(r.id)}
                actionsVisibles
                actions={
                  <Menu
                    titre={t("ligne.actions", {
                      titre:
                        (r.title && titreProjet(r.title)) || t("sansTitre"),
                    })}
                    icone={<Icone symbole="ellipsis" cote={19} />}
                    alignement="droite"
                    elements={[
                      {
                        libelle: t("ligne.renommer"),
                        action: () => setARenommer(r),
                      },
                      {
                        libelle: t("ligne.supprimer"),
                        action: () => void supprimer(r),
                      },
                    ]}
                  />
                }
              >
                <Stamp id={r.id} />
                <span className="sr-only">{heure(r.started_at)}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-fin">
                  <span className="truncate text-nom font-medium text-encre-titre">
                    {(r.title && titreProjet(r.title)) || t("sansTitre")}
                  </span>
                  <span className="truncate text-meta text-encre-second">
                    <span aria-hidden="true">
                      <time
                        dateTime={r.started_at}
                        className="inline-block whitespace-nowrap"
                      >
                        {heure(r.started_at)}
                      </time>{" "}
                      ·{" "}
                    </span>
                    {sousTitre(r)}
                  </span>
                </span>
                {r.actions_left > 0 ? (
                  <span className="shrink-0 rounded-touche bg-nav-active px-petit py-demi text-meta font-medium text-accent">
                    {t("sous.actions", { count: r.actions_left })}
                  </span>
                ) : r.has_summary ? (
                  <span className="shrink-0 text-meta font-medium text-succes">
                    {t("sous.done")}
                  </span>
                ) : null}
                <span className="w-controle shrink-0" aria-hidden="true" />
              </LigneListe>
            ))}
          </Groupe>
        ))
      )}

      {!asking && (
        <Corbeille
          genre="meeting"
          signal={reunions}
          surRestaure={() => void recharger()}
        />
      )}

      <DialogueEnregistrer
        ouvert={enregistrer}
        surFermer={() => setEnregistrer(false)}
        surDemarre={() => setEnregistrer(false)}
      />
      <DialogueRenommer
        titre={titreProjet(aRenommer?.title ?? "")}
        ouvert={aRenommer !== null}
        surFermer={() => setARenommer(null)}
        surRenommer={(titre) => aRenommer && void renommer(aRenommer, titre)}
      />
    </Page>
  );
};
