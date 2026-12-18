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

/** Opens the main window on the simulated backend and waits for the shell. */
export const ouvrirCoquille = async (
  page: Page,
  plateforme: "windows" | "macos" = "windows",
) => {
  await page.goto(plateforme === "macos" ? "/?plateforme=macos" : "/");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
};

export const allerA = async (page: Page, nom: string) => {
  await page.getByRole("button", { name: nom, exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: nom }),
  ).toBeVisible();
  // Let fetched data land and the screen settle.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
};

export const ouvrirGalerie = async (page: Page) => {
  await page.goto("/?galerie");
  await expect(
    page.getByRole("heading", { level: 1, name: "Galerie" }),
  ).toBeVisible();
};

/** Commands the screens called without a fixture (src/dev/fixtures). */
export const commandesSansFixture = (page: Page) =>
  page.evaluate(() => window.klythiMock?.missing() ?? ["mock absent"]);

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
  await page.clock.setFixedTime(new Date("2026-12-18T10:00:00+01:00"));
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
