import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { commands } from "@/bindings";
import { useOsType } from "@/hooks/useOsType";
import { notify } from "@/stores/noticeStore";
import { Bandeau, Bouton } from "@/ui";
import { useNavigation } from "./navigation";
import { necessaires } from "./useAutorisationsMac";

/**
 * Whether the microphone is refused in Windows' privacy settings. Unreadable
 * or unsupported (Windows 10 before the privacy settings): not refused, no
 * alert on a guess.
 */
const microRefuseWindows = () =>
  commands
    .getWindowsMicrophonePermissionStatus()
    .then((p) => p.supported && p.overall_access === "denied");

/**
 * macOS: says so for as long as the microphone or Accessibility is missing,
 * after a "Plus tard" on the permissions screen or a grant taken back in
 * System Settings. Without it the app looks ready and dictation does
 * nothing. Read when the app opens and each time its window comes back to
 * the front, which is when System Settings may have changed the answer.
 * Windows: the same for a microphone refused in the privacy settings, with
 * the way to the setting itself (audit ET12).
 */
export const AutorisationsManquantes = () => {
  const { t } = useTranslation("commun");
  const os = useOsType();
  const aller = useNavigation((s) => s.aller);
  const [manquantes, setManquantes] = useState(false);

  useEffect(() => {
    if (os !== "macos" && os !== "windows") return;
    const lire = () =>
      (os === "macos"
        ? commands.getMacosPermissions().then((p) => !necessaires(p))
        : microRefuseWindows()
      )
        .then(setManquantes)
        // Unreadable: no alert on a guess, Settings shows the read failed.
        .catch((e) => console.warn("permissions could not be read:", e));
    void lire();
    const ecoute = getCurrentWindow().onFocusChanged(({ payload }) => {
      if (payload) void lire();
    });
    return () => {
      ecoute.then((arreter) => arreter()).catch(() => undefined);
    };
  }, [os]);

  if (!manquantes) return null;
  if (os === "windows")
    return (
      <div className="px-page pt-moyen">
        <Bandeau
          message={t("autorisations.microRefuseWindows")}
          actions={
            <Bouton
              variante="doux"
              onClick={() => {
                commands
                  .openMicrophonePrivacySettings()
                  .then((r) => {
                    if (r.status === "error") throw new Error(r.error);
                  })
                  .catch((e: unknown) =>
                    notify({
                      title: t("autorisations.parametresEchec"),
                      detail: String(e),
                      level: "error",
                    }),
                  );
              }}
            >
              {t("autorisations.ouvrirParametres")}
            </Bouton>
          }
        />
      </div>
    );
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
