import { expect, test } from "@playwright/test";
import { allerA, ouvrirCoquille } from "./outils";

// The rest of the audit's UX lots: U8 (the first close says Klythi keeps
// running), U3 (apps named in Toujours/Jamais), U4 (deleted for good).

test("fermeture : la première fois, la fenêtre dit que Klythi reste actif", async ({
  page,
}) => {
  await ouvrirCoquille(page, "macos");
  await page.evaluate(() =>
    window.klythiMock?.emit("close-explanation", { tray: true }),
  );
  const dialogue = page.getByRole("dialog", { name: "Klythi reste actif" });
  await expect(dialogue).toBeVisible();
  await expect(dialogue).toContainText("barre des menus");
  await page.screenshot({
    path: "test-results/captures/fermeture-premiere-fois.png",
  });
  await dialogue.getByRole("button", { name: "Annuler" }).click();
  await expect(dialogue).toBeHidden();

  await page.evaluate(() =>
    window.klythiMock?.emit("close-explanation", { tray: true }),
  );
  await dialogue.getByRole("button", { name: "Fermer la fenêtre" }).click();
  await expect(dialogue).toBeHidden();
});

test("fermeture : sur Windows, l'icône est dans la zone de notification", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await page.evaluate(() =>
    window.klythiMock?.emit("close-explanation", { tray: true }),
  );
  await expect(
    page.getByRole("dialog", { name: "Klythi reste actif" }),
  ).toContainText("zone de notification");
});

test("réglages : Toujours et Jamais montrent le nom des apps", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await page.evaluate(async () => {
    const internals = (
      window as unknown as {
        __TAURI_INTERNALS__: {
          invoke: (c: string) => Promise<Record<string, unknown>>;
        };
      }
    ).__TAURI_INTERNALS__;
    const settings = await internals.invoke("get_klythi_settings");
    const meeting = settings.meeting as Record<string, unknown>;
    await window.klythiMock?.emit("klythi-settings-changed", {
      settings: {
        ...settings,
        meeting: {
          ...meeting,
          always_record_apps: ["ms-teams.exe"],
          never_record_apps: ["zoom.exe"],
          app_names: { "ms-teams.exe": "Microsoft Teams" },
        },
      },
    });
  });
  await page
    .getByRole("navigation", { name: "Sections des réglages" })
    .getByRole("button", { name: /^Réunions/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Retirer Microsoft Teams" }),
  ).toBeVisible();
  await expect(page.getByText("ms-teams.exe")).toHaveCount(0);
  // A rule saved before the names were kept shows its id.
  await expect(
    page.getByRole("button", { name: "Retirer zoom.exe" }),
  ).toBeVisible();
});

test("transcriptions : une transcription de la corbeille se supprime pour de bon", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Transcriptions");
  const ligne = page
    .locator(".group")
    .filter({ hasText: "Mémo vocal du lundi" });
  await ligne.hover();
  await ligne.getByRole("button", { name: /Actions pour/ }).click();
  await page.getByRole("menuitem", { name: "Mettre à la corbeille…" }).click();
  await page.getByRole("button", { name: "Mettre à la corbeille" }).click();
  await page
    .getByRole("button", { name: "Afficher la corbeille (1 élément)" })
    .click();

  await page
    .getByRole("button", {
      name: "Supprimer « Mémo vocal du lundi » définitivement",
    })
    .click();
  const dialogue = page.getByRole("dialog", {
    name: "Supprimer « Mémo vocal du lundi » définitivement ?",
  });
  await expect(dialogue).toBeVisible();
  await page.screenshot({
    path: "test-results/captures/transcriptions-corbeille-supprimer.png",
  });
  await dialogue
    .getByRole("button", { name: "Supprimer définitivement" })
    .click();
  await expect(page.getByRole("button", { name: /la corbeille/ })).toHaveCount(
    0,
  );
  await expect(ligne).toHaveCount(0);
});
