import { useTranslation } from "react-i18next";
import {
  changerLangue,
  getSupportedLanguage,
  SUPPORTED_LANGUAGES,
} from "@/i18n";
import { Selecteur } from "@/ui";

/**
 * The interface language, each one named in itself ("English", "Français")
 * so that a reader lost in the other one still finds theirs. Used in
 * Settings and on the first-launch screens.
 */
export const ChoixLangue = ({ largeur }: { largeur?: number }) => {
  const { t, i18n } = useTranslation("reglages");
  return (
    <Selecteur
      aria-label={t("apparence.langue.libelle")}
      largeur={largeur}
      valeur={getSupportedLanguage(i18n.language) ?? i18n.language}
      onChange={(code) => void changerLangue(code)}
      options={SUPPORTED_LANGUAGES.map((l) => ({
        valeur: l.code,
        libelle: l.nativeName,
      }))}
    />
  );
};
