import { expect, test, type Page } from "@playwright/test";
import { allerA, commandesSansFixture, figerHorloge } from "./outils";

// Audit UX/UI, low points of Dictations, Transcriptions, Meetings and the
// small windows.

const LONG =
  "Point de coordination trimestriel sur le calendrier des ateliers, les salles à réserver, le budget des déplacements et la communication aux équipes";

const ouvrirEditeur = async (page: Page, mac = false) => {
  await page.goto(mac ? "/?plateforme=macos" : "/");
  await allerA(page, "Transcriptions");
  await page
    .getByRole("button", { name: /Entretien de saison/ })
    .first()
    .click();
  await expect(champ(page, 1)).toBeVisible();
};
const champ = (page: Page, rang: number) =>
  page.getByRole("textbox", { name: `Segment ${rang}`, exact: true });
const annuler = (page: Page) =>
  page.getByRole("button", { name: "Annuler la modification" });
const retablir = (page: Page) =>
  page.getByRole("button", { name: "Rétablir la modification" });

test("A11Y-13 : les boutons d'une dictée disent laquelle", async ({ page }) => {
  await figerHorloge(page);
  await page.goto("/");
  await allerA(page, "Dictées");
  const copier = page.getByRole("button", {
    name: /^Copier la dictée de \d\d:\d\d$/,
  });
  expect(await copier.count()).toBeGreaterThan(3);
  await expect(
    page.getByRole("button", {
      name: /^Mettre à la corbeille la dictée de \d\d:\d\d$/,
    }),
  ).toHaveCount(await copier.count());
  await expect(
    page.getByRole("button", { name: "Copier", exact: true }),
  ).toHaveCount(0);
});

test("HV-16, PE22 : la feuille d'une dictée, sans trou ni impasse", async ({
  page,
}) => {
  await figerHorloge(page);
  await page.goto("/");
  await allerA(page, "Dictées");
  await page
    .getByRole("button", { name: /Réserver la salle/ })
    .first()
    .click();
  const feuille = page.getByRole("dialog");
  const texte = await feuille
    .getByText("Réserver la salle", { exact: false })
    .first()
    .boundingBox();
  expect(texte!.height).toBeLessThan(60);
  await feuille.getByRole("button", { name: "Retraiter avec…" }).click();
  await page.getByRole("menuitem", { name: "Courriel" }).click();
  await expect(feuille.getByRole("alert")).toContainText(
    "Aucun modèle de texte",
  );
  await page.screenshot({
    path: "test-results/captures/dictees-retraiter-sans-modele.png",
  });
  await feuille.getByRole("button", { name: "Ouvrir Modèles" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Modèles" }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Texte et IA", selected: true }),
  ).toBeVisible();
});

test("HV-12 : le tri finit la barre de filtres, au bord de la liste", async ({
  page,
}) => {
  await page.goto("/");
  await allerA(page, "Transcriptions");
  const recherche = (await page.getByRole("searchbox").boundingBox())!;
  const tri = (await page
    .getByRole("combobox", { name: "Trier par" })
    .boundingBox())!;
  const liste = (await page
    .getByRole("button", { name: /Entretien de saison/ })
    .first()
    .boundingBox())!;
  const filtre = (await page
    .getByRole("group", { name: "Affichage de la liste" })
    .first()
    .boundingBox())!;
  expect(recherche.y + recherche.height).toBeLessThan(filtre.y);
  expect(
    Math.abs(tri.y + tri.height / 2 - filtre.y - filtre.height / 2),
  ).toBeLessThan(4);
  expect(filtre.x).toBeCloseTo(liste.x, 0);
  expect(recherche.width).toBeGreaterThan(liste.width * 0.9);
  expect(
    Math.abs(tri.x + tri.width - liste.x - liste.width),
  ).toBeLessThanOrEqual(2);
  await page.screenshot({
    path: "test-results/captures/transcriptions-tri.png",
  });
});

test("ET18 : sans résultat, la recherche est rappelée et les filtres s'effacent", async ({
  page,
}) => {
  await page.goto("/");
  await allerA(page, "Transcriptions");
  const effacer = page.getByRole("button", { name: "Effacer les filtres" });
  await page.getByRole("searchbox").fill("zzzqqq");
  await expect(
    page.getByText("Aucun résultat pour «\u00a0zzzqqq\u00a0»"),
  ).toBeVisible();
  await expect(effacer).toHaveCount(0);
  await page.getByRole("searchbox").fill("");
  await page.getByLabel("Étiquette", { exact: true }).selectOption("saison");
  await page.getByLabel("Type", { exact: true }).selectOption("meeting");
  await expect(
    page.getByText("Aucune transcription ne correspond à ces filtres."),
  ).toBeVisible();
  await effacer.click();
  await expect(page.getByText("Entretien de saison")).toBeVisible();
  await expect(page.getByLabel("Type", { exact: true })).toHaveValue(
    "transcription",
  );
});

test("MW-20 : Ctrl+Z dans un segment non envoyé annule la frappe, pas le projet", async ({
  page,
}) => {
  await ouvrirEditeur(page);
  // A first project edit, which the field's undo must not touch.
  await page
    .getByRole("button", { name: "Ajouter aux favoris" })
    .first()
    .click();
  await expect(annuler(page)).toBeEnabled();
  const favoris = page.getByRole("button", { name: "Retirer des favoris" });
  const avant = await favoris.count();

  const f = champ(page, 3);
  const texte = await f.inputValue();
  await f.click();
  await f.press("End");
  await page.keyboard.type("ABC");
  await page.keyboard.press("ControlOrMeta+z");
  // The browser undoes its own typing, by letter or by word.
  await expect(f).not.toHaveValue(`${texte}ABC`);
  expect((await f.inputValue()).startsWith(texte)).toBe(true);
  await expect(favoris).toHaveCount(avant);

  // Same in the search field, whose text is no part of the project.
  await page.keyboard.press("Control+f");
  const recherche = page.getByRole("textbox", { name: "Rechercher" });
  await recherche.pressSequentially("saison");
  await recherche.press("ControlOrMeta+z");
  await expect(recherche).not.toHaveValue("saison");
  await expect(annuler(page)).toBeEnabled();
  await expect(favoris).toHaveCount(avant);
});

