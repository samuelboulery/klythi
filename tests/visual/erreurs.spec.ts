import { expect, test, type Page } from "@playwright/test";
import { allerA, ouvrirCoquille } from "./outils";

// Failures said in the app's words and with a way out (audit UX/UI, lot B:
// ET1, ET2, ET4, ET7, ET8, ET11, ET13). Rust's English is never in a French
// sentence: it waits folded under "Détails techniques".

const emettre = (page: Page, evenement: string, charge: unknown) =>
  page.evaluate(([e, c]) => window.klythiMock?.emit(e as string, c), [
    evenement,
    charge,
  ] as const);

test("file d'attente : un fichier en échec se relance", async ({ page }) => {
  await page.goto("/?transcriptions=file");
  await allerA(page, "Transcriptions");
  const bruit = page
    .getByText("bruit.ogg", { exact: true })
    .locator("xpath=ancestor::div[2]");
  await bruit.getByRole("button", { name: "Réessayer" }).click();
  await expect(bruit).toContainText("En attente");
  await expect(bruit.getByText("Fichier illisible")).toHaveCount(0);
});

test("modèles : le modèle utilisé qui n'a pas pu se charger le dit, avec Réessayer", async ({
  page,
}) => {
  await page.goto("/?moteur=echec");
  await allerA(page, "Modèles");
  const alerte = page
    .getByRole("alert")
    .filter({ hasText: "n’a pas pu se charger" });
  await expect(alerte).toContainText("Canary 1B v2 n’a pas pu se charger");
  await expect(alerte.getByText("Failed to load the model file")).toBeHidden();
  await expect(page.getByText("Utilisé", { exact: true })).toBeVisible();
  await expect(page.getByText(/^N’a pas pu se charger ·/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Réessayer", exact: true }),
  ).toBeVisible();
});

test("modèles : un téléchargement arrêté est dit une fois, avec le nom et Réessayer", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  const erreur =
    "Download failed from Hugging Face (transfer stalled: no progress for 60s)";
  const id = "whisper-small";
  await emettre(page, "model-download-failed", { model_id: id, error: erreur });
  // The toast: the model's name, what to do, Try again; the English folded.
  const toast = page.locator("div[data-notices]");
  await expect(toast).toContainText(
    "Téléchargement de Whisper Small interrompu",
  );
  await expect(toast).toContainText("Vérifiez la connexion et l’espace disque");
  await expect(toast.getByRole("button", { name: "Réessayer" })).toBeVisible();
  await expect(toast.getByText(erreur)).toBeHidden();
  // The row says it too, first of the list; no banner on top repeats it.
  const ligne = page
    .getByRole("alert")
    .filter({ hasText: "Le téléchargement de" });
  await expect(ligne).toHaveCount(1);
  await expect(ligne).toContainText("Vérifiez la connexion");
});

test("notices : une action de sortie, et le détail brut replié", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const collage = {
    code: "PasteFailed",
    level: "error",
    source: "dictation",
    detail: "SendInput returned 0",
  };
  await emettre(page, "notices-changed", {
    notices: [collage],
    raised: collage,
  });
  const toast = page.locator("div[data-notices]");
  await expect(toast).toContainText("Collage impossible");
  await expect(toast.getByText("SendInput returned 0")).toBeHidden();
  await toast.getByText("Détails techniques").click();
  await expect(toast.getByText("SendInput returned 0")).toBeVisible();
  await toast.getByRole("button", { name: "Ouvrir Dictées" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Dictées" }),
  ).toBeVisible();
});

test("notices : micro refusé ouvre la confidentialité, transcriptions illisibles le dossier", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await emettre(page, "notices-changed", {
    notices: [
      {
        code: "MicPermissionDenied",
        level: "error",
        source: "dictation",
        detail: null,
      },
      {
        code: "LibraryUnreadable",
        level: "warning",
        source: "file",
        detail: "projet-a.json, projet-b.json",
      },
    ],
    raised: null,
  });
  await page.getByRole("button", { name: "2 alertes" }).click();
  const carte = page.locator("div[data-notices]");
  await expect(
    carte.getByRole("button", {
      name: "Ouvrir les réglages de confidentialité",
    }),
  ).toBeVisible();
  // File names are for the user: shown plain, not folded.
  await expect(carte.getByText("projet-a.json, projet-b.json")).toBeVisible();
  await expect(
    carte.getByRole("button", { name: "Afficher le dossier" }),
  ).toBeVisible();
});

test("modèles : pendant la lecture, un chargement et pas un faux état vide", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const LENTS = ["get_available_models", "list_local_text_models"];
    const internals: Record<string, unknown> = {};
    let invoke: ((...a: unknown[]) => Promise<unknown>) | undefined;
    Object.defineProperty(internals, "invoke", {
      configurable: true,
      get: () =>
        invoke &&
        (async (commande: string, ...reste: unknown[]) => {
          if (LENTS.includes(commande))
            await new Promise((fin) => setTimeout(fin, 4000));
          return invoke?.(commande, ...reste);
        }),
      set: (v) => {
        invoke = v;
      },
    });
    // The mock sets `invoke` on this object: kept, and slowed down.
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      get: () => internals,
      set: () => undefined,
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Modèles", exact: true }).click();
  await expect(page.getByText("Lecture des modèles…").first()).toBeVisible();
  await expect(
    page.getByText("Aucun modèle sur cet ordinateur. Téléchargez-en un"),
  ).toHaveCount(0);
  await expect(page.getByText("gemma-4-E2B-it-Q4_0.gguf")).toHaveCount(0);
});
