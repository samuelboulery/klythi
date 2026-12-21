// The webview's own context menu (Back, Reload, Save as, Print… on
// WebView2; Reload on WKWebView) has nothing to do in Klythi's windows, and
// "Reload" restarts the whole interface. Text fields keep it: Copy, Paste,
// and the spelling suggestions live there.

/** The duck-typed part of an event target this module reads. */
type Cible = {
  closest?: (selecteur: string) => unknown;
  isContentEditable?: boolean;
} | null;

const CHAMPS =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable]:not([contenteditable="false"])';

/** True when a right click there should keep the system's edit menu. */
export const garderMenuNatif = (cible: unknown): boolean => {
  const c = cible as Cible;
  if (!c || typeof c.closest !== "function") return false;
  return c.isContentEditable === true || c.closest(CHAMPS) != null;
};

/**
 * Blocks the webview's menu on `cible`, outside text fields. Returns the
 * function that removes the listener.
 */
export const bloquerMenuContextuel = (cible: {
  addEventListener: (type: "contextmenu", f: (e: Event) => void) => void;
  removeEventListener: (type: "contextmenu", f: (e: Event) => void) => void;
}): (() => void) => {
  const ecouteur = (e: Event) => {
    if (!garderMenuNatif(e.target)) e.preventDefault();
  };
  cible.addEventListener("contextmenu", ecouteur);
  return () => cible.removeEventListener("contextmenu", ecouteur);
};
