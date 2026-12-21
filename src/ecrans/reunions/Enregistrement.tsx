import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigation } from "@/app/navigation";
import { copyToClipboard } from "@/lib/utils/clipboard";
import {
  commands,
  type AppRef,
  type MeetingJob,
  type RecordingStatus,
} from "@/bindings";
import {
  BarreDouce,
  Bandeau,
  Bouton,
  Carte,
  ChampTexte,
  Dialogue,
  Groupe,
  Interrupteur,
  Legende,
  Rangee,
  Selecteur,
} from "@/ui";
import { appeler } from "./appel";
import { horloge } from "@/lib/duree";
import { libelleErreur } from "./erreurs";
import { Icone } from "@/ui/icones/Icone";
import { titreProjet, nomVoix } from "@/lib/nomsLivres";
import type { TFunction } from "i18next";

const SYSTEME = "";

/**
 * Before recording (Mac: the "pret" phase of VueEnregistrement): what to
 * record (the whole system or one app), the microphone on its own track, an
 * optional title.
 */
export const DialogueEnregistrer = ({
  ouvert,
  surFermer,
  surDemarre,
}: {
  ouvert: boolean;
  surFermer: () => void;
  surDemarre: () => void;
}) => {
  const { t } = useTranslation("reunions");
  const [apps, setApps] = useState<AppRef[]>([]);
  const [source, setSource] = useState(SYSTEME);
  const [micro, setMicro] = useState(true);
  const [titre, setTitre] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  // No transcription model: the meeting would fail once stopped, so it is
  // said here and the recording is not offered.
  const [sansModele, setSansModele] = useState(false);
  const aller = useNavigation((s) => s.aller);

  useEffect(() => {
    if (!ouvert) return;
    let vivant = true;
    setErreur(null);
    void appeler(commands.getEngineState()).then((r) => {
      if (vivant && r.ok) setSansModele(r.data.status.state === "missing");
    });
    void appeler(commands.listRunningApps()).then((r) => {
      if (!vivant) return;
      if (r.ok) setApps(r.data);
      // `unsupported` (macOS): only the whole system is offered, nothing to say.
      else if (r.code !== "unsupported") setErreur(libelleErreur(t, r));
    });
    return () => {
      vivant = false;
    };
  }, [ouvert, t]);

  const demarrer = async () => {
    setEnCours(true);
    const app = apps.find((a) => a.id === source) ?? null;
    const r = await appeler(
      commands.startMeeting({
        title: titre.trim() === "" ? null : titre.trim(),
        app,
        microphone: micro,
      }),
    );
    setEnCours(false);
    if (r.ok) {
      setTitre("");
      surDemarre();
    } else if (r.code === "no_transcription_model") setSansModele(true);
    else setErreur(libelleErreur(t, r));
  };

  return (
    <Dialogue
      ouvert={ouvert}
      titre={t("demarrer.titre")}
      annuler={t("annuler")}
      onFermer={surFermer}
      confirmer={{
        libelle: t("demarrer.confirmer"),
        action: () => void demarrer(),
        desactive: enCours || sansModele,
      }}
    >
      <div className="flex flex-col gap-petit">
        <Groupe titre={t("demarrer.source")}>
          <Rangee libelle={t("demarrer.enregistrer")}>
            <Selecteur
              largeur={240}
              valeur={source}
              onChange={setSource}
              options={[
                { valeur: SYSTEME, libelle: t("demarrer.toutLeSon") },
                ...apps.map((a) => ({ valeur: a.id, libelle: a.name })),
              ]}
            />
          </Rangee>
          <Rangee libelle={t("demarrer.micro")}>
            <Interrupteur actif={micro} onChange={setMicro} />
          </Rangee>
        </Groupe>
        <Groupe titre={t("demarrer.reunion")}>
          <Rangee libelle={t("demarrer.titreChamp")}>
            <ChampTexte
              className="w-50"
              value={titre}
              placeholder={t("demarrer.facultatif")}
              onChange={(e) => setTitre(e.target.value)}
            />
          </Rangee>
        </Groupe>
        {!micro && (
          <p className="text-corps text-encre-second">
            {t("demarrer.sansMicro")}
          </p>
        )}
        {sansModele && (
          <Bandeau
            message={t("demarrer.sansModele")}
            actions={
              <Bouton
                onClick={() => {
                  surFermer();
                  aller("modeles");
                }}
              >
                {t("demarrer.ouvrirModeles")}
              </Bouton>
            }
          />
        )}
        {erreur && <Bandeau message={erreur} />}
      </div>
    </Dialogue>
  );
};

