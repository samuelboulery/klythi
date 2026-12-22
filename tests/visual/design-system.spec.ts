import { expect, test } from "@playwright/test";
import { allerA, attendreStable, ouvrirCoquille } from "./outils";

// UX/UI audit, lot J: the one exclusive choice (DS-04), the text roles
// (DS-06), the named motion (DS-08) and the settings' search words (PE11).

test("choix : un groupe radio au clavier, un seul état choisi", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await page
    .getByRole("navigation", { name: "Sections des réglages" })
    .getByRole("button", { name: /^Langue et apparence/ })
    .click();
  await attendreStable(page);
  const groupe = page.getByRole("radiogroup", { name: "Thème" });
  await expect(groupe).toBeVisible();
  // One tab stop: the chosen theme.
  await expect(groupe.locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
  const obsidienne = page.getByRole("radio", { name: "Trame Nuit" });
  await expect(obsidienne).toBeChecked();
  await obsidienne.focus();
  await page.keyboard.press("ArrowRight");
  const nuit = page.getByRole("radio", { name: "Indigo" });
  await expect(nuit).toBeChecked();
  await expect(nuit).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "nuit");
  await page.keyboard.press("ArrowLeft");
  await expect(obsidienne).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    "obsidienne",
  );
});

test("choix : l'icône d'un mode et le même état choisi partout", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modes");
  await page
    .getByRole("button", { name: /Nettoyage/ })
    .first()
    .click();
  const groupe = page.getByRole("radiogroup", { name: "Icône" });
  await expect(groupe).toBeVisible();
  const choisie = groupe.locator('[role="radio"][aria-checked="true"]');
  await expect(choisie).toHaveCount(1);
  const valeur = await groupe
    .locator('[role="radio"][aria-checked="false"]')
    .first()
    .getAttribute("data-valeur");
  const suivante = groupe.locator(`[role="radio"][data-valeur="${valeur}"]`);
  await suivante.click();
  await expect(suivante).toHaveAttribute("aria-checked", "true");
  // The chosen look is the accent edge, in every shape.
  const accent = await page.evaluate(() => {
    const s = document.createElement("span");
    s.className = "border border-accent-obsidienne";
    document.body.append(s);
    const c = getComputedStyle(s).borderTopColor;
    s.remove();
    return c;
  });
  // Even reduced motion keeps a 1 ms transition for transitionend.
  // Check its final color after the browser has painted the new state.
  await expect(suivante).toHaveCSS("border-top-color", accent);
  await expect(suivante).toHaveAttribute("aria-checked", "true");
});

test("réglages : la recherche connaît les mots courants", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  const champ = page
    .getByRole("searchbox")
    .or(page.getByRole("textbox", { name: /Chercher|Rechercher/ }))
    .first();
  const sommaire = page.getByRole("navigation", {
    name: "Sections des réglages",
  });
  for (const [mot, section] of [
    ["sombre", /^Langue et apparence/],
    ["coller", /^Texte/],
    ["mise à jour", /^À propos/],
    ["démarrage", /^Dictée/],
  ] as const) {
    await champ.fill(mot);
    await expect(sommaire.getByRole("button", { name: section })).toBeVisible();
    await expect(page.getByText("Aucun réglage trouvé.")).toHaveCount(0);
  }
  await champ.fill("raccourci");
  await expect(
    sommaire.getByRole("button", { name: /^Raccourcis.*Dicter/ }),
  ).toBeVisible();
});

test("design system : interlignes et mouvements nommés", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  // The page's subtitle takes text-chapeau: 14 on 21 under Windows.
  const chapeau = page.locator("[data-entete-page] p").first();
  await expect(chapeau).toHaveCSS("font-size", "14px");
  await expect(chapeau).toHaveCSS("line-height", "21px");
});

test("Trame conserve les douze identifiants, les trois polices et un seul signe visible", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const mark = page.locator(
    '[data-coquille="barre-laterale"] svg[viewBox="0 0 32 32"]:visible',
  );
  await expect(mark).toHaveCount(1);
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts)
      .filter((f) => f.status === "loaded")
      .map((f) => f.family.replaceAll('"', ""));
  });
  expect(fonts).toEqual(
    expect.arrayContaining(["Geist", "Schibsted Grotesk", "IBM Plex Mono"]),
  );
  await allerA(page, "Réglages");
  const themes = page
    .getByRole("radiogroup", { name: "Thème" })
    .getByRole("radio");
  await expect(themes).toHaveCount(13);
  const expected = [
    "systeme",
    "obsidienne",
    "nuit",
    "ardoise",
    "aubergine",
    "lagune",
    "porcelaine",
    "sauge",
    "glycine",
    "lin",
    "brume",
    "contraste-sombre",
    "contraste-clair",
  ];
  expect(
    await themes.evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-valeur")),
    ),
  ).toEqual(expected);
  for (const id of expected.slice(1)) {
    await page.locator('[role="radio"][data-valeur="' + id + '"]').click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", id);
  }
  await page.setViewportSize({ width: 520, height: 350 });
  await expect(mark).toHaveCount(1);
});

test("le grain de la dernière dictée reprend l’encre des douze thèmes", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const corner = page.locator(".grain-trame").first();
  await expect(corner).toBeVisible();
  const colors = await corner.evaluate(async (el) => {
    const html = document.documentElement;
    const themes = [
      "porcelaine",
      "sauge",
      "glycine",
      "lin",
      "brume",
      "obsidienne",
      "nuit",
      "ardoise",
      "aubergine",
      "lagune",
      "contraste-sombre",
      "contraste-clair",
    ];
    const original = html.dataset.theme;
    const values = [];
    for (const theme of themes) {
      html.dataset.theme = theme;
      // Flush the style change, then wait for the theme transition on the pseudo-element.
      void el.offsetWidth;
      await Promise.all(
        el
          .getAnimations({ subtree: true })
          .filter((a) => a instanceof CSSTransition)
          .map((a) => a.finished),
      );
      const ink = getComputedStyle(el, "::before");
      const ref = document.createElement("span");
      ref.style.color = "var(--color-accent-obsidienne)";
      el.append(ref);
      const value = {
        color: ink.backgroundColor,
        accent: getComputedStyle(ref).color,
        mask: ink.maskMode,
        image: ink.backgroundImage,
      };
      ref.remove();
      values.push(value);
    }
    if (original) html.dataset.theme = original;
    return values;
  });
  for (const value of colors) {
    expect(value.color).toEqual(value.accent);
    expect(value.image).toBe("none");
    expect(value.mask).toContain("luminance");
  }
  expect(new Set(colors.map((v) => v.color)).size).toBe(12);
});
