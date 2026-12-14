import {
  commands,
  events,
  type KlythiSettings,
  type ColorTheme,
} from "@/bindings";

/** The theme a window draws with: "systeme" resolved by the OS's scheme. */
export type ThemeApplique = Exclude<ColorTheme, "systeme">;

const sombre = () => window.matchMedia("(prefers-color-scheme: dark)");

export const themeApplique = (theme: ColorTheme): ThemeApplique =>
  theme === "systeme"
    ? sombre().matches
      ? "obsidienne"
      : "porcelaine"
    : theme;

let choisi: ColorTheme = "obsidienne";

const poser = () => {
  document.documentElement.dataset.theme = themeApplique(choisi);
};

/** Sets the theme at once, before the backend confirms it (Settings). */
export const appliquerTheme = (theme: ColorTheme) => {
  choisi = theme;
  poser();
};

/**
 * Draws this window in the chosen theme (`KlythiSettings.theme`) and follows
 * it: every window gets `KlythiSettingsChanged`, and "systeme" follows the OS
 * when it switches between light and dark. Obsidienne until the settings load.
 */
export const suivreTheme = () => {
  poser();
  const recevoir = (s: KlythiSettings) => appliquerTheme(s.theme);
  commands
    .getKlythiSettings()
    .then((r) => {
      if (r.status === "ok") recevoir(r.data);
      else console.error("theme: get_klythi_settings refused:", r.error);
    })
    .catch((e) => console.error("theme: get_klythi_settings failed:", e));
  events.klythiSettingsChanged
    .listen((e) => recevoir(e.payload.settings))
    .catch((e) => console.error("theme: listener failed:", e));
  sombre().addEventListener("change", () => {
    if (choisi === "systeme") poser();
  });
};
