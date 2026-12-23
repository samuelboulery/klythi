import { expect, test, type Page } from "@playwright/test";
import { verifierDA, DOSSIER } from "./da-f4";
import { allerA, commandesSansFixture, ouvrirCoquille } from "./outils";

// Vocabulary screen: terms, trial, replacements. Fixtures in
// src/dev/fixtures/vocabulaire.ts (`?vocabulaire=vide|whisper|hors-ligne`).

const wordPositions = (page: Page) =>
  page.locator("main [data-word]").evaluateAll((buttons) =>
    buttons.map((button) => {
      const { x, y, width, height } = button.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );

const expectCompactGrid = async (page: Page) => {
  const rows = page.locator("main [data-word]");
  await expect(rows.locator("svg")).toHaveCount(0);
  await expect(rows.first()).toHaveCSS("height", "60px");
  const [first, second, third] = await wordPositions(page);
  expect(second.y).toBe(first.y);
  expect(second.x).toBeGreaterThan(first.x + first.width);
  expect(third.x).toBe(first.x);
  expect(third.y).toBeGreaterThanOrEqual(first.y + first.height);
};

test("vocabulaire : la grille suit la largeur et l’ordre du clavier", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  const rows = page.locator("main [data-word]");
  await rows.first().focus();
  await page.keyboard.press("Tab");
  await expect(rows.nth(1)).toBeFocused();
  await page.setViewportSize({ width: 820, height: 700 });
  const [first, second] = await wordPositions(page);
  expect(second.x).toBe(first.x);
  expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("textbox", { name: "Orthographe exacte" }),
  ).toHaveValue("RGAA");
});

test("vocabulaire : liste, moteur et essai", async ({ page }) => {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await expect(
    page.getByText(/Correction juste après la dictée/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Modifier RGAA" }),
  ).toBeVisible();
  const rows = page.locator("main [data-search-result]");
  await expect(rows).toHaveCount(6);
  await expectCompactGrid(page);
  await page.screenshot({ path: `${DOSSIER}/vocabulaire.png` });
  await verifierDA(page, "main");
  const trial = page.getByRole("button", { name: /Essayer une phrase/ });
  await trial.click();
  const sheet = page.getByRole("dialog", { name: "Essayer une phrase" });
  await expect(sheet.getByText(/3 termes corrigés/)).toBeVisible();
  await expect(
    sheet.getByRole("textbox", { name: "Texte entendu" }),
  ).toBeFocused();
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-essai.png` });
  await sheet.getByRole("textbox", { name: "Texte entendu" }).fill("clitie");
  await expect(sheet.getByText(/1 terme corrigé.*Klythi/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(trial).toBeFocused();
  expect(await commandesSansFixture(page)).toEqual([]);
  expect(erreurs).toEqual([]);
});

test("vocabulaire : ajouter, modifier, retirer un terme", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("button", { name: "Ajouter un terme" }).click();
  await page.getByRole("textbox", { name: "Orthographe exacte" }).fill("Figma");
  await page
    .getByRole("textbox", { name: "Prononciation (facultative)" })
    .fill("figue ma, fig ma");
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-ajout.png` });
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Modifier Figma" }),
  ).toBeVisible();
  await expect(page.getByRole("tab", { name: "Termes · 7" })).toBeVisible();

  // A duplicate is refused in the form, nothing is saved.
  await page.getByRole("button", { name: "Ajouter un terme" }).click();
  await page
    .getByRole("textbox", { name: "Orthographe exacte" })
    .fill("lefevre");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("lefevre est déjà dans la liste.")).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).click();

  await page.getByRole("button", { name: "Modifier Figma" }).click();
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-fiche.png` });
  await page.getByRole("button", { name: "Retirer", exact: true }).click();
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
  await expect(page.getByText(/Pendant et après l’écoute/)).toBeVisible();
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
  const rules = page.locator("main [data-search-result]");
  await expect(rules).toHaveCount(16);
  await expectCompactGrid(page);
  await expect(rules.nth(15)).toHaveAccessibleName(/fermez la parenthèse/);
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-remplacements.png` });
  await page.getByRole("button", { name: "Importer JSON / CSV" }).click();
  await expect(
    page
      .locator("[data-notices]")
      .getByText(/règles? ajoutées?\. Ignorées\s: \d+/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Exporter" }).click();
  await expect(page.getByText(/règles exportées\./)).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("vocabulaire : les longues règles restent lisibles sur une ou deux colonnes", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: /^Remplacements/ }).click();
  await page.getByRole("button", { name: "Ponctuation dictée" }).click();
  const rules = page.locator("main [data-word]");
  await expect(rules).toHaveCount(16);
  await rules.first().click();
  const replacement = "expression".repeat(12);
  await page
    .getByRole("textbox", { name: "Texte à insérer" })
    .fill(replacement);
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  const first = rules.first();
  await expect(first).toContainText(replacement);
  for (const width of [1079, 820]) {
    await page.setViewportSize({ width, height: 700 });
    const [a, b] = await wordPositions(page);
    expect(a.height).toBeGreaterThan(60);
    expect(await first.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    if (width === 1079) expect(b.y).toBe(a.y);
    else {
      expect(b.x).toBe(a.x);
      expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
    }
  }
  await page.getByRole("searchbox").fill("nouveau paragraphe");
  await expect(rules).toHaveCount(1);
  await page.setViewportSize({ width: 1079, height: 854 });
  expect(
    await first.evaluate(
      (el) => el.clientWidth === el.closest("ul")?.clientWidth,
    ),
  ).toBe(true);
});

