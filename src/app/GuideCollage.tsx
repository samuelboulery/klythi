import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Bandeau, Bouton, Feuille } from "@/ui";

/** Leave the instructions open while the user switches to System Settings. */
export function GuideCollage({
  granted,
  error,
  openSettings,
  close,
}: {
  granted: boolean;
  error: string | null;
  openSettings: () => void;
  close: () => void;
}) {
  const { t } = useTranslation("accueil", { keyPrefix: "permissions" });
  const { t: common } = useTranslation("commun");
  const title = useId();
  return (
    <Feuille large idTitre={title} onFermer={close}>
      <div className="flex flex-col gap-large p-page text-corps">
        <div className="flex flex-col gap-petit">
          <h2
            id={title}
            tabIndex={-1}
            data-initial-focus
            className="text-titre-section text-encre-titre"
          >
            {t("guide.titre")}
          </h2>
          <p>{t("guide.usage")}</p>
        </div>
        <ol className="flex list-decimal flex-col gap-moyen pl-large marker:font-semibold marker:text-accent">
          {(["ajouter", "choisir", "confirmer"] as const).map((step) => (
            <li key={step} className="pl-serre">
              <strong className="font-semibold text-encre-titre">
                {t(`guide.${step}.titre`)}
              </strong>
              <p className="text-encre-second">{t(`guide.${step}.texte`)}</p>
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-petit border-t border-arete-filet pt-moyen">
          <p className="text-encre-second">{t("guide.modifier")}</p>
          <p role="status">{t(granted ? "appsOk" : "guide.manuel")}</p>
        </div>
        {error && <Bandeau message={error} />}
        <div className="flex flex-wrap justify-end gap-petit">
          <Bouton onClick={close}>{common("fenetre.fermer")}</Bouton>
          <Bouton variante="plein" onClick={openSettings}>
            {t("ouvrir")}
          </Bouton>
        </div>
      </div>
    </Feuille>
  );
}
