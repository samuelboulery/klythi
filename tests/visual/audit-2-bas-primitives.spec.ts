import { expect, test, type Page } from "@playwright/test";
import {
  allerA,
  attendreStable,
  ouvrirCoquille,
  ouvrirGalerie,
} from "./outils";

// UX/UI audit, low points of the primitives and tokens (A11Y-08, -11, -12,
// -16, DS-13, DS-17, HV-17, HV-18).

/** Heading levels of the page, in reading order. */
const niveaux = (page: Page, racine = "main") =>
  page
    .locator(racine)
    .first()
    .evaluate((base) =>
      Array.from(base.querySelectorAll("h1, h2, h3, h4"))
        .filter((h) => h.getBoundingClientRect().height > 0)
        .map((h) => Number(h.tagName[1])),
    );

const sansSaut = (liste: number[]) =>
  liste.every((n, i) => i === 0 || n <= liste[i - 1] + 1);

test("titres : les groupes des réglages sont sous leur section", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await expect(
    page.getByRole("heading", { level: 2, name: "Dictée", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      level: 3,
      name: "Voix et langue",
      exact: true,
    }),
  ).toBeVisible();
  const liste = await niveaux(page);
  expect(liste).toContain(3);
  expect(sansSaut(liste), liste.join(" ")).toBe(true);
});

test("titres : sans saut dans les packs, h3 dans un dialogue", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: /^Packs/ }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Sur klythi.app" }),
  ).toBeVisible();
  const liste = await niveaux(page);
  expect(sansSaut(liste), liste.join(" ")).toBe(true);

  await allerA(page, "Réunions");
  await page
    .getByRole("button", { name: /^Enregistrer/ })
    .first()
    .click();
  const dialogue = page.getByRole("dialog");
  await expect(
    dialogue.getByRole("heading", { level: 3, name: "Source" }),
  ).toBeVisible();
});

test("onglets : le panneau et son onglet se désignent", async ({ page }) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  for (const nom of [/^Termes/, /^Packs/, /^Remplacements/]) {
    const onglet = page.getByRole("tab", { name: nom });
    await onglet.click();
    const panneau = page.getByRole("tabpanel", { name: nom });
    await expect(panneau).toBeVisible();
    await expect(onglet).toHaveAttribute(
      "aria-controls",
      (await panneau.getAttribute("id")) ?? "",
    );
  }
});

test("filtre des transcriptions : des boutons, pas des onglets", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Transcriptions");
  await expect(page.getByRole("tab")).toHaveCount(0);
  const favoris = page.getByRole("button", { name: "Favoris", exact: true });
  await expect(favoris).toHaveAttribute("aria-pressed", "false");
  await favoris.click();
  await expect(favoris).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Tout", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("rangée : le libellé nomme, l'aide décrit, un clic sur le texte règle", async ({
  page,
}) => {
  await ouvrirGalerie(page);
  const son = page.getByRole("switch", {
    name: "Son de début et de fin",
    exact: true,
  });
  await expect(son).toHaveAccessibleDescription(
    "Un son court quand la dictée commence.",
  );
  await expect(son).toBeChecked();
  await page.getByText("Un son court quand la dictée commence.").click();
  await expect(son).not.toBeChecked();
  const langue = page.getByRole("combobox", { name: "Langue de la dictée" });
  await expect(langue).not.toHaveAttribute("aria-describedby");
});

test("couleurs forcées : pouce de l'interrupteur et jauge visibles", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await ouvrirGalerie(page);
  const couleurs = await page.getByRole("switch").evaluateAll((liste) =>
    liste.map((el) => {
      const pouce = el.firstElementChild?.firstElementChild as HTMLElement;
      const piste = el.firstElementChild as HTMLElement;
      return [
        getComputedStyle(pouce).backgroundColor,
        getComputedStyle(piste).backgroundColor,
        getComputedStyle(el).backgroundColor,
      ];
    }),
  );
  expect(couleurs.length).toBeGreaterThan(1);
  for (const [pouce, piste, bouton] of couleurs) {
    expect(pouce).not.toBe(piste);
    expect(pouce).not.toBe(bouton);
  }
});

