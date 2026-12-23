import { expect, test, type Page } from "@playwright/test";
import { allerA, commandesSansFixture, rougesHorsContexte } from "./outils";

// Modes screen: every state in a PNG (test-results/captures/modes-*.png) and
// the art direction rules measured on it. `?modes=erreur` fails the read.
const DOSSIER = "test-results/captures";

const ouvrir = async (page: Page, requete = "") => {
  await page.goto(`/${requete}`);
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  await allerA(page, "Modes");
};

const retour = (page: Page) =>
  page.locator("[data-entete-page]").getByRole("button", { name: "Modes" });

const reglesDA = async (page: Page) => {
  expect(
    await page.locator('[data-entete-page] [data-variante="plein"]').count(),
    "un seul bouton plein",
  ).toBeLessThanOrEqual(1);
  const ecarts = await page.evaluate(() => {
    const trouves: string[] = [];
    for (const el of Array.from(
      document.querySelectorAll<HTMLElement>(
        "main button, main input, main select, main textarea",
      ),
    )) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.width < 24 || r.height < 24))
        trouves.push(
          `petite cible ${el.getAttribute("aria-label") ?? el.textContent}`,
        );
    }
    return trouves;
  });
  expect(ecarts, "cible de moins de 24 px").toEqual([]);
  expect(await rougesHorsContexte(page, "main")).toEqual([]);
};

test("liste et éditeur du mode actif", async ({ page }) => {
  await ouvrir(page);
  const liste = page.getByRole("button", { name: /^Mode (?!actif$)/ });
  await expect(liste).toHaveCount(7);
  const actif = page.getByRole("button", { name: /^Mode Voix brute Actif/ });
  await expect(actif).toHaveAttribute("aria-current", "true");
  await expect(page.getByText("Ordre de défilement")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Mode Courriel Outlook/ }).locator("kbd"),
  ).toContainText("Ctrl");
  const lignes = await liste.evaluateAll((els) =>
    els.map((el) => el.parentElement!.getBoundingClientRect().height),
  );
  expect(lignes).toEqual(Array(7).fill(66));
  const actions = page.getByRole("group", { name: "Message", exact: true });
  await expect(actions.getByRole("button")).toHaveCount(4);
  await expect(actions).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: /^Mode Message/ }).hover();
  await expect(actions).toHaveCSS("opacity", "1");
  await page.screenshot({ path: `${DOSSIER}/modes-liste.png` });
  await page.screenshot({
    path: `${DOSSIER}/modes-liste-entiere.png`,
    fullPage: true,
  });
  await reglesDA(page);
  await actif.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Modifier le mode" }),
  ).toBeFocused();
  // The active mode says so in words, never with a greyed-out button.
  await expect(page.getByText("Mode actif", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Activer", exact: true }),
  ).toHaveCount(0);
  await page.screenshot({ path: `${DOSSIER}/modes-actif.png` });
  await retour(page).click();
  await expect(actif).toBeFocused();
  await expect(page.getByRole("group", { name: "Voix brute" })).toHaveCSS(
    "opacity",
    "1",
  );
  await reglesDA(page);
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("mode avec raccourci, app liée et contexte", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: "Mode Courriel" }).click();
  await expect(page.getByRole("textbox", { name: "Nom" })).toHaveValue(
    "Courriel",
  );
  await expect(page.getByText("Outlook")).toBeVisible();
  await expect(
    page.getByRole("switch", { name: /Donner le contexte/ }),
  ).toBeChecked();
  await page.screenshot({
    path: `${DOSSIER}/modes-courriel.png`,
    fullPage: true,
  });
  await reglesDA(page);
});

test("mode à instructions personnelles", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: "Mode Compte rendu" }).click();
  await expect(
    page.getByRole("textbox", { name: "Instructions du mode" }),
  ).toBeVisible();
  await expect(page.getByText("46 sur 2000 caractères.")).toBeVisible();
  await page.screenshot({
    path: `${DOSSIER}/modes-instructions.png`,
    fullPage: true,
  });
  await reglesDA(page);
});

