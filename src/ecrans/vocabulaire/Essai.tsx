import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, type VocabularyTrial } from "@/bindings";
import { Legende, ZoneTexte, cx } from "@/ui";
import { appeler } from "./appel";
import { segments } from "./logique";
import { VocabularySheet } from "./Trame";

/** Run the real vocabulary trial only while the sheet is open. */
export const Essai = ({
  onClose,
  input,
  onChange,
}: {
  onClose: () => void;
  input: string;
  onChange: (text: string) => void;
}) => {
  const { t } = useTranslation("vocabulaire");
  const [essai, setEssai] = useState<VocabularyTrial | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    const attente = setTimeout(() => {
      void appeler(commands.tryVocabulary(input)).then((r) => {
        if (!current) return;
        if (r.ok) {
          setEssai(r.data);
          setError(null);
        } else {
          setEssai(null);
          setError(r.message);
        }
      });
    }, 200);
    return () => {
      current = false;
      clearTimeout(attente);
    };
  }, [input]);
  const n = essai?.corrected.length ?? 0;
  return (
    <VocabularySheet title={t("essai.titre")} onClose={onClose}>
      <label className="flex flex-col gap-large text-corps font-medium text-encre-titre">
        {t("essai.entendu")}
        <ZoneTexte
          data-initial-focus
          rows={4}
          className="min-h-[115px] bg-surface-taillee p-moyen! font-normal"
          value={input}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      <Legende>{t("essai.ecrit")}</Legende>
      <div aria-live="polite" className="flex flex-col gap-moyen">
        {error && (
          <p role="alert" className="text-corps text-erreur">
            {error}
          </p>
        )}
        {essai && (
          <>
            <p className="text-extrait wrap-anywhere whitespace-pre-wrap text-encre-titre">
              {segments(essai.text, essai.corrected).map((s, i) => (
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
            <p className="text-meta text-encre-second">
              {n
                ? t("essai.corriges", {
                    count: n,
                    termes: essai.corrected.join(", "),
                  })
                : t("essai.aucun")}
            </p>
          </>
        )}
      </div>
      <p className="text-meta text-encre-second">{t("essai.note")}</p>
    </VocabularySheet>
  );
};
