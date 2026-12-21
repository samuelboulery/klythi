import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Bandeau, Bouton, Choix } from "@/ui";
import { EnteteEtape } from "./Cadre";
import { useModeleTexte } from "./ModeleEtape";

/** The six shipped modes in app order. */
const MODES = [
  "brut",
  "nettoyage",
  "message",
  "courriel",
  "note",
  "consigne",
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
  const ex = `modes.exemples.${mode}`;
  const consigne = mode === "consigne";

  return (
    <>
      <EnteteEtape
        legende={t("modes.legende")}
        titre={t("modes.titre")}
        texte={t("modes.texte")}
      />
      <div className="flex min-w-0 flex-col gap-large">
        <Choix
          aria-label={t("modes.liste")}
          forme="ligne"
          className="flex flex-wrap gap-demi [&_[role=radio][aria-checked=false]]:border-arete-controle"
          valeur={mode}
          onChange={(cle) => setChoisi(MODES.indexOf(cle))}
          options={MODES.map((m) => ({
            valeur: m,
            contenu: t(`modes.exemples.${m}.nom`),
          }))}
        />
        <section aria-live="polite" className="flex flex-col gap-moyen">
          <p className="font-mono text-legende uppercase text-encre-second">
            {consigne ? t("modes.ditConsigne") : t("modes.dit")}
          </p>
          <p className="text-corps text-encre-second">
            {consigne
              ? t(`${ex}.avant`)
              : t("modes.citation", { phrase: t("modes.phrase") })}
          </p>
          <div className="h-px bg-arete-filet" />
          <p className="font-mono text-legende uppercase text-encre-second">
            {t("modes.ecrit")}
          </p>
          <p
            key={mode}
            className="min-h-18 animate-ecran rounded-controle bg-fond p-large text-titre-section font-normal whitespace-pre-line text-encre-titre"
          >
            {t(`${ex}.apres`)}
          </p>
          <div className="h-px bg-arete-filet" />
          <p className="text-corps text-encre-second">{t(`${ex}.quand`)}</p>
        </section>
      </div>
      {mode !== "brut" && !pret && (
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
