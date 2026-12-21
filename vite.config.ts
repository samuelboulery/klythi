import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

const host = process.env.TAURI_DEV_HOST;

const simule = (mode: string) =>
  process.env.VITE_MOCK === "1" || mode === "mock";

// https://vitejs.dev/config/
export default defineConfig(async ({ mode }) => ({
  plugins: [react(), tailwindcss()],

  // `VITE_MOCK=1` (or `--mode mock`, which works in every shell) swaps the
  // Rust backend for src/dev/mock.ts: tests, gallery. A constant, not an env
  // read: a production build drops the mock entirely.
  define: {
    __MOCK__: JSON.stringify(simule(mode)),
  },

  // Path aliases. With the mock, the release notes are fixed ones
  // (src/dev/fixtures/nouveautes.ts): a new note in notes-version/ does not
  // change what the tests see.
  resolve: {
    alias: [
      ...(simule(mode)
        ? [
            {
              find: /^\.\/notesVersion\.gen$/,
              replacement: resolve(
                __dirname,
                "./src/dev/fixtures/nouveautes.ts",
              ),
            },
          ]
        : []),
      { find: "@", replacement: resolve(__dirname, "./src") },
      {
        find: "@/bindings",
        replacement: resolve(__dirname, "./src/bindings.ts"),
      },
    ],
  },

  // Multiple entry points: the main app and the overlay
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        overlay: resolve(__dirname, "src/overlay/index.html"),
      },
    },
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
