import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";

/** The sections, by their French sidebar label, with a file-safe id. */
export const RUBRIQUES = [
  { id: "dictees", nom: "Dictées" },
  { id: "modes", nom: "Modes" },
  { id: "transcriptions", nom: "Transcriptions" },
  { id: "reunions", nom: "Réunions" },
  { id: "vocabulaire", nom: "Vocabulaire" },
  { id: "reglages", nom: "Réglages" },
  { id: "modeles", nom: "Modèles" },
] as const;

/** The twelve color themes of tokens.css, the first one the default. */
export const THEMES = [
  "obsidienne",
  "nuit",
  "ardoise",
  "aubergine",
  "lagune",
  "porcelaine",
  "sauge",
  "glycine",
  "lin",
  "brume",
  "contraste-sombre",
  "contraste-clair",
] as const;
export type Theme = (typeof THEMES)[number];

/** `?plateforme=` and `?theme=` of the simulator, only those set. */
const recherche = (plateforme: "windows" | "macos", theme?: Theme) => {
  const p = new URLSearchParams();
  if (plateforme === "macos") p.set("plateforme", "macos");
  if (theme) p.set("theme", theme);
  const s = p.toString();
  return s ? `?${s}` : "";
};

/**
 * Opens the main window on the simulated backend and waits for the shell,
 * drawn in `theme` when given.
 */
export const ouvrirCoquille = async (
  page: Page,
  plateforme: "windows" | "macos" = "windows",
  theme?: Theme,
) => {
  await page.goto(`/${recherche(plateforme, theme)}`);
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  if (theme)
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
};

export const allerA = async (page: Page, nom: string) => {
  await page.getByRole("button", { name: nom, exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: nom }),
  ).toBeVisible();
  // Let fetched data land and the screen settle.
  await page.waitForLoadState("networkidle");
  await attendreStable(page);
};

/**
 * Waits for the screen to settle instead of for a set time: the mock's
 * answers rendered (no DOM change over a few frames) and every transition or
 * finite animation ended. Endless ones (a spinner, a pulse) are not waited
 * for.
 */
export const attendreStable = (page: Page) =>
  page.evaluate(async () => {
    let change = false;
    const observateur = new MutationObserver(() => {
      change = true;
    });
    observateur.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    const image = () =>
      new Promise<void>((fin) => requestAnimationFrame(() => fin()));
    const limite = performance.now() + 5_000;
    for (let calmes = 0; calmes < 3 && performance.now() < limite;) {
      change = false;
      await image();
      calmes = change ? 0 : calmes + 1;
    }
    observateur.disconnect();
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    );
  });

export const ouvrirGalerie = async (
  page: Page,
  plateforme: "windows" | "macos" = "windows",
  theme?: Theme,
) => {
  const suite = recherche(plateforme, theme);
  await page.goto(suite ? `/${suite}&galerie` : "/?galerie");
  await expect(
    page.getByRole("heading", { level: 1, name: "Galerie" }),
  ).toBeVisible();
  if (theme)
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
};

/** Commands the screens called without a fixture (src/dev/fixtures). */
export const commandesSansFixture = (page: Page) =>
  page.evaluate(() => window.klythiMock?.missing() ?? ["mock absent"]);

/**
 * The fixtures date dictations and meetings from now: frozen at mid-morning,
 * Paris time (playwright.config.ts), "Today" and "Yesterday" hold whatever
 * the hour of the run. Timers keep running. Call it before `page.goto`.
 */
export const figerHorloge = (page: Page) =>
  page.clock.setFixedTime(new Date("2026-12-18T10:00:00+01:00"));

const POLICE = (poids: number) =>
  readFileSync(
    fileURLToPath(
      import.meta.resolve(
        `@fontsource/inter/files/inter-latin-${poids}-normal.woff2`,
      ),
    ),
  ).toString("base64");

/**
 * Freezes what differs from one machine to the next before an image is
 * compared: the system font (Inter shipped with the tests instead) and the
 * date the fixtures count from. Call it before `ouvrirCoquille`.
 */
export const figerRendu = async (page: Page) => {
  await figerHorloge(page);
  await page.addInitScript(
    (polices: [number, string][]) => {
      const style = document.createElement("style");
      style.textContent =
        polices
          .map(
            ([poids, donnees]) =>
              `@font-face{font-family:"Klythi Test";font-weight:${poids};src:url(data:font/woff2;base64,${donnees}) format("woff2");}`,
          )
          .join("") +
        '*,*::before,*::after{font-family:"Klythi Test" !important;}';
      document.addEventListener("DOMContentLoaded", () =>
        document.head.append(style),
      );
    },
    [400, 500, 600, 700].map((p) => [p, POLICE(p)] as [number, string]),
  );
};
