import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, type VocabularyStatus } from "@/bindings";
import { useSettings } from "@/hooks/useSettings";
import { appeler } from "@/ecrans/modes/appel";
import { MAX_VOCABULAIRE } from "@/ecrans/reglages/dictionnaire";
import { Carte, Icone } from "@/ui";

const CLE = {
  "while-listening": "pendant",
  "after-only": "apres",
  "no-model": "aucun",
} as const;

/**
 * Whether the chosen model hears the list while it listens, or only gets
 * corrected after: what the person can expect from their terms.
 */
export const Moteur = ({ nombre }: { nombre: number }) => {
  const { t } = useTranslation("vocabulaire");
  const { settings } = useSettings();
  const [etat, setEtat] = useState<VocabularyStatus | null>(null);
  const modele = settings?.selected_model;

  useEffect(() => {
    void appeler(commands.getVocabularyStatus()).then((r) => {
      if (r.ok) setEtat(r.data);
    });
  }, [modele]);

  if (!etat) return null;
  const cle = CLE[etat.hearing];
  const nom =
    etat.model_id === "apple-speech"
      ? t("moteur.macos")
      : (etat.model_name ?? etat.model_id ?? "");
  return (
    <Carte className="flex items-center gap-moyen">
      <Icone
        symbole={cle === "pendant" ? "mic" : "text.append"}
        className="shrink-0 text-encre-second"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-fin">
        <span className="text-corps text-encre-titre">
          {t(`moteur.${cle}.titre`, { modele: nom })}
        </span>
        <span className="text-second text-encre-second">
          {t(`moteur.${cle}.detail`)}
        </span>
      </span>
      <span className="shrink-0 rounded-icone bg-surface-repos px-demi text-mention text-encre-corps tabular-nums">
        {t("moteur.compte", { count: nombre, max: MAX_VOCABULAIRE })}
      </span>
    </Carte>
  );
};
