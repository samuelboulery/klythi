import { expect, test } from "@playwright/test";
import { allerA, figerHorloge, ouvrirCoquille } from "./outils";

// Audit UX/UI, lot G: what a deletion says and undoes, the rows' names, the
// modes' save bar and the vocabulary's file entries.

test("UX-PE06 : une dictée mise à la corbeille se rattrape depuis le toast", async ({
  page,
}) => {
  await figerHorloge(page);
  await ouvrirCoquille(page);
  await allerA(page, "Dictées");
  const ligne = page.getByRole("button", {
    name: /^\d\d:\d\d La réunion de suivi/,
  });
  await ligne.hover();
  await ligne
    .locator("..")
    .getByRole("button", { name: "Mettre à la corbeille" })
    .click();
  await expect(ligne).toHaveCount(0);
  const toast = page.locator("[data-notices]");
  await expect(toast.getByText("Dictée mise à la corbeille")).toBeVisible();
  await toast.getByRole("button", { name: "Annuler" }).click();
  await expect(ligne).toBeVisible();
  await expect(toast.getByText("Dictée mise à la corbeille")).toHaveCount(0);
});

for (const { rubrique, titre, avis } of [
  {
    rubrique: "Transcriptions",
    titre: "Mémo vocal du lundi",
    avis: "Transcription mise à la corbeille",
  },
  {
    rubrique: "Réunions",
    titre: "Revue de projet",
    avis: "Réunion mise à la corbeille",
  },
])
  test(`TXT-F9 (${rubrique}) : la corbeille ne demande rien et se rattrape`, async ({
    page,
  }) => {
    await ouvrirCoquille(page);
    await allerA(page, rubrique);
    const ligne = page.locator(".group").filter({ hasText: titre });
    await ligne.hover();
    await ligne.getByRole("button", { name: /^Actions pour/ }).click();
    await page.getByRole("menuitem", { name: "Mettre à la corbeille" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(ligne).toHaveCount(0);
    const toast = page.locator("[data-notices]");
    await expect(toast.getByText(avis)).toBeVisible();
    await toast.getByRole("button", { name: "Annuler" }).click();
    await expect(ligne).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Afficher la corbeille/ }),
    ).toHaveCount(0);
  });

test("UX-ET15 : la dernière dictée tient en quatre lignes", async ({
  page,
}) => {
  await figerHorloge(page);
  await ouvrirCoquille(page);
  await allerA(page, "Dictées");
  const texte = page.locator("main p.line-clamp-4");
  await expect(texte).toHaveCount(1);
  expect(
    await texte.evaluate((el) => getComputedStyle(el).webkitLineClamp),
  ).toBe("4");
});

test("UX-A11Y-04 : le nom d'une ligne dit ce qu'elle montre", async ({
  page,
}) => {
  await figerHorloge(page);
  await ouvrirCoquille(page);
  await allerA(page, "Dictées");
  // App and word count are read too, after the text.
  await expect(
    page.getByRole("button", {
      name: /^\d\d:\d\d La réunion de suivi.* \d+ mots$/,
    }),
  ).toBeVisible();
  await allerA(page, "Réunions");
  await expect(
    page.getByRole("button", { name: /Atelier de cadrage .*min/ }),
  ).toBeVisible();
  await allerA(page, "Modes");
  await expect(
    page.getByRole("button", { name: /^Mode Courriel .+/ }),
  ).toBeVisible();
  await allerA(page, "Vocabulaire");
  await expect(
    page.getByRole("button", { name: /^Modifier RGAA Sigle/ }),
  ).toBeVisible();
  // No row hides its content behind an aria-label.
  expect(
    await page.locator("main li > button[aria-expanded][aria-label]").count(),
  ).toBe(0);
});

test("UX-PE08 : Valider reste en vue, et les modifications s'abandonnent", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1040, height: 700 });
  await ouvrirCoquille(page);
  await allerA(page, "Modes");
  await page.getByRole("button", { name: /^Mode Courriel/ }).click();
  const nom = page.getByRole("textbox", { name: "Nom" });
  const avant = await nom.inputValue();
  await nom.fill("Courriel modifié");
  const valider = page.getByRole("button", { name: "Valider" });
  await expect(valider).toBeInViewport();
  await page
    .locator("main")
    .last()
    .evaluate((el) => {
      for (let e: HTMLElement | null = el; e; e = e.parentElement)
        if (getComputedStyle(e).overflowY === "auto") e.scrollTop = 0;
    });
  await expect(valider).toBeInViewport();
  await page
    .getByRole("button", { name: "Abandonner les modifications" })
    .click();
  await expect(nom).toHaveValue(avant);
  await expect(valider).toHaveCount(0);
});

test("UX-PE07 : un ajout groupé et un retrait se rattrapent", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  const toast = page.locator("[data-notices]");

  await page.getByRole("button", { name: /^Modifier RGAA/ }).click();
  await page.getByRole("button", { name: "Retirer" }).click();
  await expect(
    page.getByRole("button", { name: /^Modifier RGAA/ }),
  ).toHaveCount(0);
  await expect(toast.getByText(/RGAA retiré du vocabulaire/)).toBeVisible();
  await toast.getByRole("button", { name: "Annuler" }).click();
  await expect(
    page.getByRole("button", { name: /^Modifier RGAA/ }),
  ).toBeVisible();

  await page.getByRole("tab", { name: /^Remplacements/ }).click();
  const regles = page.locator("main [data-search-result]");
  const nombre = await regles.count();
  await page.getByRole("button", { name: "Ponctuation dictée" }).click();
  await expect(toast.getByText(/règles ajoutées/)).toBeVisible();
  expect(await regles.count()).toBeGreaterThan(nombre);
  await toast.getByRole("button", { name: "Annuler" }).click();
  await expect(regles).toHaveCount(nombre);
});

test("UX-PE13 : chaque import et export dit ce qu'il fait", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await expect(page.getByText(/un terme par ligne/)).toBeVisible();
  await page.getByRole("button", { name: "Transférer" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Transférer le vocabulaire",
  });
  await expect(
    dialog.getByText(/\.klythivocab.*ajoute ce qui manque/),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Exporter le vocabulaire" }),
  ).toHaveAttribute("title", /\.klythivocab/);
  await expect(
    dialog.getByRole("button", { name: "Importer", exact: true }),
  ).toHaveAttribute("title", /ajoute ce qui manque/);
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: /^Packs/ }).click();
  await expect(page.getByText(/Partager écrit vos termes/)).toBeVisible();
  await page.getByRole("tab", { name: /^Remplacements/ }).click();
  await expect(page.getByText(/fichier \.json ou \.csv/)).toBeVisible();
});
