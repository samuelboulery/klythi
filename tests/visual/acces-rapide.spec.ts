import { expect, test, type Page } from "@playwright/test";
import { allerA, commandesSansFixture, ouvrirCoquille } from "./outils";

const ouvrir = async (page: Page) => {
  await page.getByRole("button", { name: "Accès rapide" }).click();
  const panneau = page.getByRole("dialog", { name: "Accès rapide" });
  await expect(panneau.getByRole("searchbox")).toBeFocused();
  return panneau;
};

test("Ctrl K filtre les commandes, les flèches les parcourent, Échap rend le focus", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const declencheur = page.getByRole("button", { name: "Accès rapide" });
  await declencheur.focus();
  await declencheur.dispatchEvent("keydown", {
    key: "k",
    ctrlKey: true,
    isComposing: true,
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Control+Shift+k");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Control+k");
  const panneau = page.getByRole("dialog", { name: "Accès rapide" });
  const recherche = panneau.getByRole("searchbox");
  await expect(recherche).toBeFocused();
  await expect(panneau.getByRole("img", { name: "Ctrl+Espace" })).toBeVisible();
  await expect(panneau.getByRole("button", { name: /Dicter/ })).toHaveCount(0);
  await recherche.fill("REGLAGES");
  const reglages = panneau.getByRole("button", {
    name: "Réglages",
    exact: true,
  });
  await recherche.press("ArrowDown");
  await expect(reglages).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(recherche).toBeFocused();
  await recherche.fill("zzzzz");
  await expect(panneau.getByRole("status")).toContainText("Aucune commande");
  await recherche.press("Escape");
  await expect(recherche).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(panneau).not.toBeVisible();
  await expect(declencheur).toBeFocused();

  await page.keyboard.press("Control+k");
  await recherche.fill("reglages");
  await recherche.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Réglages", level: 1 }),
  ).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("macOS utilise ⌘ K et affiche le panneau en anglais dans le rail compact", async ({
  page,
}) => {
  await page.setViewportSize({ width: 510, height: 500 });
  await page.goto("/?plateforme=macos&langue=en");
  const trigger = page.getByRole("button", { name: "Quick access" });
  await expect(trigger).toHaveAttribute("aria-keyshortcuts", "Meta+K");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Meta+k");
  const sheet = page.getByRole("dialog", { name: "Quick access" });
  await expect(sheet.getByRole("searchbox")).toBeFocused();
  await expect(
    sheet.getByRole("combobox", { name: "Active mode" }),
  ).toBeVisible();
  expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(sheet).not.toBeVisible();
});

test("le mode choisi est conservé et les trois dernières dictées ouvrent le détail", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const panneau = await ouvrir(page);
  const mode = panneau.getByRole("combobox", { name: "Mode actif" });
  const message = await mode.selectOption({ label: "Message" });
  await expect(mode).toHaveValue(message[0]);
  await page.keyboard.press("Escape");
  await ouvrir(page);
  await expect(mode).toHaveValue(message[0]);
  await expect(
    panneau.getByRole("button", {
      name: /arroser|réunion de suivi|envoi du dossier/,
    }),
  ).toHaveCount(3);
  await expect(
    panneau.getByRole("button", { name: /Liste de courses/ }),
  ).toHaveCount(0);
  await panneau.getByRole("button", { name: /réunion de suivi/ }).click();
  const detail = page.getByRole("dialog", { name: "Dictée dans Courriel" });
  await expect(detail).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(panneau).not.toBeVisible();
  await expect(detail).toBeVisible();
});

