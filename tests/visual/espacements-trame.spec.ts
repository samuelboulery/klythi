import { expect, test } from "@playwright/test";
import { allerA, ouvrirCoquille } from "./outils";

test("la recherche garde son contour entier au bord de la liste", async ({
  page,
}) => {
  await ouvrirCoquille(page, "macos");
  const field = page.getByRole("searchbox");
  await field.focus();
  const space = await field.evaluate((input) => {
    const box = input.parentElement!;
    const style = getComputedStyle(box);
    const ring =
      parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
    const rect = box.getBoundingClientRect();
    let top = 0;
    for (
      let ancestor = box.parentElement;
      ancestor;
      ancestor = ancestor.parentElement
    ) {
      if (getComputedStyle(ancestor).overflowY !== "visible")
        top = Math.max(top, ancestor.getBoundingClientRect().top);
    }
    return { ring, available: rect.top - top };
  });
  expect(space.ring).toBeGreaterThanOrEqual(2);
  expect(space.available).toBeGreaterThanOrEqual(space.ring);
});

test("les filtres de transcription partagent les bords des commandes", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Transcriptions");
  const filter = page.getByRole("button", { name: "Favoris", exact: true });
  const group = filter.locator("..");
  const picker = page.locator("main select:visible").first();
  const field = page.getByRole("searchbox").locator("..");
  const button = page.getByRole("button", { name: /^Réunion en plusieurs/ });
  const edge = await button.evaluate(
    (el) => getComputedStyle(el).borderTopColor,
  );
  for (const control of [group, picker, field]) {
    await expect(control).toHaveCSS("border-top-color", edge);
    await expect(control).toHaveCSS("border-radius", "8px");
  }
  await expect(filter).toHaveCSS("border-radius", "4px");
  expect(
    await picker.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft)),
  ).toBeGreaterThanOrEqual(12);
});

test("les emplacements des icônes de pack et du conseil du modèle utilisé sont explicites", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: /^Packs/ }).click();
  await expect(
    page
      .getByRole("button", { name: "Importer un pack" })
      .locator('svg[data-icone="square.and.arrow.up"]'),
  ).toBeVisible();
  await allerA(page, "Modèles");
  const name = page.getByText("Canary 1B v2", { exact: true }).first();
  const note = page.getByText(
    "Pour le supprimer, utilisez d’abord un autre modèle.",
  );
  await expect(note.locator('svg[data-icone="info"]')).toBeVisible();
  expect((await note.boundingBox())!.x).toBe((await name.boundingBox())!.x);
});

test("la prise en main ne répète pas le nom de l’étape ni le dernier séparateur", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.locator("main").getByText("Bienvenue", { exact: true }),
  ).toHaveCount(0);
  await expect(page.locator("main footer")).toHaveCSS(
    "border-top-width",
    "0px",
  );
  await page.getByRole("button", { name: /Par défaut, tout reste/ }).click();
  const audio = page.getByRole("group", { name: "Le son de l’ordinateur" });
  await expect(audio.locator("..")).toHaveCSS("border-bottom-width", "0px");
  await expect(page.locator("main select")).toHaveCSS("padding-left", "12px");
});

test("les actions de transcription laissent toujours le titre lisible", async ({
  page,
}) => {
  await ouvrirCoquille(page, "macos", "porcelaine");
  await allerA(page, "Transcriptions");
  for (const width of [1040, 940, 820, 720, 640, 520]) {
    await page.setViewportSize({ width, height: 700 });
    const title = await page.getByRole("heading", { level: 1 }).boundingBox();
    const action = await page
      .getByRole("button", { name: /^Réunion en plusieurs/ })
      .boundingBox();
    expect(
      action!.x >= title!.x + title!.width ||
        action!.y >= title!.y + title!.height,
    ).toBeTruthy();
    expect(
      await page
        .getByRole("heading", { level: 1 })
        .evaluate((el) => el.clientWidth >= el.scrollWidth),
    ).toBe(true);
  }
});
