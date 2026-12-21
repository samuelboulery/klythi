import { getCurrentWebview } from "@tauri-apps/api/webview";
import { type } from "@tauri-apps/plugin-os";
import { commands, events, type KlythiSettings } from "@/bindings";

/**
 * Zooms of the main window, in percent (Rust keeps it within 80 to 200).
 * macOS gives the webview no text size of its own: Cmd+ and Cmd− and the
 * setting in Settings, Appearance are the way to read larger (audit
 * A11Y-03). Windows already zooms by its text size; Ctrl+ adds to it.
 */
export const ZOOMS = [80, 90, 100, 110, 125, 150, 175, 200] as const;

let courant = 100;

const poser = (zoom: number) => {
  courant = zoom;
  getCurrentWebview()
    .setZoom(zoom / 100)
    .catch((e) => console.error("zoom: set_webview_zoom failed:", e));
};

/** The zoom one step up (`1`) or down (`-1`) from `zoom`, within ZOOMS. */
export const zoomVoisin = (zoom: number, pas: 1 | -1) => {
  if (pas === 1) return ZOOMS.find((z) => z > zoom) ?? ZOOMS[ZOOMS.length - 1];
  return [...ZOOMS].reverse().find((z) => z < zoom) ?? ZOOMS[0];
};

/** What a key press asks of the zoom, or null: Cmd (macOS) or Ctrl with
 * +, = (the + key without Shift), − or 0. */
export const zoomDemande = (
  e: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey">,
  mac: boolean,
  zoom: number,
): number | null => {
  if (e.altKey || (mac ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey))
    return null;
  if (e.key === "+" || e.key === "=") return zoomVoisin(zoom, 1);
  if (e.key === "-") return zoomVoisin(zoom, -1);
  if (e.key === "0") return 100;
  return null;
};

/** Saves a zoom the keyboard chose, the rest of the settings as kept. */
const enregistrer = async (zoom: number) => {
  const r = await commands.getKlythiSettings();
  if (r.status !== "ok") throw new Error(r.error.message);
  const w = await commands.setKlythiSettings({ ...r.data, zoom });
  if (w.status !== "ok") throw new Error(w.error.message);
};

/**
 * The main window at the chosen zoom (`KlythiSettings.zoom`), followed when
 * Settings changes it, and the keyboard's Cmd+ / Cmd− / Cmd0 (Ctrl on
 * Windows), saved.
 */
export const suivreZoom = () => {
  const recevoir = (s: KlythiSettings) => {
    if (s.zoom !== courant) poser(s.zoom);
  };
  commands
    .getKlythiSettings()
    .then((r) => {
      if (r.status === "ok") recevoir(r.data);
      else console.error("zoom: get_klythi_settings refused:", r.error);
    })
    .catch((e) => console.error("zoom: get_klythi_settings failed:", e));
  events.klythiSettingsChanged
    .listen((e) => recevoir(e.payload.settings))
    .catch((e) => console.error("zoom: listener failed:", e));
  const mac = type() === "macos";
  window.addEventListener("keydown", (e) => {
    const zoom = zoomDemande(e, mac, courant);
    if (zoom === null) return;
    e.preventDefault();
    if (zoom === courant) return;
    poser(zoom);
    enregistrer(zoom).catch((err) => console.error("zoom: not saved:", err));
  });
};