test("vocabulaire : packs, activer, importer, retirer, partager", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: "Packs · 1" }).click();
  const dev = page.getByRole("switch", {
    name: "Activer le pack Développement logiciel",
  });
  await expect(dev).toHaveAttribute("aria-checked", "false");
  await dev.click();
  await expect(dev).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("tab", { name: "Packs · 2" })).toBeVisible();
  await page.getByRole("button", { name: "Importer un pack" }).click();
  await expect(
    page.getByText("Atelier bois importé et activé : 24 termes."),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-packs.png` });
  await verifierDA(page, "main");
  await page.getByRole("button", { name: "Retirer" }).click();
  await expect(page.getByText("Atelier bois", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Partager mes termes" }).click();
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
  await page.getByRole("tab", { name: "Packs · 1" }).click();
  await expect(page.getByText("Sur klythi.app")).toBeVisible();
  // Design et UX is already here: only the new pack and the update show.
  const immo = page.getByRole("button", {
    name: "Télécharger le pack Immobilier",
  });
  await expect(immo).toBeVisible();
  const packs = page.locator("main [role=tabpanel] li");
  await expect(packs).toHaveCount(4);
  for (const pack of await packs.all()) {
    const tile = pack.locator('span[aria-hidden="true"]').first();
    const title = pack.locator(".text-nom");
    await expect(tile).toBeVisible();
    await expect(title).toBeVisible();
    expect((await tile.boundingBox())?.y).toBe((await title.boundingBox())?.y);
  }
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
    name: "Transférer",
  });
  await menu.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Exporter le vocabulaire" })
    .click();
  await expect(
    page.getByText(/Vocabulaire exporté\s:\s6 termes/),
  ).toBeVisible();
  await menu.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Importer", exact: true })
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
  await expect(page.getByRole("tab", { name: "Packs · 2" })).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/vocabulaire-fichier.png` });
  await verifierDA(page, "main");
  expect(await commandesSansFixture(page)).toEqual([]);
  expect(erreurs).toEqual([]);
});

test("vocabulaire : accès direct aux fichiers, recherche dans chaque onglet", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  const exportTerms = page.getByRole("button", {
    name: "Exporter",
    exact: true,
  });
  await expect(exportTerms).toHaveAttribute("title", /\.klythipack/);
  await exportTerms.click();
  await expect(
    page.getByText("6 termes partagés dans le fichier."),
  ).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "termes.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nouveau terme\nKlythi"),
  });
  await expect(page.getByRole("tab", { name: "Termes · 7" })).toBeVisible();
  const search = page.getByRole("searchbox");
  const rows = page.locator("main [data-search-result]");
  await page.keyboard.press("Control+f");
  await expect(search).toBeFocused();
  await search.fill("sigle");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("RGAA");
  await page.getByRole("tab", { name: /^Remplacements/ }).click();
  await page.getByRole("button", { name: "Ponctuation dictée" }).click();
  await expect(rows).toHaveCount(16);
  await search.fill("nouveau paragraphe");
  await expect(rows).toHaveCount(1);
  await search.press("Enter");
  await expect(rows.first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("textbox", { name: "Texte à insérer" }),
  ).toHaveValue("↵↵");
  await page
    .getByRole("button", { name: "Annuler", exact: true })
    .and(page.locator("main button"))
    .click();
  await expect(rows.first()).toBeFocused();
  await page.getByRole("tab", { name: /^Packs/ }).click();
  await search.fill("Immobilier");
  await expect(
    page.getByRole("button", { name: "Télécharger le pack Immobilier" }),
  ).toBeVisible();
  await expect(
    page.getByRole("switch", { name: /Développement logiciel/ }),
  ).toHaveCount(0);
  await search.fill("Rien à voir");
  await expect(page.getByText(/Aucun résultat/)).toBeVisible();
  await page.getByRole("tab", { name: /^Termes/ }).click();
  await expect(search).toHaveValue("sigle");
  await allerA(page, "Dictées");
  await allerA(page, "Vocabulaire");
  await expect(search).toHaveValue("sigle");
  await page.getByRole("tab", { name: /^Packs/ }).click();
  await expect(search).toHaveValue("Rien à voir");
  await page.getByRole("tab", { name: /^Remplacements/ }).click();
  await expect(search).toHaveValue("nouveau paragraphe");
  expect(await commandesSansFixture(page)).toEqual([]);
});
