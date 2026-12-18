import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { commands } from "@/bindings";
import { useOsType } from "@/hooks/useOsType";
import { Bandeau, Bouton } from "@/ui";
import { useNavigation } from "./navigation";
import { necessaires } from "./useAutorisationsMac";

/**
 * macOS: says so for as long as the microphone or Accessibility is missing,
 * after a "Plus tard" on the permissions screen or a grant taken back in
 * System Settings. Without it the app looks ready and dictation does
 * nothing. Read when the app opens and each time its window comes back to
 * the front, which is when System Settings may have changed the answer.
 */
export const AutorisationsManquantes = () => {
  const { t } = useTranslation("commun");
  const os = useOsType();
  const aller = useNavigation((s) => s.aller);
  const [manquantes, setManquantes] = useState(false);

  useEffect(() => {
    if (os !== "macos") return;
    const lire = () =>
      commands
        .getMacosPermissions()
        .then((p) => setManquantes(!necessaires(p)))
        // Unreadable: no alert on a guess, Settings shows the read failed.
        .catch((e) => console.warn("macOS permissions could not be read:", e));
    void lire();
    const ecoute = getCurrentWindow().onFocusChanged(({ payload }) => {
      if (payload) void lire();
    });
    return () => {
      ecoute.then((arreter) => arreter()).catch(() => undefined);
    };
  }, [os]);

  if (!manquantes) return null;
  return (
    <div className="px-page pt-moyen">
      <Bandeau
        message={t("autorisations.manquantes")}
        actions={
          <Bouton variante="doux" onClick={() => aller("reglages", "dictee")}>
            {t("autorisations.voir")}
          </Bouton>
        }
      />
    </div>
  );
};
