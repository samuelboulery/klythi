import { phraseErreur } from "@/lib/erreurs";
import { useCallback, useEffect, useState } from "react";
import { version } from "@tauri-apps/plugin-os";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  commands,
  type Access,
  type MacPermission,
  type MacPermissions,
} from "@/bindings";

/**
 * The one without which dictation does nothing. Without `accessibility`, the
 * text is copied instead of pasted. Only a global override requires the
 * full-page warning on macOS 27.3.
 */
export const necessaires = (p: MacPermissions) => p.microphone === "granted";

/** One read a second while the screen is up: System Settings answers out of sight. */
const RYTHME_MS = 1000;

// Compare the components, not a decimal number (27.10 comes after 27.3).
function controlPane() {
  const [major, minor] = version().split(".").map(Number);
  if (major > 27 || (major === 27 && minor >= 3)) return "apps";
  return major === 27 ? "device" : "accessibility";
}

export interface AutorisationsMac {
  etat: MacPermissions | null;
  /** The first read failed: the screen says so and lets the user through. */
  echec: boolean;
  /** Accessibility was asked once: the next click opens System Settings. */
  accessibiliteDemandee: boolean;
  pane: ReturnType<typeof controlPane>;
  demander: (permission: MacPermission) => Promise<string | null>;
}

/**
 * Reads the three macOS permissions, then again every second and whenever
 * the window comes back to the front, while `actif`. `demander` shows the
 * system's prompt the first time on older Macs. Since macOS 27.3 the
 * user adds Klythi directly in System Settings, after reading the guide.
 */
export const useAutorisationsMac = (actif: boolean): AutorisationsMac => {
  const [etat, setEtat] = useState<MacPermissions | null>(null);
  const [echec, setEchec] = useState(false);
  const [accessibiliteDemandee, setAccessibiliteDemandee] = useState(false);
  const pane = controlPane();

  const lire = useCallback(async () => {
    try {
      setEtat(await commands.getMacosPermissions());
      setEchec(false);
    } catch (e) {
      console.error("macOS permissions could not be read:", e);
      setEchec(true);
    }
  }, []);

  useEffect(() => {
    if (!actif) return;
    void lire();
    const minuterie = setInterval(() => void lire(), RYTHME_MS);
    const ecoute = getCurrentWindow().onFocusChanged(({ payload }) => {
      if (payload) void lire();
    });
    return () => {
      clearInterval(minuterie);
      ecoute.then((arreter) => arreter()).catch(() => undefined);
    };
  }, [actif, lire]);

  const demander = useCallback(
    async (permission: MacPermission) => {
      try {
        const reponse =
          permission === "accessibility" &&
          (pane === "apps" || accessibiliteDemandee)
            ? await commands.openMacosPrivacySettings(permission)
            : await commands.requestMacosPermission(permission);
        if (reponse.status === "error") return phraseErreur(reponse.error);
        if (permission === "accessibility") setAccessibiliteDemandee(true);
        await lire();
        return null;
      } catch (error) {
        return phraseErreur(error);
      }
    },
    [accessibiliteDemandee, lire, pane],
  );

  return { etat, echec, accessibiliteDemandee, demander, pane };
};

export type { Access };
