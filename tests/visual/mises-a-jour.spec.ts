import { expect, test } from "@playwright/test";
import { verifierDA, DOSSIER } from "./da-f4";
import { allerA } from "./outils";

// Klythi's own update (macOS) and the news shown once after one. The news
// are the simulated backend's (src/dev/fixtures/nouveautes.ts), not the real
// notes-version/: a new release note does not change them.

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

test("macOS : une version attend, la barre la propose en un clic", async ({
  page,
}) => {
  await ouvrir(page, "plateforme=macos&maj=disponible");
  const bloc = page.getByRole("region", { name: "Mise à jour disponible" });
  await expect(bloc).toBeVisible();
  await expect(
    bloc.getByText("Version 1.0.0-beta.13, installée en redémarrant Klythi."),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/maj-barre.png` });
  await verifierDA(page, "main");
  await bloc.getByRole("button", { name: "Mettre à jour" }).click();
  // Settings, About, says it too.
  await allerA(page, "Réglages");
  await expect(
    page.getByRole("button").filter({ hasText: "Installer et relancer" }),
  ).toBeVisible();
  await expect(
    page.getByText("La version 1.0.0-beta.13 est disponible.", {
      exact: false,
    }),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/maj-disponible.png` });
});

test("Windows : le Store se cherche depuis À propos", async ({ page }) => {
  await ouvrir(page, "");
  await allerA(page, "Réglages");
  const store = page.getByRole("button", { name: "Ouvrir le Store" });
  await store.scrollIntoViewIfNeeded();
  await expect(store).toBeVisible();
});

test("Windows hors Store : l’installeur se met à jour seul, comme sur Mac", async ({
  page,
}) => {
  await ouvrir(page, "installation=nsis");
  await allerA(page, "Réglages");
  const rechercher = page.getByRole("button", { name: "Rechercher" });
  await rechercher.scrollIntoViewIfNeeded();
  await expect(rechercher).toBeVisible();
  await expect(page.getByText("Rechercher automatiquement")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ouvrir le Store" }),
  ).toHaveCount(0);
  await expect(page.getByText("Par le Microsoft Store")).toHaveCount(0);
});

test("notifications : trois réglages sur macOS, un essai", async ({ page }) => {
  await ouvrir(page, "plateforme=macos");
  await allerA(page, "Réglages");
  const titre = page.getByText("Nouvelle version disponible");
  await titre.scrollIntoViewIfNeeded();
  await expect(titre).toBeVisible();
  await expect(page.getByText("Compte rendu de réunion prêt")).toBeVisible();
  await expect(
    page.getByText("Transcription de fichier terminée"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Essayer" }).click();
  await page.screenshot({ path: `${DOSSIER}/notifications.png` });
  await verifierDA(page, "main");
});

test("notifications : pas de version dans le paquet du Store", async ({
  page,
}) => {
  await ouvrir(page, "");
  await allerA(page, "Réglages");
  await expect(page.getByText("Compte rendu de réunion prêt")).toHaveCount(1);
  await expect(page.getByText("Nouvelle version disponible")).toHaveCount(0);
});

test("notifications : la version sur Windows hors Store", async ({ page }) => {
  await ouvrir(page, "installation=nsis");
  await allerA(page, "Réglages");
  const titre = page.getByText("Nouvelle version disponible");
  await titre.scrollIntoViewIfNeeded();
  await expect(titre).toBeVisible();
});

test("nouveautés : une fois, puis plus rien", async ({ page }) => {
  await ouvrir(page, "plateforme=macos&nouveautes");
  const bloc = page.getByRole("region", { name: "Dernière note simulée" });
  await expect(bloc).toBeVisible();
  await expect(bloc.getByText("et 2 autres")).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/nouveautes.png` });
  await verifierDA(page, "main");
  await bloc.getByRole("button", { name: "Compris" }).click();
  await expect(bloc).toHaveCount(0);
  await allerA(page, "Modes");
  await expect(bloc).toHaveCount(0);
});

test("nouveautés : la fenêtre montre chaque version, ses images et son article", async ({
  page,
}) => {
  await ouvrir(page, "plateforme=macos&nouveautes");
  await page.getByRole("button", { name: "Voir", exact: true }).click();
  const derniere = page.getByRole("dialog", {
    name: "Dernière note simulée",
  });
  await expect(
    derniere.getByRole("img", { name: "Image simulée, Thèmes." }),
  ).toBeVisible();
  await derniere.getByRole("button", { name: "Nouveauté suivante" }).click();
  const mac = page.getByRole("dialog", { name: "Note simulée pour Mac" });
  await expect(
    mac.getByRole("img", { name: "Image simulée, Notifications." }),
  ).toBeVisible();
  await mac.getByRole("button", { name: "Nouveauté suivante" }).click();
  const fenetre = page.getByRole("dialog", {
    name: "Deuxième note simulée",
  });
  await expect(fenetre).toBeVisible();
  await expect(
    fenetre.getByRole("img", { name: "Image simulée, Vocabulaire." }),
  ).toBeVisible();
  // An 8px dot, a 24px target.
  const point = await fenetre
    .getByRole("button", { name: "Image 2" })
    .boundingBox();
  expect(point && point.width >= 24 && point.height >= 24).toBe(true);
  await fenetre.getByRole("button", { name: "Image 2" }).click();
  await expect(
    fenetre.getByRole("img", { name: "Image simulée, Prise en main." }),
  ).toBeVisible();
  await expect(fenetre.getByRole("heading", { name: "Corrigé" })).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/nouveautes-fenetre.png` });
  // The window holds the last three versions.
  await expect(
    fenetre.getByRole("button", { name: "Nouveauté suivante" }),
  ).toBeDisabled();
  await fenetre.getByRole("button", { name: "Compris" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Dernière note simulée" }),
  ).toHaveCount(0);
});

test("nouveautés : sur Windows, pas celles qui ne parlent que du Mac", async ({
  page,
}) => {
  await ouvrir(page, "nouveautes");
  const bloc = page.getByRole("region", { name: "Dernière note simulée" });
  await expect(bloc).toBeVisible();
  await expect(bloc.getByText("et 2 autres")).toBeVisible();
  // The macOS-only note is left out: the next one is the one before it.
  await page.getByRole("button", { name: "Voir", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Dernière note simulée" })
    .getByRole("button", { name: "Nouveauté suivante" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Deuxième note simulée" }),
  ).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Note simulée pour Mac" }),
  ).toHaveCount(0);
});
