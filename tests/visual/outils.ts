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

// Trame ships the same three web fonts on all systems. Keep them in
// the screenshots so a missing font or incorrect role breaks the check.
export const figerRendu = figerHorloge;

/** Only Trame’s error ink is allowed in a labelled alert, invalid field
 * or destructive action. Check computed values, including SVGs and borders. */
export const rougesHorsContexte = (page: Page, racine = "html") =>
  page.evaluate((root) => {
    const probe = document.createElement("i");
    probe.style.color = "var(--color-erreur)";
    document.body.append(probe);
    const errorInk = getComputedStyle(probe).color;
    probe.remove();
    const violations = new Set<string>();
    for (const base of document.querySelectorAll(root)) {
      for (const el of [base, ...base.querySelectorAll("*")]) {
        const styles = getComputedStyle(el);
        for (const p of [
          "color",
          "background-color",
          "outline-color",
          "fill",
          "stroke",
          "border-top-color",
          "border-bottom-color",
          "border-left-color",
          "border-right-color",
        ]) {
          const value = styles.getPropertyValue(p);
          const m = value.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/);
          if (!m || m[4] === "0") continue;
          if (
            value === errorInk &&
            el.closest(
              '[role="alert"], [aria-invalid="true"], [data-destructive]',
            )
          )
            continue;
          if (
            value === errorInk ||
            (+m[1] > 150 && +m[1] - Math.max(+m[2], +m[3]) > 80)
          )
            violations.add(el.tagName + " " + p + ": " + value);
        }
      }
    }
    return [...violations];
  }, racine);
