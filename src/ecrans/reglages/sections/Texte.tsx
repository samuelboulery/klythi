import { useTranslation } from "react-i18next";
import type { PasteMethod } from "@/bindings";
import { useNavigation } from "@/app/navigation";
import { useSettings } from "@/hooks/useSettings";
import { useOsType } from "@/hooks/useOsType";
import { libelleRaccourci } from "@/lib/utils/keyboard";
import { Bouton, Groupe, Rangee, Selecteur } from "@/ui";
import { ChampNombre, usePlage } from "../controles";

// The keys each paste method presses, Mac then PC (Command stands for Ctrl
// on the Mac). Direct typing presses none.
const TOUCHES: Partial<Record<PasteMethod, [string, string]>> = {
  ctrl_v: ["command+v", "ctrl+v"],
  shift_insert: ["shift+insert", "shift+insert"],
  ctrl_shift_v: ["command+shift+v", "ctrl+shift+v"],
};

const Collage = () => {
  const { t, i18n } = useTranslation("reglages");
  const os = useOsType();
  const { settings, updateSetting } = useSettings();
  const plage = usePlage();
  if (!settings) return null;
  const mac = os === "macos";
  const touches = TOUCHES[settings.paste_method ?? "ctrl_v"];
  const touche = touches
    ? libelleRaccourci(touches[mac ? 0 : 1], mac, i18n.language)
    : null;
  const avant = touche
    ? t("texte.collage.avant", { touche })
    : t("texte.collage.avantFrappe");
  return (
    <Groupe titre={t("texte.collage.titre")} note={t("texte.collage.note")}>
      {/* No choice on the Mac: ⌘V suits it. */}
      {!mac && (
        <Rangee
          libelle={t("texte.collage.methode")}
          aide={t("texte.collage.methodeAide")}
        >
          <Selecteur
            largeur={240}
            valeur={settings.paste_method ?? "ctrl_v"}
            onChange={(v) => void updateSetting("paste_method", v)}
            options={(
              ["ctrl_v", "direct", "shift_insert", "ctrl_shift_v"] as const
            ).map((v) => ({
              valeur: v,
              libelle: t(`texte.collage.methodes.${v}`),
            }))}
          />
        </Rangee>
      )}
      <Rangee libelle={avant} aide={plage(0, 500, "ms")}>
        <ChampNombre
          nom={avant}
          valeur={settings.paste_delay_ms ?? 60}
          bornes={[0, 500]}
          unite="ms"
          onChange={(v) => void updateSetting("paste_delay_ms", v)}
        />
      </Rangee>
      <Rangee libelle={t("texte.collage.apres")} aide={plage(10, 10000, "ms")}>
        <ChampNombre
          nom={t("texte.collage.apres")}
          valeur={settings.paste_delay_after_ms ?? 60}
          bornes={[10, 10000]}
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
