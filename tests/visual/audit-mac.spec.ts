import { expect, test } from "@playwright/test";
import { allerA, figerHorloge, ouvrirCoquille } from "./outils";

// What the tests on a real Mac found (audit of 2026-12-21, points MAC-*).

test("MAC-T-03 : un fichier dans une autre langue le dit et se retranscrit", async ({
  page,
}) => {
  await page.goto("/?transcriptions=file");
  await allerA(page, "Transcriptions");
  await expect(
    page.getByText("Ce fichier semble être dans une autre langue : anglais."),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/captures/mac-t03-autre-langue.png",
  });
  const demande = page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const interne = (
          window as unknown as {
            __TAURI_INTERNALS__: {
              invoke: (c: string, a: unknown) => Promise<unknown>;
            };
          }
        ).__TAURI_INTERNALS__;
        const avant = interne.invoke;
        interne.invoke = (c, a) => {
          if (c === "retry_file_job") resolve(a);
          return avant(c, a);
        };
      }),
  );
  await page.getByRole("button", { name: "Retranscrire (anglais)" }).click();
  expect(await demande).toEqual({ id: "j3", language: "en" });
});

test("MAC-B-02 : l'heure relative de la dernière dictée avance", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-18T10:00:00+01:00") });
  await page.goto("/");
  const avant = await page.getByText(/^il y a /).textContent();
  await page.clock.runFor(5 * 60_000);
  await expect(page.getByText(/^il y a /)).not.toHaveText(avant ?? "");
});

test("MAC-B-03 : aucun modèle sans le français dans les premiers proposés", async ({
  page,
}) => {
  await figerHorloge(page);
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await expect(page.getByText("Parakeet Ultra", { exact: true })).toBeVisible();
  await expect(page.getByText("Parakeet Unified English 0.6B")).toHaveCount(0);
});

test("MAC-T-10 : l'essai du modèle de texte qui échoue le dit sous son bouton", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  await page.getByRole("tab", { name: "Texte et IA" }).click();
  await page.evaluate(() => {
    const interne = (
      window as unknown as {
        __TAURI_INTERNALS__: {
          invoke: (c: string, a: unknown) => Promise<unknown>;
        };
      }
    ).__TAURI_INTERNALS__;
    const avant = interne.invoke;
    interne.invoke = (c, a) =>
      c === "test_text_model"
        ? Promise.reject({ code: "no_text_model", message: "none" })
        : avant(c, a);
  });
  await page.getByRole("button", { name: "Essayer", exact: true }).click();
  const ligne = page
    .getByText("Essayer le modèle", { exact: true })
    .locator("xpath=ancestor::div[3]");
  await expect(ligne.getByText(/Aucun modèle de texte/)).toBeVisible();
  await page.screenshot({
    path: "test-results/captures/mac-t10-essai-sans-modele.png",
    fullPage: true,
  });
});
