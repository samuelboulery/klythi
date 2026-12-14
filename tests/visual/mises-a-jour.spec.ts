import { expect, test } from "@playwright/test";
import { verifierDA, DOSSIER } from "./da-f4";
import { allerA } from "./outils";

// Klythi's own update (macOS) and the news shown once after one.

const ouvrir = async (
  page: import("@playwright/test").Page,
  parametres: string,
) => {
  await page.goto(`/?${parametres}`);
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
};

test("Windows : rien sur les mises à jour, le Store s'en charge", async ({
  page,
}) => {
  await ouvrir(page, "");
  await allerA(page, "Réglages");
  await expect(page.getByText("Rechercher automatiquement")).toHaveCount(0);
  await expect(page.getByText("Mise à jour disponible")).toHaveCount(0);
});

test("macOS : rechercher, puis à jour", async ({ page }) => {
  await ouvrir(page, "plateforme=macos");
  await allerA(page, "Réglages");
  const rechercher = page
    .getByRole("button")
    .filter({ hasText: /^Rechercher$/ });
  await rechercher.scrollIntoViewIfNeeded();
  await rechercher.click();
  await expect(page.getByText("Klythi est à jour.")).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/maj-a-jour.png` });
});

test("macOS : une version attend, le pied de la barre y mène", async ({
  page,
}) => {
  await ouvrir(page, "plateforme=macos&maj=disponible");
  const lien = page.getByRole("button", { name: "Mise à jour disponible" });
  await expect(lien).toBeVisible();
  await lien.click();
  await expect(
    page.getByRole("button").filter({ hasText: "Installer et relancer" }),
  ).toBeVisible();
  await expect(
    page.getByText("La version 1.0.0-beta.13 est disponible.", {
      exact: false,
    }),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/maj-disponible.png` });
  await verifierDA(page, "main");
});

test("nouveautés : une fois, puis plus rien", async ({ page }) => {
  await ouvrir(page, "plateforme=macos&nouveautes");
  const bloc = page.getByRole("region", { name: "Nouveautés de Klythi" });
  await expect(bloc).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/nouveautes.png` });
  await verifierDA(page, "main");
  await bloc.getByRole("button", { name: "Compris" }).click();
  await expect(bloc).toHaveCount(0);
  await allerA(page, "Modes");
  await expect(bloc).toHaveCount(0);
});

test("nouveautés : rien sur Windows quand elles ne parlent que du Mac", async ({
  page,
}) => {
  await ouvrir(page, "nouveautes");
  await expect(
    page.getByRole("region", { name: "Nouveautés de Klythi" }),
  ).toHaveCount(0);
});
