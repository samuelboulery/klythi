import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  commands,
  type VocabularyTerm,
  type VocabularyTrial,
} from "@/bindings";
import { appeler } from "@/ecrans/vocabulaire/appel";
import { Carte, Legende, ZoneTexte, cx } from "@/ui";
import { segments } from "./logique";

/**
 * A sentence as an engine heard it, and what Klythi writes from it with the
 * saved list (`try_vocabulary`): the corrected terms are marked.
 */
export const Essai = ({ termes }: { termes: VocabularyTerm[] }) => {
  const { t } = useTranslation("vocabulaire");
  const [texte, setTexte] = useState(() => t("essai.exemple"));
  const [essai, setEssai] = useState<VocabularyTrial | null>(null);

  useEffect(() => {
    const attente = setTimeout(() => {
      void appeler(commands.tryVocabulary(texte)).then((r) => {
        if (r.ok) setEssai(r.data);
      });
    }, 200);
    return () => clearTimeout(attente);
  }, [texte, termes]);

  const n = essai?.corrected.length ?? 0;
  return (
    <Carte className="flex flex-col gap-petit">
      <Legende>{t("essai.titre")}</Legende>
      <label className="flex flex-col gap-serre text-corps text-encre-second">
        {t("essai.entendu")}
        <ZoneTexte
          rows={4}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
        />
      </label>
      <span className="text-corps text-encre-second">{t("essai.ecrit")}</span>
      <p aria-live="polite" className="text-corps text-encre-corps">
        {essai &&
          segments(essai.text, essai.corrected).map((s, i) => (
            <span
              key={i}
              className={cx(
                s.corrige &&
                  "rounded-touche bg-surface-selection px-fin text-encre-titre",
              )}
            >
              {s.texte}
            </span>
          ))}
      </p>
      <span className="text-corps text-encre-second">
        {n
          ? t("essai.corriges", {
              count: n,
              termes: essai?.corrected.join(", "),
            })
          : t("essai.aucun")}
      </span>
      <span className="text-corps text-encre-second">{t("essai.note")}</span>
    </Carte>
  );
};
