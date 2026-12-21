import React from "react";
import ReactDOM from "react-dom/client";
import { platform } from "@tauri-apps/plugin-os";
import App from "./App";

// Set platform before render so CSS can scope per-platform (e.g. scrollbar styles)
document.documentElement.dataset.platform = platform();

// Draw in the chosen color theme and follow it (src/lib/theme.ts).
import { suivreTheme } from "./lib/theme";
suivreTheme();

// No webview menu ("Reload", "Print"…) on a right click, except in text
// fields, which keep Copy and Paste (audit MW-08). The simulator keeps it,
// for the developer tools.
import { bloquerMenuContextuel } from "./lib/menuContextuel";
if (import.meta.env.PROD) bloquerMenuContextuel(window);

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
