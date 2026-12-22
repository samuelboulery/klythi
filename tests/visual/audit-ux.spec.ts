import { expect, test } from "@playwright/test";
import { allerA, ouvrirCoquille } from "./outils";

// What the audit of 2026-12-18 found in the screens (U2, U3, U5, U7, U9).

test("modes : le brouillon survit à un changement de mode et de rubrique", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modes");
  await page.getByRole("button", { name: "Mode Message" }).click();
  const nom = page.getByRole("textbox", { name: "Nom" });
  await nom.fill("Message bref");
  await expect(page.getByText("Modifications non validées.")).toBeVisible();

  const retour = page
    .locator("[data-entete-page]")
    .getByRole("button", { name: "Modes" });
  await retour.click();
  await page.getByRole("button", { name: "Mode Note" }).click();
  await expect(nom).toHaveValue("Note");
  await retour.click();
  await expect(page.getByText("non validé", { exact: true })).toBeVisible();
  await allerA(page, "Dictées");
  await allerA(page, "Modes");
  await page.getByRole("button", { name: "Mode Message" }).click();
  await expect(nom).toHaveValue("Message bref");
  await expect(page.getByText("Modifications non validées.")).toBeVisible();
});

test("modes : une touche seule est refusée, un clic ailleurs arrête l'écoute", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modes");
  await page.getByRole("button", { name: "Mode Note" }).click();
  const bouton = page.getByRole("button", { name: /^Raccourci/ });
  await bouton.click();
  await expect(bouton).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("a");
  await expect(bouton).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText(/^Raccourci refusé/)).toBeVisible();

  await bouton.click();
  await expect(bouton).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("heading", { name: "Modifier le mode" }).first().click();
  await expect(bouton).toHaveAttribute("aria-pressed", "false");
});

test("modèles : supprimer un modèle demande confirmation", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await page.getByRole("tab", { name: "Texte et IA" }).click();
  await page.locator('button:enabled:text-is("Supprimer")').first().click();
  const dialogue = page.getByRole("dialog");
  await expect(dialogue).toBeVisible();
  await expect(dialogue).toContainText("télécharger de nouveau");
  await dialogue.getByRole("button", { name: "Annuler" }).click();
  await expect(dialogue).toBeHidden();
});

test("une notice s'affiche dans le dialogue ouvert, et s'y ferme", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await page.getByRole("tab", { name: "Texte et IA" }).click();
  await page.locator('button:enabled:text-is("Supprimer")').first().click();
  const dialogue = page.getByRole("dialog");
  await expect(dialogue).toBeVisible();
  // The store as the app loaded it: the same module, at the same URL.
  await page.evaluate(async () => {
    const charge = performance
      .getEntriesByType("resource")
      .find((r) => r.name.includes("/stores/noticeStore"));
    if (!charge) throw new Error("noticeStore was not loaded");
    const { notify } = await import(/* @vite-ignore */ charge.name);
    notify({ title: "Essai de notice" });
  });
  const notice = dialogue.locator("[data-notices]");
  await expect(notice).toContainText("Essai de notice");
  await notice.getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByText("Essai de notice")).toHaveCount(0);
  await expect(dialogue).toBeVisible();
});

test("transcriptions : la corbeille se montre et restaure", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Transcriptions");
  await expect(
    page.getByRole("button", { name: /^Afficher la corbeille/ }),
  ).toHaveCount(0);
  const ligne = page
    .locator(".group")
    .filter({ hasText: "Mémo vocal du lundi" });
  await ligne.hover();
  await ligne.getByRole("button", { name: /Actions pour/ }).click();
  await page.getByRole("menuitem", { name: "Mettre à la corbeille" }).click();
  await expect(page.getByText("Mémo vocal du lundi")).toHaveCount(0);

  await page
    .getByRole("button", { name: "Afficher la corbeille (1 élément)" })
    .click();
  await page.screenshot({
    path: "test-results/captures/transcriptions-corbeille-ouverte.png",
  });
  await page
    .getByRole("button", { name: "Restaurer « Mémo vocal du lundi »" })
    .click();
  await expect(ligne).toBeVisible();
  await expect(page.getByRole("button", { name: /la corbeille/ })).toHaveCount(
    0,
  );
});

test("réunions : une réunion mise à la corbeille se restaure", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réunions");
  const ligne = page.locator(".group").filter({ hasText: "Revue de projet" });
  await ligne.hover();
  await ligne.getByRole("button", { name: /^Actions pour/ }).click();
  await page.getByRole("menuitem", { name: "Mettre à la corbeille" }).click();
  await expect(page.getByText("Revue de projet")).toHaveCount(0);
  await page.getByRole("button", { name: /^Afficher la corbeille/ }).click();
  await page
    .getByRole("button", { name: "Restaurer « Revue de projet »" })
    .click();
  await expect(ligne).toBeVisible();
});

// The second pass: U10, U11, U13, U17, U18, U19.

test("dictées : Copier dit qu’il a copié", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Dictées");
  await page.getByRole("button", { name: "Copier le texte" }).click();
  await expect(
    page.getByRole("button", { name: "Copié" }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Dictée copiée." }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Copier le texte" }),
  ).toBeVisible();
});

test("dictées : la corbeille est une vue avec retour", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Dictées");
  await page.getByRole("button", { name: "Plus d’actions" }).click();
  await page.getByRole("menuitem", { name: /^Voir la corbeille/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Corbeille" }),
  ).toBeVisible();
  await expect(page.getByText("Dernière dictée")).toHaveCount(0);
  await page
    .locator("[data-entete-page]")
    .getByRole("button", { name: "Dictées", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Dictées" }),
  ).toBeVisible();
});

test("réunion : refaire le compte rendu demande, le résultat reste visible", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réunions");
  await page
    .getByRole("button", { name: /^\S+(\s[AP]M)? Point hebdomadaire/ })
    .click();
  await page.getByRole("button", { name: "Refaire", exact: true }).click();
  await page.getByRole("menuitem").first().click();
  await expect(
    page.getByRole("dialog", { name: "Refaire le compte rendu ?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).click();

  // An export's result shows below the scrolled page.
  await page.getByRole("button", { name: "Exporter" }).click();
  await page.getByRole("menuitem", { name: "Sous-titres (.srt)" }).click();
  await expect(page.getByText(/^Exporté dans /)).toBeInViewport();
});

test("réglages : un bouton de rangée ne s’active pas d’un clic sur le texte", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await page.getByRole("button", { name: "À propos" }).click();
  await page.getByText("Prise en main", { exact: true }).click();
  await expect(page.getByText("Une touche pour parler, partout")).toHaveCount(
    0,
  );
});

test("modèles : langues, vitesse et précision de chaque modèle", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await expect(
    page
      .getByText(
        /30\ss de dictée transcrites en [\d,]+\ss · 1 mot sur \d+ à reprendre/,
      )
      .first(),
  ).toBeVisible();
  await expect(
    page.getByText("Pour le supprimer, utilisez d’abord un autre modèle."),
  ).toBeVisible();
});
