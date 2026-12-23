import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands, type VocabularyStatus } from "@/bindings";
import { useSettings } from "@/hooks/useSettings";
import { appeler } from "./appel";
import { MAX_VOCABULAIRE } from "@/ecrans/reglages/dictionnaire";
import { Bouton, Icone } from "@/ui";
import { Essai } from "./Essai";

const CLE = {
  "while-listening": "pendant",
  "after-only": "apres",
  "no-model": "aucun",
} as const;

export const Moteur = ({ nombre }: { nombre: number | null }) => {
  const { t } = useTranslation("vocabulaire");
  const { settings } = useSettings();
  const [etat, setEtat] = useState<VocabularyStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState(() => t("essai.exemple"));
  const modele = settings?.selected_model;

  useEffect(() => {
    let current = true;
    void appeler(commands.getVocabularyStatus()).then((r) => {
      if (current) setEtat(r.ok ? r.data : null);
    });
    return () => {
      current = false;
    };
  }, [modele]);

  const cle = etat && CLE[etat.hearing];
  const nom =
    etat?.model_id === "apple-speech"
      ? t("moteur.macos")
      : (etat?.model_name ?? etat?.model_id ?? t("moteur.aucun.titre"));
  return (
    <>
      <div className="flex flex-wrap items-center gap-moyen rounded-carte bg-fond px-5 py-large">
        <Icone
          symbole={cle === "pendant" ? "mic" : "cpu"}
          cote={18}
          className="shrink-0 text-accent"
        />
        <span className="flex min-w-36 flex-1 flex-col gap-serre">
          {etat && (
            <span className="text-corps font-medium text-encre-titre">
              {nom}
            </span>
          )}
          <span className="text-meta text-encre-second">
            {nombre !== null &&
              t("moteur.compte", { count: nombre, max: MAX_VOCABULAIRE })}
            {cle && (
              <span
                className={
                  nombre !== null
                    ? "before:content-['·'] before:mx-demi"
                    : undefined
                }
              >
                {t(`moteur.${cle}.etat`)}
              </span>
            )}
          </span>
        </span>
        <Bouton aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {t("essai.titre")}
        </Bouton>
      </div>
      {cle && (
        <p className="text-meta text-encre-second">
          {t(`moteur.${cle}.detail`)}
        </p>
      )}
      {open && (
        <Essai
          input={input}
          onChange={setInput}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};
