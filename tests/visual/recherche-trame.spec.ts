import { expect, test } from "@playwright/test";
import { allerA, ouvrirCoquille, commandesSansFixture } from "./outils";

test("Ctrl F suggère les apps de l’historique et attend le premier résultat réel", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await expect(page.getByText(/Liste de courses/).first()).toBeVisible();
  const champ = page.getByRole("searchbox");
  await page.keyboard.press("Control+f");
  await expect(champ).toBeFocused();
  await expect(page.getByRole("option", { name: "Notes" })).toBeVisible();
  await champ.press("ArrowDown");
  await expect(page.getByRole("option", { selected: true })).toHaveText(
    "Notes",
  );
  await champ.press("Enter");
  await expect(champ).toHaveValue("Notes");
  await champ.fill("CAFE");
  await champ.press("Enter");
  await expect(
    page.getByRole("button", { name: /Liste de courses/ }),
  ).toBeFocused();
  await allerA(page, "Modes");
  await allerA(page, "Dictées");
  await expect(champ).toHaveValue("CAFE");
  await page.keyboard.press("Control+f");
  expect(
    await champ.evaluate((e: HTMLInputElement) => [
      e.selectionStart,
      e.selectionEnd,
    ]),
  ).toEqual([0, 4]);
  await champ.press("Escape");
  await expect(champ).toHaveValue("");
  await expect(champ).toBeFocused();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("Réunions garde le filtre des actions en effaçant la recherche et cite ses sources", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réunions");
  const filtre = page.getByRole("button", { name: /Actions à faire.*1/ });
  await filtre.click();
  await expect(page.getByText("Atelier de cadrage")).toHaveCount(0);
  await expect(page.getByText("Point hebdomadaire")).toBeVisible();
  const champ = page.getByRole("searchbox");
  await champ.fill("cadrage");
  await expect(page.getByText("Aucune action à faire")).toBeVisible();
  await champ.press("Escape");
  await expect(filtre).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Toutes.*3/ }).click();
  await expect(page.getByText("Atelier de cadrage")).toBeVisible();
  await champ.click();
  await page.getByRole("option", { name: /budget/ }).click();
  await expect(page.getByRole("button", { name: /^\[1\]/ })).toBeVisible();
  await champ.press("Escape");
  await expect(page.getByRole("button", { name: /^\[1\]/ })).toHaveCount(0);
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("⌘ F en anglais respecte les dialogues et ne conserve rien après rechargement", async ({
  page,
}) => {
  await page.goto("/?plateforme=macos&langue=en&theme=porcelaine");
  const field = page.getByRole("searchbox");
  await expect(field).toHaveAttribute("aria-keyshortcuts", "Meta+F");
  await page.keyboard.press("Meta+f");
  await expect(field).toBeFocused();
  await field.fill("notes");
  await page.keyboard.press("Meta+k");
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("searchbox")).toBeFocused();
  await page.keyboard.press("Meta+f");
  await expect(panel.getByRole("searchbox")).toBeFocused();
  await page.reload();
  await expect(field).toHaveValue("");
});
