import { useCallback, useEffect, useState } from "react";
import { commands, type VocabularyTerm } from "@/bindings";
import { useSettings } from "@/hooks/useSettings";
import { appeler } from "@/ecrans/vocabulaire/appel";

/**
 * The vocabulary as Rust keeps it (`get_vocabulary`), and `enregistrer`,
 * which writes a whole list and answers the failure's sentence, or null;
 * `relire` reads it again after an import.
 */
export const useVocabulaire = () => {
  const { refreshSettings } = useSettings();
  const [termes, setTermes] = useState<VocabularyTerm[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const relire = useCallback(() => {
    void appeler(commands.getVocabulary()).then((r) => {
      if (r.ok) setTermes(r.data);
      else setErreur(r.message);
    });
  }, []);

  useEffect(relire, [relire]);

  const enregistrer = useCallback(
    async (liste: VocabularyTerm[]): Promise<string | null> => {
      const r = await appeler(commands.setVocabulary(liste));
      if (!r.ok) return r.message;
      setTermes(r.data);
      setErreur(null);
      // The forms are the custom words of the other settings.
      void refreshSettings();
      return null;
    },
    [refreshSettings],
  );

  return { termes, erreur, enregistrer, relire };
};