/** The recording on its way (Mac: the "enCours" card of VueEnregistrement). */
export const CarteEnregistrement = ({
  enregistrement,
  traitementAuto,
  direct = false,
  surErreur,
}: {
  enregistrement: RecordingStatus;
  traitementAuto: boolean;
  /** The live transcript is on: the sound is heard, as a preview. */
  direct?: boolean;
  surErreur: (message: string) => void;
}) => {
  const { t } = useTranslation("reunions");
  const [occupe, setOccupe] = useState(false);

  const agir = async (
    commande: Promise<
      | { status: "ok"; data: null }
      | { status: "error"; error: string | { code: string; message: string } }
    >,
  ) => {
    setOccupe(true);
    const r = await appeler(commande);
    setOccupe(false);
    if (!r.ok) surErreur(libelleErreur(t, r));
  };
  const { paused: pause } = enregistrement;
  const problemes = enregistrement.tracks.filter((p) => p.problem);

  return (
    <Carte>
      <div className="flex flex-col gap-moyen">
        <div className="flex items-center gap-moyen">
          <span
            aria-hidden="true"
            className={
              pause
                ? "size-3 rounded-full bg-encre-second"
                : "size-3 rounded-full bg-ambre-repli"
            }
          />
          <div className="flex min-w-0 flex-1 flex-col gap-fin">
            <p className="truncate text-corps font-medium text-encre-titre">
              {pause
                ? t("enCours.pause")
                : (enregistrement.title && titreProjet(enregistrement.title)) ||
                  t("enCours.titreDefaut")}
            </p>
            <p className="text-corps text-encre-second">
              {t("enCours.pistes", {
                pistes: enregistrement.tracks
                  .map((p) => nomVoix(p.label))
                  .join(", "),
              })}
            </p>
          </div>
          <span
            role="timer"
            aria-label={t("enCours.duree")}
            className="text-titre-section tabular-nums text-encre-titre"
          >
            {horloge(enregistrement.elapsed_secs)}
          </span>
        </div>
        <div className="flex flex-col gap-serre">
          {enregistrement.tracks.map((piste) => (
            <div key={piste.label} className="flex items-center gap-moyen">
              <span className="w-16 text-corps text-encre-second">
                {nomVoix(piste.label)}
              </span>
              <div
                role="meter"
                aria-label={t("enCours.niveau", {
                  piste: nomVoix(piste.label),
                })}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(piste.level * 100)}
                className="h-1 flex-1 overflow-hidden rounded-full bg-surface-selection"
              >
                <div
                  style={{ width: `${Math.min(1, piste.level) * 100}%` }}
                  className="h-full rounded-full bg-ambre-repli"
                />
              </div>
            </div>
          ))}
        </div>
        {problemes.map((p) => (
          <Bandeau
            key={p.label}
            message={`${nomVoix(p.label)} : ${p.problem}`}
          />
        ))}
        {enregistrement.missing.length > 0 && (
          <Bandeau
            message={t("enCours.manquantes", {
              pistes: enregistrement.missing.join(", "),
            })}
          />
        )}
        <p className="text-corps text-encre-second">
          {traitementAuto
            ? t("enCours.noteAuto")
            : direct
              ? t("enCours.noteManuelleDirect")
              : t("enCours.noteManuelle")}
        </p>
        <div className="flex gap-petit">
          <Bouton
            disabled={occupe}
            icone={
              pause ? (
                <Icone symbole="play" cote={14} />
              ) : (
                <Icone symbole="pause" cote={14} />
              )
            }
            onClick={() =>
              void agir(
                pause
                  ? commands.resumeMeetingRecording()
                  : commands.pauseMeetingRecording(),
              )
            }
          >
            {pause ? t("enCours.reprendre") : t("enCours.pause")}
          </Bouton>
          <Bouton
            disabled={occupe}
            icone={<Icone symbole="stop" cote={14} />}
            onClick={() => void agir(commands.stopMeetingRecording())}
          >
            {t("enCours.arreter")}
          </Bouton>
        </div>
      </div>
    </Carte>
  );
};

/** What a job is doing, as a line and a progress between 0 and 1 when known. */
export const etapeDe = (
  job: MeetingJob,
  t: TFunction<"reunions">,
): { libelle: string; valeur?: number } => {
  const e = job.step;
  switch (e.state) {
    case "waiting":
      return { libelle: t("traitement.attente") };
    case "pending":
      return { libelle: t("traitement.aTranscrire") };
    case "transcribing":
      return {
        libelle: t("traitement.transcription", { piste: e.track }),
        valeur: e.percent / 100,
      };
    case "separating_voices":
      return { libelle: t("traitement.voix"), valeur: e.percent / 100 };
    case "summarizing":
      return {
        libelle: t("traitement.compteRendu", { etape: e.step, total: e.total }),
        valeur: e.total > 0 ? e.step / e.total : undefined,
      };
    case "failed":
      return { libelle: e.message };
  }
};