test("enregistrer, et le refus de Rust dit en français", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: "Mode Note" }).click();
  const nom = page.getByRole("textbox", { name: "Nom" });
  const enregistrer = page.getByRole("button", { name: "Valider" });
  await expect(enregistrer).toHaveCount(0);

  await nom.fill("");
  await expect(page.getByText("Modifications non validées.")).toBeVisible();
  await enregistrer.click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Mode refusé" }),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/modes-refus.png`, fullPage: true });

  await nom.fill("Notes de réunion");
  await enregistrer.click();
  await expect(
    page.getByRole("button", { name: "Mode Notes de réunion" }),
  ).toBeVisible();
  await expect(enregistrer).toHaveCount(0);

  // The shortcut of Courriel is taken.
  const renomme = page.getByRole("button", { name: "Mode Notes de réunion" });
  await expect(renomme).toBeFocused();
  await renomme.click();
  await page
    .getByRole("button", { name: "Raccourci : Définir le raccourci" })
    .click();
  await page.keyboard.press("Control+Alt+C");
  await enregistrer.click();
  await expect(
    page.getByRole("alert").filter({
      hasText: "son raccourci est déjà pris",
    }),
  ).toBeVisible();
  await page.screenshot({
    path: `${DOSSIER}/modes-raccourci-pris.png`,
    fullPage: true,
  });
});

test("ajouter, dupliquer, ordre, activer, supprimer", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: "Nouveau mode" }).click();
  await expect(page.getByRole("textbox", { name: "Nom" })).toHaveValue(
    "Nouveau mode",
  );
  await page.screenshot({
    path: `${DOSSIER}/modes-nouveau.png`,
    fullPage: true,
  });
  await retour(page).click();
  const liste = page.getByRole("button", { name: /^Mode (?!actif$)/ });
  await expect(liste).toHaveCount(8);
  const nouveau = page.getByRole("button", {
    name: /^Mode Nouveau mode Nettoyage/,
  });
  await expect(nouveau).toBeFocused();
  await page
    .getByRole("group", { name: "Nouveau mode", exact: true })
    .getByRole("button", { name: "Dupliquer" })
    .click();
  await expect(page.getByRole("textbox", { name: "Nom" })).toHaveValue(
    "Nouveau mode (copie)",
  );
  await retour(page).click();
  const copie = page.getByRole("button", {
    name: /^Mode Nouveau mode \(copie\)/,
  });
  await expect(copie).toBeFocused();
  const actions = page.getByRole("group", { name: "Nouveau mode (copie)" });
  const monter = actions.getByRole("button", { name: "Monter" });
  await monter.click();
  await expect(liste.nth(7)).toHaveAccessibleName(
    /^Mode Nouveau mode \(copie\)/,
  );
  await expect(monter).toBeFocused();
  await expect(page.locator("main [role=status]")).toHaveText(
    "Position 8 sur 9",
  );
  const noms = await liste.evaluateAll((els) =>
    els.map((el) => el.querySelector(".text-nom")?.textContent),
  );
  expect(noms.slice(-2)).toEqual(["Nouveau mode (copie)", "Nouveau mode"]);
  await copie.click();
  await page.getByRole("button", { name: "Activer", exact: true }).click();
  await expect(copie).toHaveAccessibleName(
    /^Mode Nouveau mode \(copie\) Actif/,
  );
  await expect(copie).toBeFocused();
  await actions.getByRole("button", { name: "Supprimer", exact: true }).click();
  const dialogue = page.getByRole("dialog", {
    name: "Supprimer le mode « Nouveau mode (copie) » ?",
  });
  await expect(dialogue).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/modes-confirmer-suppression.png` });
  await dialogue.getByRole("button", { name: "Supprimer" }).click();
  await expect(
    page.getByRole("button", { name: /^Mode (?!actif$)/ }),
  ).toHaveCount(8);
  await expect(nouveau).toBeFocused();
});

test("apps ouvertes : ajouter puis retirer", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: "Mode Message" }).click();
  await page.getByRole("button", { name: "Ajouter une app…" }).click();
  const apps = page.getByRole("list", { name: "Apps ouvertes" });
  await expect(apps).toBeVisible();
  await expect(apps.getByRole("button", { name: /^Outlook/ })).toBeVisible();
  await page.screenshot({
    path: `${DOSSIER}/modes-apps-ouvertes.png`,
    fullPage: true,
  });
  await apps.getByRole("button", { name: /Bloc-notes/ }).click();
  await expect(
    page.getByRole("button", { name: "Retirer Bloc-notes" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retirer Bloc-notes" }).click();
  await expect(
    page.getByRole("button", { name: "Retirer Bloc-notes" }),
  ).toHaveCount(0);
});

test("sur macOS la liste des apps dit pourquoi elle manque", async ({
  page,
}) => {
  await page.goto("/?plateforme=macos");
  await allerA(page, "Modes");
  await page.getByRole("button", { name: "Mode Message" }).click();
  await page.getByRole("button", { name: "Ajouter une app…" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Pas disponible sur ce système." }),
  ).toBeVisible();
});

test("erreur de lecture : la phrase du code, et Réessayer", async ({
  page,
}) => {
  await ouvrir(page, "?modes=erreur");
  await expect(page.getByRole("alert")).toContainText(
    "Klythi n’a pas pu terminer. Réessayez",
  );
  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/modes-erreur.png` });
  await reglesDA(page);
});

