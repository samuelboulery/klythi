import { expect, test, type Page } from "@playwright/test";
import { allerA, commandesSansFixture, ouvrirCoquille } from "./outils";

// Audit UX/UI, lot I: platforms and accessibility.

/** Elements of the main area that end past the right edge of the window. */
const debordements = (page: Page) =>
  page.evaluate(() => {
    const largeur = window.innerWidth;
    return [...document.querySelectorAll("main *")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.right > largeur + 1;
    }).length;
  });

test.describe("texte agrandi à 200 % sous Windows (A11Y-01)", () => {
  // The default window, 1040 × 700, at 200 %: 520 × 350 CSS pixels.
  test.use({ viewport: { width: 520, height: 350 } });

  for (const nom of [
    "Dictées",
    "Modes",
    "Transcriptions",
    "Réunions",
    "Vocabulaire",
    "Réglages",
    "Modèles",
  ]) {
    test(`${nom} tient dans la largeur`, async ({ page }) => {
      await ouvrirCoquille(page);
      await allerA(page, nom);
      expect(await debordements(page)).toBe(0);
    });
  }

  test("la barre latérale garde ses icônes, nommées", async ({ page }) => {
    await ouvrirCoquille(page);
    const barre = page.locator('[data-coquille="barre-laterale"]');
    expect((await barre.boundingBox())?.width).toBeLessThan(80);
    await expect(
      barre.getByRole("button", { name: "Réglages", exact: true }),
    ).toBeVisible();
  });

  test("Réglages : un interrupteur focalisé au clavier reste visible", async ({
    page,
  }) => {
    await ouvrirCoquille(page);
    await allerA(page, "Réglages");
    // The section picker replaces the contents.
    await page
      .getByRole("combobox", { name: "Aller à la section" })
      .selectOption({ label: "Raccourcis" });
    const interrupteur = page.locator("main").getByRole("switch").first();
    await interrupteur.focus();
    const boite = await interrupteur.boundingBox();
    expect(boite).not.toBeNull();
    if (!boite) return;
    expect(boite.x + boite.width).toBeLessThanOrEqual(520);
    expect(boite.y + boite.height).toBeLessThanOrEqual(350);
    expect(boite.y).toBeGreaterThanOrEqual(0);
  });

  test("Modes : l'éditeur se replie sur une colonne", async ({ page }) => {
    await ouvrirCoquille(page);
    await allerA(page, "Modes");
    await page.getByRole("button", { name: "Mode Nettoyage" }).click();
    const nom = page.getByRole("textbox", { name: "Nom" });
    await expect(nom).toHaveValue("Nettoyage");
    const nomBox = await nom.boundingBox();
    const traitement = await page
      .getByRole("combobox", { name: "Traitement" })
      .boundingBox();
    expect(traitement?.x).toBeCloseTo(nomBox!.x, 0);
    expect(traitement?.y).toBeGreaterThan(nomBox!.y);
    await nom.fill("Nettoyage rapide");
    await expect(
      page.getByRole("button", { name: "Valider" }),
    ).toBeInViewport();
    expect(await debordements(page)).toBe(0);
  });
});

test.describe("zoom de la fenêtre (A11Y-03)", () => {
  test("Ctrl+ et Ctrl− sous Windows, mémorisés", async ({ page }) => {
    await ouvrirCoquille(page);
    await page.keyboard.press("Control+Equal");
    await expect(page.locator("html")).toHaveAttribute("data-zoom", "1.1");
    await page.keyboard.press("Control+Minus");
    await page.keyboard.press("Control+Minus");
    await expect(page.locator("html")).toHaveAttribute("data-zoom", "0.9");
    await allerA(page, "Réglages");
    await expect(
      page.getByRole("combobox", { name: /Taille du texte/ }),
    ).toHaveValue("90");
    await page.keyboard.press("Control+0");
    await expect(page.locator("html")).toHaveAttribute("data-zoom", "1");
    expect(await commandesSansFixture(page)).toEqual([]);
  });

  test("⌘+ sur Mac, et le réglage Taille du texte", async ({ page }) => {
    await ouvrirCoquille(page, "macos");
    await page.keyboard.press("Meta+Equal");
    await expect(page.locator("html")).toHaveAttribute("data-zoom", "1.1");
    await allerA(page, "Réglages");
    await page
      .getByRole("combobox", { name: /Taille du texte/ })
      .selectOption("150");
    await expect(page.locator("html")).toHaveAttribute("data-zoom", "1.5");
  });
});

test("HUD : seul l'état est annoncé, pas la minuterie (A11Y-05)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 424, height: 320 });
  await page.goto("/src/overlay/index.html");
  const hud = page.locator('[data-fenetre="hud"]');
  await expect(hud).toBeVisible();
  await expect(hud).not.toHaveAttribute("aria-live");
  const statut = hud.getByRole("status");
  await expect(statut).toHaveText(/^Écoute/);
  await expect(hud.getByRole("timer")).toBeVisible();
  await expect(hud.locator("[aria-live]")).toHaveCount(0);
});

test.describe("dialogues (MW-07)", () => {
  const ouvrirDialogue = async (
    page: Page,
    plateforme: "windows" | "macos",
  ) => {
    await ouvrirCoquille(page, plateforme);
    await allerA(page, "Modèles");
    await page.getByRole("tab", { name: "Texte et IA" }).click();
    await page.locator('button:enabled:text-is("Supprimer")').first().click();
    const dialogue = page.getByRole("dialog");
    await expect(dialogue).toBeVisible();
    return dialogue;
  };
  const libelles = (dialogue: ReturnType<Page["getByRole"]>) =>
    dialogue.getByRole("button").allTextContents();

  test("Windows : l'action d'abord, le focus sur Annuler", async ({ page }) => {
    const dialogue = await ouvrirDialogue(page, "windows");
    const boutons = await libelles(dialogue);
    expect(boutons[boutons.length - 1]).toBe("Annuler");
    await expect(
      dialogue.getByRole("button", { name: "Annuler" }),
    ).toBeFocused();
  });

  test("Mac : Annuler d'abord, l'action à droite", async ({ page }) => {
    const dialogue = await ouvrirDialogue(page, "macos");
    const boutons = await libelles(dialogue);
    expect(boutons[boutons.length - 2]).toBe("Annuler");
    await expect(
      dialogue.getByRole("button", { name: "Annuler" }),
    ).toBeFocused();
  });
});

test("Mac : le collage se demande même micro refusé (MW-09)", async ({
  page,
}) => {
  await page.goto("/?plateforme=macos&autorisations=refusees");
  const accessibilite = page.getByRole("group", {
    name: "Collage automatique",
  });
  await expect(accessibilite.getByRole("button")).toBeEnabled();
});

test("barre de titre : 32 px sous Windows, 28 sur Mac (MW-10)", async ({
  page,
}) => {
  const hauteur = () =>
    page
      .locator('[data-coquille="barre-titre"]')
      .evaluate((el) => el.getBoundingClientRect().height);
  await ouvrirCoquille(page);
  expect(await hauteur()).toBe(32);
  await ouvrirCoquille(page, "macos");
  expect(await hauteur()).toBe(28);
});

test("Windows : micro refusé, un bandeau dès l'ouverture (ET12)", async ({
  page,
}) => {
  await page.goto("/?micro=refuse");
  await expect(
    page.getByText(/Windows refuse le micro à Klythi/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Ouvrir les paramètres du micro" })
    .click();
  expect(await commandesSansFixture(page)).toEqual([]);
});