test("copie et corbeille utilisent le véritable historique du simulateur", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const panneau = await ouvrir(page);
  await panneau
    .getByRole("button", { name: "Copier la dernière dictée" })
    .click();
  await expect(panneau).not.toBeVisible();
  await expect(
    page.getByText("Dictée copiée", { exact: true }).first(),
  ).toBeVisible();
  await ouvrir(page);
  await panneau.getByRole("button", { name: "Corbeille des dictées" }).click();
  await expect(page.getByText(/Brouillon abandonné/).first()).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("une réunion est toujours confirmée dans le dialogue de l’écran", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const panneau = await ouvrir(page);
  await panneau
    .getByRole("button", { name: "Enregistrer une réunion" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Enregistrer une réunion" }),
  ).toBeVisible();
});

test("le repère et le carnet ne sont disponibles que pendant une réunion", async ({
  page,
}) => {
  await page.goto("/?reunions=enregistrement");
  const panneau = await ouvrir(page);
  await expect(
    panneau.getByRole("button", { name: "Enregistrer une réunion" }),
  ).toHaveCount(0);
  await panneau.getByRole("button", { name: "Poser un repère" }).click();
  await expect(panneau).not.toBeVisible();
  await ouvrir(page);
  await panneau
    .getByRole("button", { name: "Ouvrir le carnet de la réunion" })
    .click();
  await expect(panneau).not.toBeVisible();
  await ouvrir(page);
  await panneau.getByRole("button", { name: "Retour à la réunion" }).click();
  await expect(
    page.getByRole("button", { name: "Arrêter", exact: true }),
  ).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("sans historique les commandes restent disponibles sans copie ni repère", async ({
  page,
}) => {
  await page.goto("/?dictees=vide");
  const panneau = await ouvrir(page);
  await expect(panneau.getByRole("combobox")).toBeVisible();
  await expect(
    panneau.getByRole("button", {
      name: /Copier la dernière|Poser un repère|carnet de la réunion/,
    }),
  ).toHaveCount(0);
  await expect(
    panneau.getByRole("button", { name: "Transcrire un fichier" }),
  ).toBeVisible();
});

test("un échec de lecture est annoncé sans bloquer les rubriques", async ({
  page,
}) => {
  await page.goto("/?dictees=erreur&modes=erreur");
  const panneau = await ouvrir(page);
  await expect(panneau.getByRole("alert")).toHaveCount(2);
  await expect(
    panneau.getByRole("button", { name: "Copier la dernière dictée" }),
  ).toHaveCount(0);
  await panneau.getByRole("button", { name: "Modes", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Modes", level: 1 }),
  ).toBeVisible();
});

test("l’import ouvre le sélecteur de fichiers de Transcriptions", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const panneau = await ouvrir(page);
  await panneau.getByRole("button", { name: "Transcrire un fichier" }).click();
  await expect(page.getByText("essai-un.m4a")).toBeVisible();
  await expect(page.getByText("essai-deux.wav")).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("Ctrl K laisse la priorité aux menus et à la saisie des raccourcis", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await page.getByRole("button", { name: "Plus d’actions" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await allerA(page, "Modes");
  await page.getByRole("button", { name: /^Mode Courriel/ }).click();
  const touche = page.getByRole("button", { name: /^Raccourci :/ });
  await touche.click();
  await expect(touche).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Control+k");
  await expect(touche).toHaveAccessibleName(/Ctrl\+K/i);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

// The narrowest sidebar: "Ctrl+K" is wider than "⌘K" and used to run over
// the button's edge.
for (const langue of ["fr", "en"]) {
  for (const largeur of [900, 1040]) {
    test(`les touches Ctrl K tiennent dans le bouton (${langue}, ${largeur} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: largeur, height: 700 });
      await page.goto(`/?langue=${langue}`);
      const bouton = page.getByRole("button", {
        name: langue === "fr" ? "Accès rapide" : "Quick access",
      });
      await expect(bouton).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const marge = await bouton.evaluate((el) => {
        const touche = [...el.querySelectorAll("kbd")].at(-1);
        if (!touche) return Number.NEGATIVE_INFINITY;
        return (
          el.getBoundingClientRect().right -
          touche.getBoundingClientRect().right
        );
      });
      expect(marge).toBeGreaterThanOrEqual(8);
    });
  }
}