test("MW-20 : rétablir, par le bouton et par Ctrl+Y, jusqu'à la modification suivante", async ({
  page,
}) => {
  await ouvrirEditeur(page);
  const lignes = page
    .getByRole("list", { name: "Segments de la transcription" })
    .getByRole("listitem");
  const total = await lignes.count();
  const ligne = page.locator('[data-rang="1"]');
  await ligne.hover();
  await ligne.getByRole("button", { name: "Autres actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer le segment" }).click();
  await expect(lignes).toHaveCount(total - 1);
  await expect(retablir(page)).toBeDisabled();
  await annuler(page).click();
  await expect(lignes).toHaveCount(total);
  await page.screenshot({
    path: "test-results/captures/transcriptions-retablir.png",
  });
  await retablir(page).click();
  await expect(lignes).toHaveCount(total - 1);
  await annuler(page).focus();
  await page.keyboard.press("Control+z");
  await expect(lignes).toHaveCount(total);
  await champ(page, 1).focus();
  await page.keyboard.press("Control+y");
  await expect(lignes).toHaveCount(total - 1);
  await page.keyboard.press("Control+z");
  await page
    .getByRole("button", { name: "Ajouter aux favoris" })
    .first()
    .click();
  await expect(retablir(page)).toBeDisabled();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("MW-20 : sur Mac, ⌘Z annule et ⌃Z ne fait rien", async ({ page }) => {
  await ouvrirEditeur(page, true);
  await page
    .getByRole("button", { name: "Ajouter aux favoris" })
    .first()
    .click();
  await expect(annuler(page)).toBeEnabled();
  await champ(page, 2).focus();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+f");
  await expect(page.getByRole("search")).toHaveCount(0);
  await expect(annuler(page)).toBeEnabled();
  await page.keyboard.press("Meta+z");
  await expect(annuler(page)).toBeDisabled();
  await page.keyboard.press("Meta+Shift+z");
  await expect(annuler(page)).toBeEnabled();
});

test("PE19 : fusionner sans rien à fusionner le dit, sans pas d'annulation", async ({
  page,
}) => {
  await ouvrirEditeur(page);
  const fusionner = async () => {
    await page.getByRole("button", { name: "Affichage et édition" }).click();
    await page.getByRole("menuitem", { name: "Fusionner en phrases" }).click();
  };
  // Until nothing is left to merge.
  await fusionner();
  await fusionner();
  await expect(page.locator("[data-notices]")).toContainText(
    "Rien à fusionner",
  );
});

test("PE17 : l'export avec les mots porte le même nom partout", async ({
  page,
}) => {
  await ouvrirEditeur(page);
  await page.getByRole("button", { name: "Exporter" }).click();
  await expect(
    page.getByRole("menuitem", { name: "JSON avec les mots (.json)" }),
  ).toBeVisible();
});

test("ET17 : un nom coupé se lit en entier au survol", async ({ page }) => {
  await ouvrirEditeur(page);
  const ligne = page.locator('[data-rang="0"]');
  await ligne.hover();
  await ligne.getByRole("button", { name: "Personne" }).click();
  await page.getByRole("menuitem", { name: "Nouvelle personne…" }).click();
  const nom = "Personne au nom composé particulièrement long";
  await page.getByRole("dialog").getByRole("textbox").fill(nom);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Assigner" })
    .click();
  await expect(ligne.getByTitle(nom)).toBeVisible();
});

test("ET21 : un titre de réunion très long tient sur deux lignes", async ({
  page,
}) => {
  await page.goto("/");
  await allerA(page, "Réunions");
  await page
    .getByRole("button", { name: /Point hebdomadaire/ })
    .first()
    .click();
  const titre = page.getByRole("heading", { level: 1 });
  await expect(titre).toHaveText("Point hebdomadaire");
  const uneLigne = (await titre.boundingBox())!.height;
  await page
    .locator("[data-entete-page]")
    .getByRole("button", { name: "Plus d’actions" })
    .click();
  await page.getByRole("menuitem", { name: "Renommer…" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(LONG);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Renommer" })
    .click();
  await expect(titre).toHaveText(LONG);
  await expect(titre).toHaveAttribute("title", LONG);
  expect((await titre.boundingBox())!.height).toBeLessThanOrEqual(
    uneLigne * 2 + 1,
  );
  await page.screenshot({
    path: "test-results/captures/reunions-titre-long.png",
  });
});

test("PE25 : notes et repères se suivent dans le temps", async ({ page }) => {
  await page.goto("/");
  await allerA(page, "Réunions");
  await page
    .getByRole("button", { name: /Point hebdomadaire/ })
    .first()
    .click();
  await page.getByRole("tab", { name: "Notes", exact: true }).click();
  const lignes = page.getByTitle("Aller à ce moment");
  await expect(lignes.first()).toBeVisible();
  const temps = (await lignes.allTextContents()).map((l) => {
    const [, min, s] = l.match(/^(\d+):(\d\d)/)!;
    return Number(min) * 60 + Number(s);
  });
  expect(temps.length).toBeGreaterThan(2);
  expect(temps).toEqual([...temps].sort((a, b) => a - b));
});
