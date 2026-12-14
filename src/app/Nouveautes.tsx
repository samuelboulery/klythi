import { useTranslation } from "react-i18next";
import { Bouton } from "@/ui";
import { useNouveautes } from "./useNouveautes";

/**
 * What changed since the user last looked, once, at the top of the main
 * window: no window of its own, no sound, no badge. "Compris" puts it away
 * for good; Settings, About, turns it off or shows it again.
 */
export const Nouveautes = () => {
  const { t } = useTranslation("commun");
  const { entrees, lire } = useNouveautes();
  if (entrees.length === 0) return null;
  return (
    <section
      aria-labelledby="nouveautes-titre"
      className="mx-page flex items-start gap-moyen rounded-controle border border-arete-bandeau bg-surface-repos px-moyen py-petit"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-serre">
        <h2
          id="nouveautes-titre"
          className="text-second font-medium text-encre-titre"
        >
          {t("nouveautes.titre")}
        </h2>
        <ul className="flex flex-col gap-serre">
          {entrees.map((id) => (
            <li key={id} className="select-text text-second text-encre-corps">
              {t(`nouveautes.entrees.${id}`)}
            </li>
          ))}
        </ul>
      </div>
      <Bouton onClick={lire}>{t("nouveautes.compris")}</Bouton>
    </section>
  );
};
