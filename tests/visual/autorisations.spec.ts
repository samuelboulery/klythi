import { expect, test } from "@playwright/test";
import { commandesSansFixture } from "./outils";

const DOSSIER = "test-results/captures";
const TITRE = { level: 1, name: "Autoriser klythi" } as const;

test("macOS, premier lancement : autoriser dans l'ordre, puis continuer", async ({
  page,
}) => {
  await page.goto("/?plateforme=macos&autorisations=manquantes");
  await expect(page.getByRole("heading", TITRE)).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DOSSIER}/macos-autorisations.png` });

  const continuer = page.getByRole("button", { name: "Continuer" });
  await expect(continuer).toBeDisabled();

  // The microphone first: Accessibility waits its turn.
  const accessibilite = page.getByRole("group", { name: "Accessibilité" });
  await expect(accessibilite.getByRole("button")).toBeDisabled();
  await page
    .getByRole("group", { name: "Micro" })
    .getByRole("button", { name: "Autoriser…" })
    .click();
  await expect(
    page.getByRole("group", { name: "Micro" }).getByText("Autorisé"),
  ).toBeVisible();

  await accessibilite.getByRole("button", { name: "Autoriser…" }).click();
  await expect(accessibilite.getByText("Autorisé")).toBeVisible();

  await expect(continuer).toBeEnabled();
  await expect(page.getByText("Tout est prêt pour dicter.")).toBeVisible();
  await continuer.click();
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("macOS, autorisations refusées : Réglages Système, ou plus tard", async ({
  page,
}) => {
  await page.goto("/?plateforme=macos&autorisations=refusees");
  await expect(page.getByRole("heading", TITRE)).toBeVisible();
  await expect(
    page.getByText("Refusé. Activez klythi dans Réglages Système", {
      exact: false,
    }),
  ).toHaveCount(1);
  await page.waitForTimeout(300);
  await page.screenshot({
    path: `${DOSSIER}/macos-autorisations-refusees.png`,
  });

  await page.getByRole("button", { name: "Plus tard" }).click();
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
});

test("macOS, tout est accordé : l'app s'ouvre directement", async ({
  page,
}) => {
  await page.goto("/?plateforme=macos");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  await expect(page.getByRole("heading", TITRE)).toHaveCount(0);
});

test("Windows : jamais d'écran d'autorisations", async ({ page }) => {
  await page.goto("/?autorisations=manquantes");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  await expect(page.getByRole("heading", TITRE)).toHaveCount(0);
});

test("Windows, premier lancement : ce que klythi écoute et garde", async ({
  page,
}) => {
  await page.goto("/?bienvenue");
  await expect(
    page.getByRole("heading", { name: "Bienvenue dans klythi" }),
  ).toBeVisible();
  await expect(page.getByText("Rien n'est envoyé.")).toBeVisible();
  const commencer = page.getByRole("button", { name: "Commencer" });
  await expect(commencer).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("navigation").first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Bienvenue dans klythi" }),
  ).toHaveCount(0);
});

test("premier lancement : la langue se choisit avant de commencer", async ({
  page,
}) => {
  await page.goto("/?bienvenue");
  await page
    .getByRole("combobox", { name: "Langue de l'interface" })
    .selectOption("en");
  await expect(
    page.getByRole("heading", { name: /^Welcome to Klythi/i }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Interface language" }),
  ).toHaveValue("en");
});

test("sans modèle de transcription : l'étape qui en propose un", async ({
  page,
}) => {
  await page.goto("/?premiermodele");
  await expect(
    page.getByRole("heading", { name: "Un modèle pour transcrire" }),
  ).toBeVisible();
  await expect(page.getByText("Recommandé").first()).toBeVisible();
  const continuer = page.getByRole("button", { name: "Continuer" });
  await expect(continuer).toBeDisabled();
  await expect(page.getByRole("button", { name: "Plus tard" })).toBeVisible();
  await page.screenshot({ path: "test-results/captures/premier-modele.png" });
  await page
    .getByRole("button", { name: /^Télécharger/ })
    .first()
    .click();
  await expect(continuer).toBeEnabled();
  await continuer.click();
  await expect(page.getByRole("navigation").first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Un modèle pour transcrire" }),
  ).toHaveCount(0);
});

test("sans modèle : « Voir tous les modèles » ouvre Modèles", async ({
  page,
}) => {
  await page.goto("/?premiermodele");
  await page.getByRole("button", { name: "Voir tous les modèles" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Modèles" }),
  ).toBeVisible();
});
