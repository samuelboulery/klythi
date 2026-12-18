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
  await expect(page.getByText("Modifications non enregistrées.")).toBeVisible();

  await page.getByRole("button", { name: "Mode Note" }).click();
  await expect(page.getByText("non enregistré", { exact: true })).toBeVisible();
  await allerA(page, "Dictées");
  await allerA(page, "Modes");
  await page.getByRole("button", { name: "Mode Message" }).click();
  await expect(nom).toHaveValue("Message bref");
  await expect(page.getByText("Modifications non enregistrées.")).toBeVisible();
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
  await page.getByRole("heading", { name: "Modes" }).first().click();
  await expect(bouton).toHaveAttribute("aria-pressed", "false");
});

test("modèles : supprimer un modèle demande confirmation", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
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
  await page.locator('button:enabled:text-is("Supprimer")').first().click();
  const dialogue = page.getByRole("dialog");
  await expect(dialogue).toBeVisible();
  await page.evaluate(async () => {
    const chemin = "/src/stores/noticeStore.ts";
    const { notify } = await import(/* @vite-ignore */ chemin);
    notify({ title: "Essai de notice" });
  });
  const notice = dialogue.locator("[data-notices]");
  await expect(notice).toContainText("Essai de notice");
  await notice.getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByText("Essai de notice")).toHaveCount(0);
  await expect(dialogue).toBeVisible();
});