// A control never leaves its row, at the window's minimum width and in
// English, whose help texts run longer (first launch on a Mac set to English).
for (const { langue, largeur } of [
  { langue: "fr", largeur: 1040 },
  { langue: "fr", largeur: 896 },
  { langue: "en", largeur: 1040 },
  { langue: "en", largeur: 896 },
]) {
  test(`éditeur sans débordement, ${langue}, ${largeur} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largeur, height: 700 });
    await page.goto(`/?langue=${langue}`);
    await expect(
      page.locator('[data-coquille="barre-laterale"]'),
    ).toBeVisible();
    await allerA(page, "Modes");
    await page.locator("main [data-element]").first().click();
    await expect(page.getByRole("radiogroup")).toHaveCount(2);
    const debords = await page.evaluate(() => {
      const trouves: string[] = [];
      const controles = document.querySelectorAll<HTMLElement>(
        "main button, main input, main select, main textarea",
      );
      for (const el of Array.from(controles)) {
        const r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        // The row's group card, or the page when the control is outside one.
        const cadre = (
          el.closest(".rounded-carte") ?? document.querySelector("main")!
        ).getBoundingClientRect();
        if (r.right > cadre.right + 0.5 || r.left < cadre.left - 0.5)
          trouves.push(el.getAttribute("aria-label") ?? el.textContent ?? "");
      }
      return trouves;
    });
    await page.screenshot({
      path: `${DOSSIER}/modes-editeur-${langue}-${largeur}.png`,
      fullPage: true,
    });
    expect(debords, "contrôle hors de son cadre").toEqual([]);
  });
}

test("enregistrer et activer conserve le nom et supprime le brouillon", async ({
  page,
}) => {
  await ouvrir(page);
  await page.getByRole("button", { name: "Mode Note" }).click();
  await page.getByRole("textbox", { name: "Nom" }).fill("Projet");
  await page.getByRole("button", { name: "Enregistrer et activer" }).click();
  const actif = page.getByRole("button", { name: /^Mode Projet Actif/ });
  await expect(actif).toBeFocused();
  await expect(actif).toHaveAttribute("aria-current", "true");
  await expect(page.getByText("non validé", { exact: true })).toHaveCount(0);
  await actif.click();
  await expect(page.getByRole("textbox", { name: "Nom" })).toHaveValue(
    "Projet",
  );
  await expect(page.getByRole("button", { name: "Valider" })).toHaveCount(0);
});

test("en tête de liste, le focus quitte l'action désormais indisponible", async ({
  page,
}) => {
  await ouvrir(page);
  const nettoyage = page.getByRole("button", { name: "Mode Nettoyage" });
  await nettoyage.focus();
  await page.keyboard.press("Tab");
  const monter = page
    .getByRole("group", { name: "Nettoyage" })
    .getByRole("button", { name: "Monter" });
  await expect(monter).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(monter).toBeDisabled();
  await expect(nettoyage).toBeFocused();
});

test.describe("écran tactile", () => {
  test.use({ hasTouch: true });
  test("les actions restent visibles sans survol", async ({ page }) => {
    await ouvrir(page);
    const actions = page.getByRole("group", { name: "Message", exact: true });
    await expect(actions).toHaveCSS("opacity", "1");
    await actions.getByRole("button", { name: "Supprimer" }).tap();
    await expect(page.getByRole("dialog", { name: /Message/ })).toBeVisible();
  });
});
