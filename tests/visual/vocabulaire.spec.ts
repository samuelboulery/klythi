import { expect, test } from "@playwright/test";
import { verifierDA, DOSSIER } from "./da-f4";
import { allerA, commandesSansFixture, ouvrirCoquille } from "./outils";

// Vocabulary screen: terms, trial, replacements. Fixtures in
// src/dev/fixtures/vocabulaire.ts (`?vocabulaire=vide|whisper|hors-ligne`).

test("vocabulaire : liste, moteur et essai", async ({ page }) => {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await expect(
    page.getByText(/correction juste après la dictée/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Modifier RGAA" }),
  ).toBeVisible();
  // The trial marks what the list corrected in the example sentence.
  await expect(page.getByText(/3 termes corrigés/)).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/vocabulaire.png` });
  await verifierDA(page, "main");
  expect(await commandesSansFixture(page)).toEqual([]);
  expect(erreurs).toEqual([]);
});

test("vocabulaire : ajouter, modifier, retirer un terme", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("button", { name: "Ajouter un terme" }).click();
  await page.getByRole("textbox", { name: "S’écrit" }).fill("Figma");
  await page
    .getByRole("textbox", { name: "Se dit aussi (facultatif)" })
    .fill("figue ma, fig ma");
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-ajout.png` });
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Modifier Figma" }),
  ).toBeVisible();
  await expect(page.getByRole("tab", { name: "Termes · 7" })).toBeVisible();

  // A duplicate is refused in the form, nothing is saved.
  await page.getByRole("button", { name: "Ajouter un terme" }).click();
  await page.getByRole("textbox", { name: "S’écrit" }).fill("lefevre");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByText("lefevre est déjà dans la liste.")).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).click();

  await page.getByRole("button", { name: "Modifier Figma" }).click();
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-fiche.png` });
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Modifier Figma" }),
  ).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Termes · 6" })).toBeVisible();

  await page.getByRole("searchbox").fill("ville");
  await expect(page.getByRole("button", { name: /^Modifier/ })).toHaveCount(1);
});

test("vocabulaire : vide, et un modèle qui entend la liste", async ({
  page,
}) => {
  await page.goto("/?vocabulaire=vide");
  await allerA(page, "Vocabulaire");
  await expect(
    page.getByRole("heading", { name: "Aucun terme" }),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-vide.png` });
  await page.goto("/?vocabulaire=whisper");
  await allerA(page, "Vocabulaire");
  await expect(
    page.getByText(/entend vos termes pendant l’écoute/),
  ).toBeVisible();
});

test("vocabulaire : remplacements, ponctuation, import et export", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: /^Remplacements/ }).click();
  await page.getByRole("button", { name: "Ponctuation dictée" }).click();
  await expect(
    page.locator("[data-notices]").getByText(/règles ajoutées/),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Mot dicté, règle 16" }),
  ).toHaveValue(/.+/);
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-remplacements.png` });
  await page.getByRole("button", { name: "Importer…" }).click();
  await expect(
    page
      .locator("[data-notices]")
      .getByText(/règles? ajoutées?\. Ignorées\s: \d+/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Exporter…" }).click();
  await expect(page.getByText(/règles exportées\./)).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("vocabulaire : packs, activer, importer, retirer, partager", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: "Packs · 1 actif" }).click();
  const dev = page.getByRole("switch", {
    name: "Activer le pack Développement logiciel",
  });
  await expect(dev).toHaveAttribute("aria-checked", "false");
  await dev.click();
  await expect(dev).toHaveAttribute("aria-checked", "true");
  await expect(
    page.getByRole("tab", { name: "Packs · 2 actifs" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Importer un pack…" }).click();
  await expect(
    page.getByText("Atelier bois importé et activé : 24 termes."),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-packs.png` });
  await verifierDA(page, "main");
  await page.getByRole("button", { name: "Retirer" }).click();
  await expect(page.getByText("Atelier bois", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Partager mes termes…" }).click();
  await expect(
    page.getByText("6 termes partagés dans le fichier."),
  ).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("vocabulaire : packs de klythi.app, télécharger et mettre à jour", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: "Packs · 1 actif" }).click();
  await expect(page.getByText("Sur klythi.app")).toBeVisible();
  // Design et UX is already here: only the new pack and the update show.
  const immo = page.getByRole("button", {
    name: "Télécharger le pack Immobilier",
  });
  await expect(immo).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Télécharger le pack Design/ }),
  ).toHaveCount(0);
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-packs-en-ligne.png` });
  await verifierDA(page, "main");
  await immo.click();
  await expect(
    page.getByText("Immobilier téléchargé et activé : 22 termes."),
  ).toBeVisible();
  await expect(
    page.getByRole("switch", { name: "Activer le pack Immobilier" }),
  ).toHaveAttribute("aria-checked", "true");
  await page
    .getByRole("button", {
      name: "Mettre à jour le pack Développement logiciel",
    })
    .click();
  await expect(
    page.getByText(
      "Développement logiciel passe en version 1.1.0 : 52 termes.",
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Tous les packs proposés sont déjà là, à jour."),
  ).toBeVisible();
  // An update keeps the pack off, as it was.
  await expect(
    page.getByRole("switch", {
      name: "Activer le pack Développement logiciel",
    }),
  ).toHaveAttribute("aria-checked", "false");
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("vocabulaire : klythi.app ne répond pas", async ({ page }) => {
  await page.goto("/?vocabulaire=hors-ligne");
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: /^Packs/ }).click();
  await expect(page.getByText(/klythi.app ne répond pas/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
});

test("vocabulaire : exporter et importer tout le vocabulaire", async ({
  page,
}) => {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  const menu = page.getByRole("button", {
    name: "Exporter ou importer le vocabulaire",
  });
  await menu.click();
  await page
    .getByRole("menuitem", { name: "Exporter tout le vocabulaire…" })
    .click();
  await expect(
    page.getByText(/Vocabulaire exporté\s:\s6 termes/),
  ).toBeVisible();
  await menu.click();
  await page
    .getByRole("menuitem", { name: "Importer un vocabulaire…" })
    .click();
  await expect(
    page.getByText(
      /Import terminé\. En plus\s:\s2 termes et 1 pack\. 1 élément déjà là ou plus ancien est laissé de côté\./,
    ),
  ).toBeVisible();
  // The new terms and the imported pack show without leaving the page.
  await expect(
    page.getByRole("button", { name: "Modifier Croix-Rousse" }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Packs · 2 actifs" }),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-fichier.png` });
  await verifierDA(page, "main");
  expect(await commandesSansFixture(page)).toEqual([]);
  expect(erreurs).toEqual([]);
});
