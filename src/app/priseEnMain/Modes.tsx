import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconeMode } from "@/ecrans/modes/IconeMode";
import { Bandeau, Bouton, Choix } from "@/ui";
import { EnteteEtape } from "./Cadre";
import { useModeleTexte } from "./ModeleEtape";

/** The six shipped modes, in the app's order, with their icon and tint. */
const MODES = [
  { cle: "brut", icone: "mic", teinte: "gray" },
  { cle: "nettoyage", icone: "wand", teinte: "teal" },
  { cle: "message", icone: "message", teinte: "blue" },
  { cle: "courriel", icone: "mail", teinte: "indigo" },
  { cle: "note", icone: "note", teinte: "orange" },
  { cle: "consigne", icone: "append", teinte: "purple" },
] as const;

/**
 * One sentence, as each mode writes it. The rewrites are written in
 * advance: the text model may not be there yet, and a first look should
 * not wait for it.
 */
export const EtapeModes = ({
  onModeleTexte,
}: {
  /** Where a missing text model is chosen. */
  onModeleTexte: () => void;
}) => {
  const { t } = useTranslation("accueil");
  const [choisi, setChoisi] = useState(1);
  const { pret } = useModeleTexte();
  const mode = MODES[choisi];
  const ex = `modes.exemples.${mode.cle}`;
  const consigne = mode.cle === "consigne";

  return (
    <>
      <EnteteEtape
        legende={t("modes.legende")}
        titre={t("modes.titre")}
        texte={t("modes.texte")}
      />
      <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-large">
        <Choix
          aria-label={t("modes.liste")}
          forme="ligne"
          className="surface-taillee flex flex-col gap-fin rounded-carte p-demi"
          valeur={mode.cle}
          onChange={(cle) => setChoisi(MODES.findIndex((m) => m.cle === cle))}
          options={MODES.map((m) => ({
            valeur: m.cle,
            contenu: (
              <>
                <IconeMode icone={m.icone} teinte={m.teinte} cote={22} />
                {t(`modes.exemples.${m.cle}.nom`)}
              </>
            ),
          }))}
        />
        <section
          aria-live="polite"
          className="surface-taillee flex flex-col gap-moyen rounded-carte p-large"
        >
          <p className="text-legende uppercase text-encre-second">
            {consigne ? t("modes.ditConsigne") : t("modes.dit")}
          </p>
          <p className="text-corps text-encre-second">
            {consigne
              ? t(`${ex}.avant`)
              : t("modes.citation", { phrase: t("modes.phrase") })}
          </p>
          <div className="h-px bg-arete-filet" />
          <p className="text-legende uppercase text-encre-second">
            {t("modes.ecrit")}
          </p>
          <p
            key={mode.cle}
            className="min-h-18 animate-ecran whitespace-pre-line text-corps text-encre-titre"
          >
            {t(`${ex}.apres`)}
          </p>
          <div className="h-px bg-arete-filet" />
          <p className="text-corps text-encre-second">{t(`${ex}.quand`)}</p>
        </section>
      </div>
      {mode.cle !== "brut" && !pret && (
        <Bandeau
          message={t("modes.sansTexte")}
          actions={
            <Bouton onClick={onModeleTexte}>{t("modes.choisirTexte")}</Bouton>
          }
        />
      )}
    </>
  );
};
