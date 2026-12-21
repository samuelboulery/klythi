import { ANGLAIS } from "../langue.js";
// Only trusted constants are used in srcdoc. These examples are part of the
// current page, not additional navigations or page views on klythi.app.
export function mountDemos() {
  for (const demo of ["app", "reunion"]) {
    const frame = document.querySelector('iframe[data-demo="' + demo + '"]');
    function syncTheme() {
      const root = frame.contentDocument?.documentElement;
      if (!root) return;
      root.classList.toggle("dark", document.documentElement.classList.contains("dark"));
      frame.contentDocument.dispatchEvent(new CustomEvent("trame"));
    }
    frame.addEventListener("load", syncTheme);
    document.addEventListener("trame", syncTheme);
    frame.srcdoc = `<!doctype html><html class="embed ${document.documentElement.classList.contains("dark") ? "dark" : ""}" lang="${ANGLAIS ? "en" : "fr"}">
    <meta charset="utf-8"><title>${frame.title}</title>
    <link rel="stylesheet" href="/css/tokens.css">
    <link rel="stylesheet" href="/css/demos/${demo}.css">
    <body class="embedded"><script type="module" src="/js/demos/${demo}.js"></script></body></html>`;
  }
}
