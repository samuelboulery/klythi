import { defineConfig, devices } from "@playwright/test";

// The UI is checked in a headless browser against the simulated backend
// (VITE_MOCK=1, src/dev/mock.ts): the Tauri app itself is never launched.
// Off 1420, which `tauri dev` holds, and off 1477, which `pnpm dev:mock`
// holds: a server left open there would be reused and run other code.
const port = Number(process.env.KLYTHI_PORT ?? 1478);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  // Reference images, one per screen (tests/visual/references.spec.ts). The
  // small tolerance absorbs what a rendering may vary in, not a moved
  // element.
  snapshotPathTemplate: "{testDir}/references/{arg}{ext}",
  // Outside the pinned container their pixels move: they run only there
  // (scripts/references.sh, KLYTHI_REFERENCES=1).
  testIgnore: process.env.KLYTHI_REFERENCES ? [] : ["**/references.spec.ts"],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002 } },
  use: {
    // Animations end at once: captures do not catch a screen mid-fade.
    reducedMotion: "reduce",
    baseURL,
    headless: true,
    viewport: { width: 1040, height: 700 },
    colorScheme: "dark",
    locale: "fr-FR",
    // Days and hours shown depend on the zone: the same here, in the CI and
    // in the references' container (outils.ts freezes the clock).
    timezoneId: "Europe/Paris",
    trace: "off",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1040, height: 700 },
      },
    },
  ],
  webServer: {
    // --bypass-lock: Vite 8 refuses a second server in the same folder, and
    // `tauri dev` may be running there.
    command: `pnpm exec vite --port ${port} --strictPort --bypass-lock`,
    env: { VITE_MOCK: "1" },
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
