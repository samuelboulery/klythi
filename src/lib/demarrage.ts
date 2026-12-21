import { platform } from "@tauri-apps/plugin-os";
import { suivreTheme } from "./theme";

/**
 * What a page of the main bundle sets before its first render: the platform
 * on <html> (`data-platform`, which scopes the Windows and Mac scales and
 * styles) and the chosen color theme, followed. The shell (boot.tsx) and the
 * gallery (src/dev/galerie.tsx) start the same way.
 */
export const preparerDocument = () => {
  document.documentElement.dataset.platform = platform();
  suivreTheme();
};
