import { useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { phraseErreur } from "@/lib/erreurs";
import { copyToClipboard } from "@/lib/utils/clipboard";
import { Dialogue } from "@/ui";

/**
 * The text engine's log, read by the app (in the Store version the file sits
 * where Windows redirects it, out of the user's reach): `ouvrir` reads it,
 * `dialogue` shows it with a Copy button. Used wherever the engine's failure
 * is said (Meetings, Models, audit ET14).
 */
export const useJournalMoteur = (surErreur: (message: string) => void) => {
  const { t } = useTranslation("commun");
  const [journal, setJournal] = useState<string | null>(null);

  const ouvrir = async () => {
    try {
      const r = await commands.textEngineLog();
      if (r.status === "ok") setJournal(r.data);
      else {
        console.error("text_engine_log failed:", r.error);
        surErreur(phraseErreur(r.error));
      }
    } catch (e) {
      console.error("text_engine_log rejected:", e);
      surErreur(phraseErreur(e));
    }
  };

  const dialogue = (
    <Dialogue
      ouvert={journal !== null}
      titre={t("journalMoteur.titre")}
      texte={t("journalMoteur.texte")}
      annuler={t("journalMoteur.fermer")}
      onFermer={() => setJournal(null)}
      confirmer={{
        libelle: t("journalMoteur.copier"),
        desactive: !journal,
        action: () => {
          const texte = journal ?? "";
          setJournal(null);
          void copyToClipboard(texte).then((copie) => {
            if (!copie) surErreur(t("journalMoteur.copieImpossible"));
          });
        },
      }}
    >
      <pre className="max-h-55 select-text overflow-auto whitespace-pre-wrap rounded-controle bg-surface-repos p-moyen text-corps text-encre-corps">
        {journal || t("journalMoteur.vide")}
      </pre>
    </Dialogue>
  );

  return { ouvrir, dialogue, libelle: t("journalMoteur.voir") };
};
