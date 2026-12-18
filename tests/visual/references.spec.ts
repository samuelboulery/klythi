import { expect, test } from "@playwright/test";
import { allerA, figerRendu, ouvrirCoquille, RUBRIQUES } from "./outils";

// Each section, on both systems, compared with its reference image in
// tests/references/. A change that moves a screen fails here; when the change
// is wanted, `sh scripts/references.sh --ecrire` rewrites the images (in
// Playwright's pinned Docker image, the only place they render the same), to be looked at
// in the diff before committing. The captures of ecrans.spec.ts stay for the
// eye, next to the Mac app.

// The hours shown depend on the zone: the same everywhere, the CI's included.
test.use({ timezoneId: "Europe/Paris" });

for (const plateforme of ["windows", "macos"] as const) {
  for (const { id, nom } of RUBRIQUES) {
    test(`référence ${id} (${plateforme})`, async ({ page }) => {
      await figerRendu(page);
      await ouvrirCoquille(page, plateforme);
      await allerA(page, nom);
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`${plateforme}-${id}.png`);
    });
  }
}
