import { expect, test, type Page } from "@playwright/test";
import { allerA, figerHorloge } from "./outils";

// Where the focus goes when a sheet closes and when a detail opens or closes
// (audit UX/UI, A11Y-02, WCAG 2.4.3), and the names of the mode editor's
// controls (A11Y-06, A11Y-07).

const ouvrir = async (page: Page, rubrique: string) => {
  await figerHorloge(page);
  await page.goto("/");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  await allerA(page, rubrique);
};

test("feuille : fermée, le focus revient à ce qui l’a ouverte", async ({
  page,
}) => {
  await ouvrir(page, "Dictées");
  const declencheur = page.getByRole("button", {
    name: /^\d\d:\d\d La réunion de suivi/,
  });
  await declencheur.focus();
  await page.keyboard.press("Enter");
  const detail = page.getByRole("dialog", { name: "Dictée dans Courriel" });
  await expect(detail).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);
  await expect(declencheur).toBeFocused();

  await declencheur.click();
  await expect(detail).toBeVisible();
  await detail.getByRole("button", { name: "Fermer" }).click();
  await expect(detail).toHaveCount(0);
  await expect(declencheur).toBeFocused();
});

test("réunion : le titre du détail prend le focus, la ligne le reprend au retour", async ({
  page,
}) => {
  await ouvrir(page, "Réunions");
  const ligne = page.getByRole("button", {
    name: /^\S+(\s[AP]M)? Atelier de cadrage/,
  });
  await ligne.focus();
  await page.keyboard.press("Enter");
  const titre = page.getByRole("heading", {
    level: 1,
    name: "Atelier de cadrage",
  });
  await expect(titre).toBeFocused();

  await page
    .locator("[data-entete-page]")
    .getByRole("button", { name: /Réunions/ })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Réunions" }),
  ).toBeVisible();
  await expect(ligne).toBeFocused();
});

test("transcription : le titre du détail prend le focus, la ligne le reprend au retour", async ({
  page,
}) => {
  await ouvrir(page, "Transcriptions");
  const ligne = page
    .getByRole("button", { name: /Entretien de saison/ })
    .first();
  await ligne.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Entretien de saison" }),
  ).toBeFocused();

  await page
    .locator("[data-entete-page]")
    .getByRole("button", { name: /Transcriptions/ })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Transcriptions" }),
  ).toBeVisible();
  await expect(ligne).toBeFocused();
});

test("éditeur de mode : la teinte a un nom, le raccourci dit son texte", async ({
  page,
}) => {
  await ouvrir(page, "Modes");
  await page.getByRole("button", { name: "Mode Note" }).click();
  const teinte = page.getByRole("radiogroup", { name: "Teinte" });
  await expect(teinte).toBeVisible();
  await expect(teinte.getByRole("radio")).toHaveCount(7);
  const orange = teinte.getByRole("radio", { name: "Orange" });
  await expect(orange).toBeChecked();
  await orange.press("ArrowRight");
  await expect(teinte.getByRole("radio", { name: "Vert" })).toBeFocused();
  await expect(teinte.getByRole("radio", { name: "Vert" })).toBeChecked();

  const raccourci = page.getByRole("button", {
    name: "Raccourci : Définir le raccourci",
  });
  await expect(raccourci).toContainText("Définir le raccourci");
  await raccourci.click();
  // Listening, the name says what the button shows.
  const ecoute = page.getByRole("button", {
    pressed: true,
    name: /^Raccourci : /,
  });
  const visible = (await ecoute.innerText()).trim();
  await expect(ecoute).toHaveAccessibleName(`Raccourci : ${visible}`);
  await page.keyboard.press("Escape");
});
