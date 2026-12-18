import { useTranslation } from "react-i18next";
import { useNavigation } from "@/app/navigation";
import { useSettings } from "@/hooks/useSettings";
import { useOsType } from "@/hooks/useOsType";
import { Bouton, Groupe, Rangee } from "@/ui";
import { ChampNombre, usePlage } from "../controles";

const Collage = () => {
  const { t } = useTranslation("reglages");
  const os = useOsType();
  const { settings, updateSetting } = useSettings();
  const plage = usePlage();
  if (!settings) return null;
  const touche = os === "macos" ? "⌘V" : "Ctrl+V";
  return (
    <Groupe titre={t("texte.collage.titre")} note={t("texte.collage.note")}>
      <Rangee
        libelle={t("texte.collage.avant", { touche })}
        aide={plage(0, 500, "ms")}
      >
        <ChampNombre
          nom={t("texte.collage.avant", { touche })}
          valeur={settings.paste_delay_ms ?? 60}
          bornes={[0, 500]}
          unite="ms"
          onChange={(v) => void updateSetting("paste_delay_ms", v)}
        />
      </Rangee>
      <Rangee libelle={t("texte.collage.apres")} aide={plage(100, 10000, "ms")}>
        <ChampNombre
          nom={t("texte.collage.apres")}
          valeur={settings.paste_delay_after_ms ?? 600}
          bornes={[100, 10000]}
          unite="ms"
          onChange={(v) => void updateSetting("paste_delay_after_ms", v)}
        />
      </Rangee>
    </Groupe>
  );
};

/** The vocabulary and the replacements have their own section now. */
const VersVocabulaire = () => {
  const { t } = useTranslation("reglages");
  const aller = useNavigation((s) => s.aller);
  return (
    <Groupe titre={t("texte.vocabulaire.titre")}>
      <Rangee libelle={t("texte.vocabulaire.deplace")}>
        <Bouton onClick={() => aller("vocabulaire")}>
          {t("texte.vocabulaire.ouvrir")}
        </Bouton>
      </Rangee>
    </Groupe>
  );
};

/** The Mac's "Texte" section: pasting, then the way to Vocabulary. */
export const Texte = () => (
  <>
    <Collage />
    <VersVocabulaire />
  </>
);
