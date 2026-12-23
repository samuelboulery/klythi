import { expect, test } from "@playwright/test";
import { verifierDA, DOSSIER } from "./da-f4";
import { allerA, commandesSansFixture, ouvrirCoquille } from "./outils";

// Models screen (Mac: ModeleTexte.swift, MoteurLocal.swift, Locuteurs.swift).

test("modèles : état initial et règles de la DA", async ({ page }) => {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  for (const name of ["Canary 1B v2", "Parakeet Ultra"]) {
    const title = page.getByText(name, { exact: true });
    const tile = title
      .locator("../../..")
      .locator(':scope > [aria-hidden="true"]');
    await expect(tile).toBeVisible();
    expect((await tile.boundingBox())?.y).toBe((await title.boundingBox())?.y);
  }
  await page.screenshot({ path: `${DOSSIER}/modeles.png` });
  await page.screenshot({
    path: `${DOSSIER}/modeles-entier.png`,
    fullPage: true,
  });
  await verifierDA(page, "main");
  expect(erreurs).toEqual([]);
});

test("modèles : un modèle anglais seul n'est pas recommandé quand la langue est le français", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await page.getByRole("button", { name: /^Afficher les \d+ autres/ }).click();
  const anglais = page.getByText("Parakeet Unified English 0.6B");
  await expect(anglais).toBeVisible();
  await expect(anglais.locator("../..")).not.toContainText("Conseillé");
  // The French one is, alone, with its use, and says its measurements in
  // French.
  // The recommendation and the usage stay together on the facts line.
  const ultra = page
    .getByText("Parakeet Ultra", { exact: true })
    .locator("../..");
  await expect(
    ultra.getByText(/^Conseillé · Précis et rapide ·/),
  ).toBeVisible();
  await expect(ultra).toContainText("Précis et rapide");
  await expect(page.getByText(/^Conseillé/)).toHaveCount(1);
  await expect(ultra).toContainText("1 mot sur 21 à reprendre");
});

test("modèles : les mesures dans la langue dictée, pas celle de l'interface", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  const ultra = page
    .getByText("Parakeet Ultra", { exact: true })
    .locator("../..");
  await expect(ultra).toContainText("1 mot sur 21 à reprendre");
  // Dictation in English, interface in French: its English error rate.
  await page.evaluate(() =>
    (
      window as unknown as {
        __TAURI_INTERNALS__: {
          invoke: (c: string, a: object) => Promise<unknown>;
        };
      }
    ).__TAURI_INTERNALS__.invoke("change_selected_language_setting", {
      language: "en",
    }),
  );
  await expect(ultra).toContainText("1 mot sur 23 à reprendre");
});

test("modèles : téléchargement d'un modèle de transcription, de la progression à la fin", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await page
    .getByRole("button", { name: "Télécharger Canary 180M Flash" })
    .click();
  await page.evaluate(() =>
    window.klythiMock?.emit("model-download-progress", {
      model_id: "canary-180m-flash",
      downloaded: 120_000_000,
      total: 300_000_000,
      percentage: 40,
      bytes_per_sec: 4_000_000,
    }),
  );
  await expect(
    page.getByRole("progressbar", { name: /Canary 180M Flash/ }),
  ).toHaveAttribute("aria-valuenow", "40");
  await expect(
    page.getByRole("button", { name: "Annuler" }).first(),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/modeles-telechargement.png` });
  await page.evaluate(() =>
    window.klythiMock?.emit("model-download-complete", "canary-180m-flash"),
  );
  await expect(page.getByRole("button", { name: "Utiliser" })).toHaveCount(1);
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("modèles : modèle de texte, progression et serveur", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await page.getByRole("tab", { name: "Texte et IA" }).click();
  await page
    .getByRole("button", { name: "Télécharger Qwen3 1,7B" })
    .first()
    .isVisible()
    .catch(() => undefined);
  await page
    .getByRole("combobox", { name: "Modèle", exact: true })
    .selectOption("Qwen3-1.7B-Q4_K_M.gguf");
  await page.getByRole("button", { name: "Télécharger Qwen3 1,7B" }).click();
  await page.evaluate(() =>
    window.klythiMock?.emit("model-download", {
      family: "text",
      model_id: "Qwen3-1.7B-Q4_K_M.gguf",
      status: {
        state: "downloading",
        downloaded_bytes: 440_000_000,
        total_bytes: 1_100_000_000,
      },
    }),
  );
  await expect(
    page.getByRole("progressbar", { name: /Qwen3/ }),
  ).toHaveAttribute("aria-valuenow", "40");
  await page.evaluate(() =>
    window.klythiMock?.emit("text-server-state", {
      state: "running",
      model: "Qwen3 1,7B",
    }),
  );
  await expect(page.getByText("En marche")).toBeVisible();
  await page.screenshot({
    path: `${DOSSIER}/modeles-texte-telechargement.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Essayer" }).click();
  await expect(page.getByText(/Bonjour\. \(840\sms\)/)).toBeVisible();
  await page.screenshot({
    path: `${DOSSIER}/modeles-texte-essai.png`,
    fullPage: true,
  });
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("modèles : Ollama, adresse distante signalée", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await page.getByRole("tab", { name: "Texte et IA" }).click();
  await page
    .getByRole("combobox", { name: "Modèle de texte" })
    .selectOption("ollama");
  await expect(
    page.getByRole("combobox", { name: "Modèle", exact: true }),
  ).toBeVisible();
  const adresse = page.getByRole("textbox", { name: "Adresse" });
  await adresse.fill("http://serveur.exemple.net:11434");
  await adresse.blur();
  await expect(page.getByText(/n’est pas sur cet ordinateur/)).toBeVisible();
  await page.screenshot({
    path: `${DOSSIER}/modeles-ollama.png`,
    fullPage: true,
  });
  await verifierDA(page, "main");
});

test("modèles : voix des réunions, téléchargement", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await page.getByRole("tab", { name: "Voix" }).click();
  await page
    .getByRole("button", { name: "Télécharger les modèles de voix" })
    .click();
  await page.evaluate(() =>
    window.klythiMock?.emit("model-download", {
      family: "voice",
      model_id: "model.onnx",
      status: {
        state: "downloading",
        downloaded_bytes: 3_000_000,
        total_bytes: 5_992_913,
      },
    }),
  );
  await expect(page.getByRole("progressbar", { name: /voix/ })).toBeVisible();
  await page.screenshot({
    path: `${DOSSIER}/modeles-voix-telechargement.png`,
    fullPage: true,
  });
  await page.evaluate(() =>
    window.klythiMock?.emit("model-download", {
      family: "voice",
      model_id: "model.onnx",
      status: { state: "failed", message: "connection reset" },
    }),
  );
  await expect(
    page.getByRole("alert").filter({ hasText: "connection reset" }),
  ).toBeVisible();
  await page.screenshot({
    path: `${DOSSIER}/modeles-voix-echec.png`,
    fullPage: true,
  });
});