/** Meetings being transcribed, voiced or summarized; a pending one to resume. */
export const Traitements = ({
  jobs,
  surErreur,
}: {
  jobs: MeetingJob[];
  surErreur: (message: string) => void;
}) => {
  const { t } = useTranslation("reunions");
  const aller = useNavigation((s) => s.aller);
  // Given up, a job leaves the list and the app forgets its audio: asked first.
  const [aAbandonner, setAAbandonner] = useState<MeetingJob | null>(null);
  const agir = async (
    commande: Promise<
      | { status: "ok"; data: null }
      | { status: "error"; error: string | { code: string; message: string } }
    >,
  ) => {
    const r = await appeler(commande);
    if (!r.ok) surErreur(libelleErreur(t, r));
  };
  const echecs = jobs.filter((j) => j.step.state === "failed");
  const autres = jobs.filter((j) => j.step.state !== "failed");
  const abandonner = (j: MeetingJob) => (
    <Bouton onClick={() => setAAbandonner(j)}>
      {t("traitement.abandonner")}
    </Bouton>
  );
  const sansModele = (j: MeetingJob) =>
    j.step.state === "failed" && j.step.code === "no_transcription_model";
  const moteurTexte = (j: MeetingJob) =>
    j.step.state === "failed" && j.step.code === "text_engine_failed";
  // The text engine's log, read by the app: in the Store version the file
  // sits where Windows redirects it, out of the user's reach.
  const [journal, setJournal] = useState<string | null>(null);
  const voirJournal = async () => {
    const r = await appeler(commands.textEngineLog());
    if (!r.ok) surErreur(libelleErreur(t, r));
    else setJournal(r.data);
  };
  const message = (j: MeetingJob) => {
    const titre = (j.title && titreProjet(j.title)) || t("sansTitre");
    if (sansModele(j)) return t("traitement.sansModele", { titre });
    if (moteurTexte(j)) return t("traitement.moteurTexte", { titre });
    return t("traitement.echec", {
      titre,
      message: j.step.state === "failed" ? j.step.message : "",
    });
  };

  return (
    <>
      {echecs.map((j) => (
        <Bandeau
          key={j.id}
          message={message(j)}
          actions={
            <>
              {sansModele(j) && (
                <Bouton onClick={() => aller("modeles")}>
                  {t("traitement.ouvrirModeles")}
                </Bouton>
              )}
              {moteurTexte(j) && (
                <Bouton onClick={() => void voirJournal()}>
                  {t("traitement.voirJournal")}
                </Bouton>
              )}
              <Bouton onClick={() => void agir(commands.retryMeetingJob(j.id))}>
                {t("reessayer")}
              </Bouton>
              {abandonner(j)}
            </>
          }
        />
      ))}
      {autres.length > 0 && (
        <section className="flex flex-col gap-petit">
          <Legende>{t("traitement.titre")}</Legende>
          <Carte>
            <div className="flex flex-col gap-moyen">
              {autres.map((j) => {
                const { libelle, valeur } = etapeDe(j, t);
                return (
                  <div key={j.id} className="flex flex-col gap-petit">
                    <p className="truncate text-corps text-encre-corps">
                      {(j.title && titreProjet(j.title)) || t("sansTitre")}
                    </p>
                    {j.step.state === "pending" ? (
                      <div className="flex items-center gap-petit">
                        <span className="flex-1 text-corps text-encre-second">
                          {libelle}
                        </span>
                        <Bouton
                          onClick={() =>
                            void agir(commands.processMeetingJob(j.id))
                          }
                        >
                          {t("traitement.transcrire")}
                        </Bouton>
                        {abandonner(j)}
                      </div>
                    ) : (
                      <BarreDouce libelle={libelle} valeur={valeur} />
                    )}
                  </div>
                );
              })}
            </div>
          </Carte>
        </section>
      )}
      <Dialogue
        ouvert={journal !== null}
        titre={t("traitement.journal.titre")}
        texte={t("traitement.journal.texte")}
        annuler={t("fermer")}
        onFermer={() => setJournal(null)}
        confirmer={{
          libelle: t("traitement.journal.copier"),
          desactive: !journal,
          action: () => {
            const texte = journal ?? "";
            setJournal(null);
            void copyToClipboard(texte).then((copie) => {
              if (!copie) surErreur(t("traitement.journal.copieImpossible"));
            });
          },
        }}
      >
        <pre className="max-h-55 select-text overflow-auto whitespace-pre-wrap rounded-controle bg-surface-repos p-moyen text-corps text-encre-corps">
          {journal || t("traitement.journal.vide")}
        </pre>
      </Dialogue>
      <Dialogue
        ouvert={aAbandonner !== null}
        titre={t("traitement.abandon.titre", {
          titre:
            (aAbandonner?.title && titreProjet(aAbandonner.title)) ||
            t("sansTitre"),
        })}
        texte={t("traitement.abandon.texte")}
        annuler={t("annuler")}
        onFermer={() => setAAbandonner(null)}
        confirmer={{
          libelle: t("traitement.abandon.confirmer"),
          action: () => {
            if (aAbandonner)
              commands
                .dismissMeetingJob(aAbandonner.id)
                .catch((e: unknown) =>
                  console.error("dismiss_meeting_job failed:", e),
                );
            setAAbandonner(null);
          },
        }}
      />
    </>
  );
};
