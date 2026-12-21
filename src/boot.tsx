import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

// Platform and color theme on <html> before the first render
// (src/lib/demarrage.ts), as in the gallery.
import { preparerDocument } from "./lib/demarrage";
preparerDocument();

// The chosen zoom, and Cmd+ / Cmd− / Cmd0 (Ctrl on Windows) to change it.
import { suivreZoom } from "./lib/zoom";
suivreZoom();

// No webview menu ("Reload", "Print"…) on a right click, except in text
// fields, which keep Copy and Paste (audit MW-08). The simulator keeps it,
// for the developer tools.
import { bloquerMenuContextuel } from "./lib/menuContextuel";
if (import.meta.env.PROD) bloquerMenuContextuel(window);

// Initialize i18n
import "./i18n";
import "./i18n/tout";

// Initialize model store (loads models and sets up event listeners)
import { useModelStore } from "./stores/modelStore";
import { useNoticeStore } from "./stores/noticeStore";
void useModelStore.getState().initialize();
void useNoticeStore.getState().initialize();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