test("modèles : une lecture qui échoue est dite, pas avalée", async ({
  page,
}) => {
  await page.goto("/?echec=modeles");
  await page.getByRole("button", { name: "Modèles", exact: true }).click();
  await page.getByRole("tab", { name: "Texte et IA" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Un fichier n’a pas pu être lu ou écrit" })
      .first(),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/modeles-erreur.png` });
});

test("modèles sur le Mac simulé", async ({ page }) => {
  await ouvrirCoquille(page, "macos");
  await allerA(page, "Modèles");
  await page.screenshot({ path: `${DOSSIER}/modeles-macos.png` });
});

test("modèles : sur le Mac, les modèles de macOS sont proposés", async ({
  page,
}) => {
  await ouvrirCoquille(page, "macos");
  await allerA(page, "Modèles");
  const ligne = page
    .getByText("Reconnaissance vocale de macOS", { exact: true })
    .locator("xpath=ancestor::*[.//button][1]");
  await expect(ligne).toBeVisible();
  await expect(ligne.getByText(/Intégrée à macOS/)).toBeVisible();
  await expect(ligne.getByRole("button", { name: "Utiliser" })).toBeVisible();
  await expect(ligne.getByRole("button", { name: /^Supprimer/ })).toHaveCount(
    0,
  );

  await page.getByRole("tab", { name: "Texte et IA" }).click();
  await page
    .getByRole("combobox", { name: "Modèle de texte" })
    .selectOption("apple");
  await expect(
    page.getByText(/Le modèle d’Apple, intégré à macOS 26/),
  ).toBeVisible();
  await page.screenshot({ path: `${DOSSIER}/modeles-macos.png` });
  await page
    .getByRole("combobox", { name: "Modèle de texte" })
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${DOSSIER}/modeles-macos-apple.png` });
  await verifierDA(page, "main");
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("modèles : sous Windows, rien de macOS", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await expect(page.getByText("Reconnaissance vocale de macOS")).toHaveCount(0);
  await page.getByRole("tab", { name: "Texte et IA" }).click();
  await expect(
    page
      .getByRole("combobox", { name: "Modèle de texte" })
      .locator("option[value=apple]"),
  ).toHaveCount(0);
});

test("modèles : le stockage totalise les téléchargements terminés et les onglets gardent leur sélection", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  const storage = page.getByRole("region", {
    name: "Espace estimé des modèles installés",
  });
  await expect(storage).toContainText("4,2 Go");
  await expect(storage.getByRole("listitem")).toHaveText([
    "Transcription · 1,1 Go",
    "Texte et IA · 3,1 Go",
    "Voix · 0 o",
  ]);
  const selected = page.getByRole("tab", { selected: true });
  const panel = page.getByRole("tabpanel");
  await selected.focus();
  await page.keyboard.press("ArrowRight");
  await expect(panel).toHaveAccessibleName("Texte et IA");
  const source = page.getByRole("combobox", { name: "Modèle de texte" });
  await source.selectOption("ollama");
  await selected.focus();
  await page.keyboard.press("End");
  await expect(panel).toHaveAccessibleName("Voix");
  await expect(source).toBeHidden();
  await page.keyboard.press("ArrowLeft");
  await expect(source).toHaveValue("ollama");
  await expect(selected).toBeFocused();
  await page.keyboard.press("Home");
  await expect(panel).toHaveAccessibleName("Transcription");
});
