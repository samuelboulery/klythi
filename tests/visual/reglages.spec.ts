import { expect, test } from "@playwright/test";
import { verifierDA, DOSSIER } from "./da-f4";
import {
  allerA,
  attendreStable,
  commandesSansFixture,
  ouvrirCoquille,
} from "./outils";

// Settings screen (Mac: VueReglages.swift). Captures at 1040 by 700.

const SECTIONS = [
  "Dictée",
  "Raccourcis",
  "Texte",
  "Fichiers",
  "Réunions",
  "Historique",
  "Langue et apparence",
  "Avancé",
  "À propos",
] as const;

test("réglages : état initial et règles de la DA", async ({ page }) => {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await page.screenshot({ path: `${DOSSIER}/reglages.png` });
  await verifierDA(page, "main");
  expect(erreurs).toEqual([]);
});

test("réglages : le sommaire mène à chaque section", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  const sommaire = page.getByRole("navigation", {
    name: "Sections des réglages",
  });
  for (const nom of SECTIONS) {
    await sommaire.getByRole("button", { name: new RegExp(`^${nom}`) }).click();
    await expect(
      sommaire.getByRole("button", { name: new RegExp(`^${nom}`) }),
    ).toHaveAttribute("aria-current", "true");
    // The section name is also announced when the first visible heading
    // names its group (e.g. Dictée → Voix et langue).
    const section = page
      .getByRole("region", { name: nom, exact: true })
      .filter({
        has: page.getByRole("heading", { level: 2, name: nom, exact: true }),
      });
    await expect(
      section.locator("h2:not(.sr-only), h3").first(),
    ).toBeInViewport();
    const fichier = nom
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/\s+/g, "-");
    await page.screenshot({ path: `${DOSSIER}/reglages-${fichier}.png` });
    await verifierDA(page, "main");
  }
});

test("réglages : la recherche filtre et mène à la section", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await page
    .getByRole("searchbox")
    .or(page.getByRole("textbox", { name: /Chercher/ }))
    .first()
    .fill("corbeille");
  const sommaire = page.getByRole("navigation", {
    name: "Sections des réglages",
  });
  await expect(sommaire.getByRole("button", { name: /^Dictée/ })).toHaveCount(
    0,
  );
  await expect(
    sommaire.getByRole("button", { name: /Historique/ }),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/reglages-recherche.png` });
  await page
    .getByRole("searchbox")
    .or(page.getByRole("textbox", { name: /Chercher/ }))
    .first()
    .fill("zzzz");
  await expect(page.getByText("Aucun résultat.")).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/reglages-recherche-vide.png` });
});

test("réglages : un nombre hors bornes est refusé, l'ancienne valeur reste", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await page
    .getByRole("navigation", { name: "Sections des réglages" })
    .getByRole("button", { name: /^Historique/ })
    .click();
  const champ = page.getByRole("textbox", { name: "Corbeille vidée après" });
  await champ.fill("9999");
  await champ.press("Enter");
  await expect(
    page.getByRole("alert").filter({ hasText: "De 1 à 365" }),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/reglages-nombre-refuse.png` });
  await champ.fill("45");
  await champ.press("Enter");
  await expect(
    page.getByRole("alert").filter({ hasText: "De 1 à 365" }),
  ).toHaveCount(0);
});

test("réglages sur le Mac simulé : même écran", async ({ page }) => {
  await ouvrirCoquille(page, "macos");
  await allerA(page, "Réglages");
  await page.screenshot({ path: `${DOSSIER}/reglages-macos.png` });
  await verifierDA(page, "main");
});

test("réglages : un thème choisi s'applique à la fenêtre", async ({ page }) => {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await page
    .getByRole("navigation", { name: "Sections des réglages" })
    .getByRole("button", { name: /^Langue et apparence/ })
    .click();
  await attendreStable(page);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "obsidienne");
  await expect(page.getByRole("radio", { name: "Trame Nuit" })).toBeChecked();
  for (const [nom, theme] of [
    ["Indigo", "nuit"],
    ["Trame Jour", "porcelaine"],
  ] as const) {
    await page.getByRole("radio", { name: nom }).click();
    await expect(html).toHaveAttribute("data-theme", theme);
    await expect(page.getByRole("radio", { name: nom })).toBeChecked();
    await attendreStable(page);
    await page.screenshot({
      path: `${DOSSIER}/reglages-apparence-${theme}.png`,
    });
    await verifierDA(page, "main");
  }
  expect(erreurs).toEqual([]);
});

test("réglages : la langue de l'interface change tout de suite", async ({
  page,
}) => {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await page
    .getByRole("navigation", { name: "Sections des réglages" })
    .getByRole("button", { name: /^Langue et apparence/ })
    .click();
  await attendreStable(page);
  const langue = page.getByRole("combobox", {
    name: "Langue de l’interface",
  });
  await expect(langue).toHaveValue("fr");
  await page.screenshot({ path: `${DOSSIER}/reglages-langue.png` });
  await verifierDA(page, "main");

  await langue.selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const english = page.getByRole("combobox", { name: "Interface language" });
  await expect(english).toHaveValue("en");
  await expect(
    page
      .getByRole("navigation", { name: "Settings sections" })
      .getByRole("button", { name: /^Language and appearance/ }),
  ).toBeVisible();

  await english.selectOption("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  expect(erreurs).toEqual([]);
});

test("réglages : chaque interrupteur s'écrit et revient, sans commande manquante", async ({
  page,
}) => {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  const sommaire = page.getByRole("navigation", {
    name: "Sections des réglages",
  });
  for (const nom of SECTIONS) {
    await sommaire.getByRole("button", { name: new RegExp(`^${nom}`) }).click();
    await attendreStable(page);
  }
  const interrupteurs = page.locator("main").getByRole("switch");
  const total = await interrupteurs.count();
  expect(total).toBeGreaterThan(5);
  for (let i = 0; i < total; i++) {
    const inter = interrupteurs.nth(i);
    if (!(await inter.isEnabled())) continue;
    const avant = await inter.getAttribute("aria-checked");
    await inter.click();
    await expect(inter).not.toHaveAttribute("aria-checked", avant ?? "");
    await inter.click();
    await expect(inter).toHaveAttribute("aria-checked", avant ?? "");
  }
  expect(await commandesSansFixture(page)).toEqual([]);
  expect(erreurs).toEqual([]);
});
