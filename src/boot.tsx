import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

// Platform and color theme on <html> before the first render
// (src/lib/demarrage.ts), as in the gallery.
import { preparerDocument } from "./lib/demarrage";
preparerDocument();

// Initialize i18n
import "./i18n";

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
