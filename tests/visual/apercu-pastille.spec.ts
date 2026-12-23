import { expect, test } from "@playwright/test";
import { attendreStable } from "./outils";

test("prise en main : l’aperçu reproduit la pastille, sans prendre le focus ni déplacer la fenêtre", async ({
  page,
}) => {
  await page.goto("/?fenetre=pastille");
  await expect(page.locator('[data-fenetre="pastille"]')).toBeVisible();
  await page.evaluate(() =>
    window.klythiMock?.emit("pastille-state", {
      shape: { shape: "proposed", app: { id: "visio", name: "Zoom" } },
      elapsed_secs: 0,
      mic_level: null,
      others_level: 0,
      notebook_open: false,
      collapsed: true,
    }),
  );
  const proposal = page.locator('[data-forme="proposed"]');
  const controls = proposal.locator("button");
  const layout = () =>
    controls.evaluateAll((buttons) =>
      buttons.map((button) => [
        button.getAttribute("aria-label"),
        button.clientWidth,
        button.clientHeight,
      ]),
    );
  await expect(controls).toHaveCount(5);
  await attendreStable(page);
  const nativeLayout = await layout();

  await page.goto("/?invitation&plateforme=macos");
  await page.getByRole("button", { name: "Commencer" }).click();
  for (let i = 0; i < 3; i++)
    await page.getByRole("button", { name: "Continuer", exact: true }).click();

  await expect(proposal).toBeVisible();
  await expect(proposal.locator('[data-icone="mic"]')).toBeVisible();
  await expect(proposal.locator("[data-tauri-drag-region]")).toHaveCount(0);
  await expect(proposal.getByRole("button")).toHaveCount(0);
  await attendreStable(page);
  expect(await layout()).toEqual(nativeLayout);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("switch")).toBeFocused();
  await page.setViewportSize({ width: 320, height: 720 });
  await attendreStable(page);
  const preview = page.locator("main [inert]").filter({ has: proposal });
  expect(await preview.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