for (const [plateforme, taille, interligne, hauteur] of [
  ["windows", "14px", "20px", 44],
  ["macos", "14px", "20px", 44],
] as const) {
  test(`échelle (${plateforme}) : corps par défaut et marges sur la grille`, async ({
    page,
  }) => {
    await ouvrirCoquille(page, plateforme);
    const racine = page.locator("html");
    await expect(racine).toHaveCSS("font-size", taille);
    await expect(racine).toHaveCSS("line-height", interligne);
    await allerA(page, "Réglages");
    const marges = await page
      .locator("main input, main select, nav button")
      .evaluateAll((els) =>
        els
          .filter((el) => el.getBoundingClientRect().height > 0)
          .map((el) => parseFloat(getComputedStyle(el).paddingLeft)),
      );
    expect(marges.length).toBeGreaterThan(5);
    expect(marges.filter((m) => m % 4 !== 0 && m !== 6)).toEqual([]);
    const select = page.locator("main select:visible").first();
    expect((await select.boundingBox())?.height).toBe(hauteur);
  });
}

test("listes : aucun choix coupé, quelle que soit la marge", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await attendreStable(page);
  const coupes = await page
    .locator("main select:visible")
    .evaluateAll((els) =>
      (els as HTMLSelectElement[])
        .filter((s) => s.offsetWidth < 320 && s.scrollWidth > s.clientWidth)
        .map((s) => s.selectedOptions[0]?.text),
    );
  expect(coupes).toEqual([]);
});

test("barre de titre Windows : trois glyphes de même taille et même trait", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const mesures = await page
    .locator('[data-coquille="barre-titre"] button svg')
    .evaluateAll((svgs) =>
      (svgs as SVGSVGElement[]).map((svg) => {
        const echelle = svg.getBoundingClientRect().width / 24;
        return {
          largeur: svg.getBBox().width * echelle,
          trait: parseFloat(getComputedStyle(svg).strokeWidth) * echelle,
        };
      }),
    );
  expect(mesures).toHaveLength(3);
  for (const { largeur, trait } of mesures) {
    expect(largeur).toBeGreaterThan(9.5);
    expect(largeur).toBeLessThan(10.5);
    expect(trait).toBeCloseTo(1, 1);
  }
});

test("couleurs forcées : les barres du micro se voient dans la bulle", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 424, height: 320 });
  await page.goto("/src/overlay/index.html");
  const jauge = page.locator('[data-hud="jauge"]');
  await expect(jauge).toBeVisible();
  const { barres, fond } = await jauge.evaluate((el) => {
    const sonde = document.createElement("i");
    sonde.style.color = "Canvas";
    document.body.append(sonde);
    const canvas = getComputedStyle(sonde).color;
    sonde.remove();
    return {
      fond: canvas,
      barres: Array.from(el.children).map(
        (b) => getComputedStyle(b).backgroundColor,
      ),
    };
  });
  expect(barres.length).toBeGreaterThan(3);
  expect(barres).not.toContain(fond);
  await page.screenshot({
    path: "test-results/captures/hud-couleurs-forcees.png",
  });
});

test("carnet : le champ a le bord des champs et rien ne déborde", async ({
  page,
}) => {
  await page.setViewportSize({ width: 372, height: 480 });
  await page.goto("/?fenetre=carnet&theme=brume");
  const champ = page.getByRole("textbox", { name: "Note" });
  await expect(champ).toBeVisible();
  await expect(champ).toHaveCSS("border-top-width", "1px");
  await expect(champ).toHaveCSS("font-size", "12px");
  await expect(page.getByRole("tabpanel", { name: "En direct" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await attendreStable(page);
  await page.screenshot({ path: "test-results/captures/carnet-brume.png" });
});
