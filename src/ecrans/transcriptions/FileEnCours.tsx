import { useTranslation } from "react-i18next";
import type { FileJob } from "@/bindings";
import { BarreDouce, Bouton, DetailTechnique, Groupe, Icone, Roue } from "@/ui";

/**
 * The queue (Mac: libelleAttente and the progress of EtatFichier): one row
 * per request, its progress, cancel while it waits or runs, remove and open
 * once it is over.
 */
export const FileEnCours = ({
  jobs,
  surAnnuler,
  surRetirer,
  surReessayer,
  surOuvrir,
}: {
  jobs: FileJob[];
  surAnnuler: (id: string) => void;
  surRetirer: (id: string) => void;
  /** Transcribed again with the same files: a failed request (ET13), or a
   * finished one in the language it seems to be spoken in (MAC-T-03). */
  surReessayer: (id: string, langue?: string) => void;
  surOuvrir: (projet: string, job: string) => void;
}) => {
  const { t, i18n } = useTranslation("transcriptions");
  const langues = new Intl.DisplayNames([i18n.language], { type: "language" });
  if (jobs.length === 0) return null;
  return (
    <Groupe titre={t("file.titre", { count: jobs.length })}>
      {jobs.map((job) => {
        const nom =
          job.names.length > 1
            ? t("file.pistes", {
                count: job.names.length,
                noms: job.names.join(", "),
              })
            : (job.names[0] ?? "");
        const e = job.state;
        const enCours = e.state === "waiting" || e.state === "transcribing";
        return (
          <div
            key={job.id}
            className="flex items-center gap-moyen px-large py-moyen"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-serre">
              {e.state === "transcribing" ? (
                <BarreDouce
                  libelle={t("file.transcription", { nom })}
                  valeur={e.percent / 100}
                  detail={`${e.percent} %`}
                />
              ) : (
                <>
                  <span className="truncate text-corps text-encre-corps">
                    {nom}
                  </span>
                  <span
                    role={e.state === "failed" ? "alert" : undefined}
                    className="flex items-center gap-petit text-corps text-encre-second"
                  >
                    {e.state === "waiting" && (
                      <Roue cote={12} libelle={t("file.attente")} />
                    )}
                    {e.state === "failed" && (
                      <Icone symbole="exclamationmark.triangle" cote={12} />
                    )}
                    {e.state === "waiting" && t("file.attente")}
                    {e.state === "done" && t("file.fini")}
                    {e.state === "cancelled" && t("file.annulee")}
                    {e.state === "failed" && t(`file.echec.${e.reason}`)}
                  </span>
                  {e.state === "done" && e.heard_language && (
                    <span className="flex items-center gap-petit text-corps text-encre-titre">
                      <Icone symbole="exclamationmark.triangle" cote={12} />
                      {t("file.autreLangue", {
                        langue: langues.of(e.heard_language),
                      })}
                    </span>
                  )}
                  {e.state === "failed" && (
                    <DetailTechnique texte={e.message} />
                  )}
                </>
              )}
            </div>
            {e.state === "failed" && (
              <Bouton onClick={() => surReessayer(job.id)}>
                {t("file.reessayer")}
              </Bouton>
            )}
            {e.state === "done" && e.heard_language && (
              <Bouton
                onClick={() =>
                  surReessayer(job.id, e.heard_language ?? undefined)
                }
              >
                {t("file.retranscrire", {
                  langue: langues.of(e.heard_language),
                })}
              </Bouton>
            )}
            {e.state === "done" && (
              <Bouton onClick={() => surOuvrir(e.project_id, job.id)}>
                {t("file.ouvrir")}
              </Bouton>
            )}
            {enCours ? (
              <Bouton onClick={() => surAnnuler(job.id)}>{t("annuler")}</Bouton>
            ) : (
              <Bouton onClick={() => surRetirer(job.id)}>
                {t("file.retirer")}
              </Bouton>
            )}
          </div>
        );
      })}
    </Groupe>
  );
};
