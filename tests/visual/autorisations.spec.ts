import { expect, test } from "@playwright/test";
import { attendreStable, commandesSansFixture } from "./outils";

const DOSSIER = "test-results/captures";
const TITRE = { level: 1, name: "Autoriser klythi" } as const;

test("macOS 27.3 : le guide précède les réglages et le micro suffit pour continuer", async ({
  page,
}) => {
  await page.goto(
    "/?priseenmain&plateforme=macos&versionMac=27.3&autorisations=manquantes&collage=manuel",
  );
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.getByRole("group", { name: "Micro" }).getByRole("button").click();
  const paste = page.getByRole("group", { name: "Collage automatique" });
  const choose = paste.getByRole("button", { name: "Choisir les apps…" });
  await expect(page.getByRole("button", { name: "Continuer" })).toBeEnabled();
  await expect(paste).toContainText("⌘V");
  await choose.click();
  const guide = page.getByRole("dialog", {
    name: "Coller dans les apps de votre choix",
  });
  await expect(guide).toContainText("Choisir des apps");
  await expect(guide).toContainText("Demander d’abord");
  await expect(guide).toContainText("disque");
  await page.keyboard.press("Escape");
  await expect(choose).toBeFocused();
  await page.keyboard.press("Enter");
  await guide.getByRole("button", { name: "Ouvrir Réglages Système" }).click();
  await guide.getByRole("button", { name: "Fermer" }).click();
  await expect(choose).toBeFocused();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(
    page.getByRole("heading", { name: "Choisissez qui vous écoute" }),
  ).toBeVisible();
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("macOS 27.10 : gérer les apps depuis Réglages même après accord", async ({
  page,
}) => {
  await page.goto("/?plateforme=macos&versionMac=27.10.1&langue=en");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const manage = page
    .getByRole("group", { name: "Automatic paste" })
    .getByRole("button", { name: "Manage apps…" });
  await manage.click();
  const guide = page.getByRole("dialog");
  await expect(guide).toContainText("System & App Protection Override");
  await expect(guide).toContainText("Choose Apps");
  await expect(guide).toContainText("Ask First");
  await expect(guide).toContainText("add it again");
  await page.keyboard.press("Escape");
  await expect(manage).toBeFocused();
});

test("macOS 27.3 : un échec d’ouverture laisse le guide et la copie manuelle disponibles", async ({
  page,
}) => {
  await page.goto(
    "/?plateforme=macos&versionMac=27.3.1&autorisations=manquantes&collage=erreur",
  );
  await page.getByRole("group", { name: "Micro" }).getByRole("button").click();
  await page.getByRole("button", { name: "Choisir les apps…" }).click();
  const guide = page.getByRole("dialog");
  await guide.getByRole("button", { name: "Ouvrir Réglages Système" }).click();
  await expect(guide.getByRole("alert")).toContainText(
    "La demande n’a pas abouti",
  );
  await expect(guide.getByRole("status")).toContainText("⌘V");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Continuer" })).toBeEnabled();
});

test("macOS 28 : revenir des réglages après accord conserve le guide et le focus", async ({
  page,
}) => {
  await page.goto(
    "/?plateforme=macos&versionMac=28.0&autorisations=manquantes",
  );
  await page.getByRole("group", { name: "Micro" }).getByRole("button").click();
  await page.getByRole("button", { name: "Choisir les apps…" }).click();
  const guide = page.getByRole("dialog");
  await expect(guide.getByRole("status")).toContainText("⌘V");
  await guide.getByRole("button", { name: "Ouvrir Réglages Système" }).click();
  await expect(guide.getByRole("status")).toContainText("apps autorisées");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Gérer les apps…" }),
  ).toBeFocused();
});

test("macOS 27.2 : aucune sélection par app", async ({ page }) => {
  await page.goto(
    "/?plateforme=macos&versionMac=27.2.1&autorisations=refusees",
  );
  const paste = page.getByRole("group", { name: "Collage automatique" });
  await expect(paste.getByRole("button", { name: "Autoriser…" })).toBeEnabled();
  await expect(paste).not.toContainText("27.3");
});

test("macOS, premier lancement : autoriser dans l'ordre, puis continuer", async ({
  page,
}) => {
  await page.goto("/?plateforme=macos&autorisations=manquantes");
  await expect(page.getByRole("heading", TITRE)).toBeVisible();
  await attendreStable(page);
  await page.screenshot({ path: `${DOSSIER}/macos-autorisations.png` });

  const continuer = page.getByRole("button", { name: "Continuer" });
  await expect(continuer).toBeDisabled();

  // The microphone first: the paste waits its turn, and is optional.
  const accessibilite = page.getByRole("group", {
    name: "Collage automatique",
  });
  await expect(accessibilite.getByRole("button")).toBeDisabled();
  await page
    .getByRole("group", { name: "Micro" })
    .getByRole("button", { name: "Autoriser…" })
    .click();
  await expect(
    page.getByRole("group", { name: "Micro" }).getByText("Autorisé"),
  ).toBeVisible();

  await expect(continuer).toBeEnabled();
  await expect(accessibilite).toContainText("vous le collez avec ⌘V");
  await accessibilite.getByRole("button", { name: "Autoriser…" }).click();
  await expect(accessibilite.getByText("Autorisé")).toBeVisible();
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
  await attendreStable(page);
  await page.screenshot({
    path: `${DOSSIER}/macos-autorisations-refusees.png`,
  });

  await page.getByRole("button", { name: "Passer" }).click();
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();

  // Let through, the app keeps saying what is missing, and where to grant it.
  const bandeau = page.getByRole("alert").filter({
    hasText: "macOS ne laisse pas Klythi utiliser le micro",
  });
  await expect(bandeau).toBeVisible();
  await bandeau.getByRole("button", { name: "Voir les autorisations" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Réglages" }),
  ).toBeVisible();
  // The Mac's own permissions, read live: never the Windows check.
  await expect(
    page.getByRole("group", { name: "Collage automatique" }),
  ).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Micro" }).getByText("Refusé.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Windows doit laisser", { exact: false }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Avancé/ })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Vérifier les autorisations…" }),
  ).toHaveCount(0);
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("macOS, tout est accordé : l'app s'ouvre directement", async ({
  page,
}) => {
  await page.goto("/?plateforme=macos");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  await expect(page.getByRole("heading", TITRE)).toHaveCount(0);
  await expect(
    page.getByText("macOS ne laisse pas Klythi utiliser le micro", {
      exact: false,
    }),
  ).toHaveCount(0);
});

test("Windows : jamais d'écran d'autorisations", async ({ page }) => {
  await page.goto("/?autorisations=manquantes");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  await expect(page.getByRole("heading", TITRE)).toHaveCount(0);
});

test("sans modèle de transcription : l'étape qui en propose un", async ({
  page,
}) => {
  await page.goto("/?premiermodele");
  await expect(
    page.getByRole("heading", { name: "Un modèle pour transcrire" }),
  ).toBeVisible();
  await expect(page.getByText("Conseillé")).toBeVisible();
  const continuer = page.getByRole("button", { name: "Continuer" });
  await expect(continuer).toBeDisabled();
  await expect(page.getByRole("button", { name: "Passer" })).toBeVisible();
  await page.screenshot({ path: "test-results/captures/premier-modele.png" });
  await page.getByRole("radio", { name: /Précis et rapide/ }).check();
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
