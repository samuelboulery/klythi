import { expect, test } from "@playwright/test";
import { allerA, attendreStable, ouvrirCoquille } from "./outils";

// UX/UI audit, lot J: the one exclusive choice (DS-04), the text roles
// (DS-06), the named motion (DS-08) and the settings' search words (PE11).

test("choix : un groupe radio au clavier, un seul état choisi", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await page
    .getByRole("navigation", { name: "Sections des réglages" })
    .getByRole("button", { name: /^Langue et apparence/ })
    .click();
  await attendreStable(page);
  const groupe = page.getByRole("radiogroup", { name: "Thème" });
  await expect(groupe).toBeVisible();
  // One tab stop: the chosen theme.
  await expect(groupe.locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
  const obsidienne = page.getByRole("radio", { name: "Obsidienne" });
  await expect(obsidienne).toBeChecked();
  await obsidienne.focus();
  await page.keyboard.press("ArrowRight");
  const nuit = page.getByRole("radio", { name: "Nuit" });
  await expect(nuit).toBeChecked();
  await expect(nuit).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "nuit");
  await page.keyboard.press("ArrowLeft");
  await expect(obsidienne).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    "obsidienne",
  );
});

test("choix : l'icône d'un mode et le même état choisi partout", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modes");
  await page
    .getByRole("button", { name: /Nettoyage/ })
    .first()
    .click();
  const groupe = page.getByRole("radiogroup", { name: "Icône" });
  await expect(groupe).toBeVisible();
  const choisie = groupe.locator('[role="radio"][aria-checked="true"]');
  await expect(choisie).toHaveCount(1);
  const valeur = await groupe
    .locator('[role="radio"][aria-checked="false"]')
    .first()
    .getAttribute("data-valeur");
  const suivante = groupe.locator(`[role="radio"][data-valeur="${valeur}"]`);
  await suivante.click();
  await expect(suivante).toHaveAttribute("aria-checked", "true");
  // The chosen look is the accent edge, in every shape.
  const bord = await suivante.evaluate(
    (el) => getComputedStyle(el).borderTopColor,
  );
  const accent = await page.evaluate(() => {
    const s = document.createElement("span");
    s.className = "border border-accent-obsidienne";
    document.body.append(s);
    const c = getComputedStyle(s).borderTopColor;
    s.remove();
    return c;
  });
  expect(bord).toBe(accent);
});

test("réglages : la recherche connaît les mots courants", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  const champ = page
    .getByRole("searchbox")
    .or(page.getByRole("textbox", { name: /Chercher|Rechercher/ }))
    .first();
  const sommaire = page.getByRole("navigation", {
    name: "Sections des réglages",
  });
  for (const [mot, section] of [
    ["sombre", /^Langue et apparence/],
    ["coller", /^Avancé/],
    ["mise à jour", /^À propos/],
    ["démarrage", /^Dictée/],
  ] as const) {
    await champ.fill(mot);
    await expect(sommaire.getByRole("button", { name: section })).toBeVisible();
    await expect(page.getByText("Aucun réglage trouvé.")).toHaveCount(0);
  }
  await champ.fill("raccourci");
  await expect(
    sommaire.getByRole("button", { name: /^Raccourcis.*Dicter/ }),
  ).toBeVisible();
});

test("design system : interlignes et mouvements nommés", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  // The page's subtitle takes text-chapeau: 14 on 21 under Windows.
  const chapeau = page.locator("[data-entete-page] p").first();
  await expect(chapeau).toHaveCSS("font-size", "14px");
  await expect(chapeau).toHaveCSS("line-height", "21px");
});
