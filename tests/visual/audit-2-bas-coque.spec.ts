import { expect, test, type Page } from "@playwright/test";
import {
  allerA,
  commandesSansFixture,
  ouvrirCoquille,
  RUBRIQUES,
} from "./outils";

// The low points of the second audit on the shell, Settings, Modes and
// Vocabulary (UX-A11Y-10, A11Y-15, HV-11, HV-13, HV-14, ET19, MW-11, MW-16,
// MW-17, PE15, PE16, PE21, PE26 to PE28). The getting-started has its own
// file.

const DOSSIER = "test-results/captures/audit-2-bas";

const sommaire = (page: Page) =>
  page.getByRole("navigation", { name: "Sections des réglages" });

test("en-tête : l’action principale à la même place partout (HV-11)", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const places = new Set<string>();
  for (const nom of ["Modes", "Transcriptions", "Réunions", "Vocabulaire"]) {
    await allerA(page, nom);
    const boite = await page
      .locator('[data-entete-page] [data-variante="plein"]')
      .boundingBox();
    if (!boite) throw new Error(`${nom} : pas de bouton plein`);
    places.add(`${boite.x + boite.width} ${boite.y}`);
    await page.screenshot({ path: `${DOSSIER}/entete-${nom}.png` });
  }
  expect([...places]).toHaveLength(1);
  // The reading width stays: a list is no wider than its column.
  await allerA(page, "Réunions");
  const liste = await page
    .getByRole("region")
    .filter({ hasText: "Atelier de cadrage" })
    .first()
    .boundingBox();
  const grille = await page.locator("[data-entete-page]").evaluate((el) => {
    const s = getComputedStyle(el);
    return (
      el.clientWidth -
      parseFloat(s.paddingInlineStart) -
      parseFloat(s.paddingInlineEnd)
    );
  });
  expect(liste?.width).toBeCloseTo(grille, 0);
  await page.setViewportSize({ width: 1680, height: 900 });
  const large = await page
    .getByRole("region")
    .filter({ hasText: "Atelier de cadrage" })
    .first()
    .boundingBox();
  expect(large?.width).toBe(1070);
});

test("titre de la fenêtre : la rubrique, puis l’élément ouvert (A11Y-15)", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  for (const { nom } of RUBRIQUES) {
    await allerA(page, nom);
    await expect(page).toHaveTitle(`${nom}, Klythi`);
  }
  await allerA(page, "Réunions");
  await page
    .getByRole("button", { name: /^\S+(\s[AP]M)? Atelier de cadrage/ })
    .click();
  await expect(page).toHaveTitle("Atelier de cadrage, Klythi");
});

test("barre latérale : l’enregistrement en cours se voit partout (PE15)", async ({
  page,
}) => {
  await page.goto("/?reunions=enregistrement");
  await expect(
    page.getByRole("heading", { level: 1, name: "Dictées" }),
  ).toBeVisible();
  const barre = page.locator('[data-coquille="barre-laterale"]');
  const reunions = barre.getByRole("button", { name: "Réunions", exact: true });
  await expect(barre.getByText("12:34")).toBeVisible();
  await expect(reunions).toHaveAccessibleDescription("Enregistrement en cours");
  await page.screenshot({ path: `${DOSSIER}/enregistrement.png` });
  const etat = {
    recording: {
      title: "Comité de pilotage",
      elapsed_secs: 760,
      tracks: [],
      missing: [],
      paused: true,
    },
    jobs: [],
    revision: 1,
  };
  const emettre = (e: unknown) =>
    page.evaluate((x) => window.klythiMock?.emit("meetings-state", x), e);
  await emettre(etat);
  await expect(barre.getByText("12:40")).toBeVisible();
  await expect(reunions).toHaveAccessibleDescription("Enregistrement en pause");
  // Compact window: the dot alone, still described.
  await page.setViewportSize({ width: 600, height: 700 });
  await expect(barre.getByText("12:40")).toBeHidden();
  await page.screenshot({ path: `${DOSSIER}/enregistrement-compact.png` });
  await emettre({ ...etat, recording: null });
  await expect(reunions).not.toHaveAccessibleDescription(/Enregistrement/);
});

for (const largeur of [896, 1040])
  test(`mode : les icônes en grille, un seul arrêt de tabulation, ${largeur} px (HV-14, A11Y-10)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largeur, height: 700 });
    await ouvrirCoquille(page);
    await allerA(page, "Modes");
    await page.getByRole("button", { name: "Mode Note" }).click();
    const icones = page
      .getByRole("radiogroup", { name: "Icône" })
      .getByRole("radio");
    await expect(icones).toHaveCount(12);
    const boites = await icones.evaluateAll((l) =>
      l.map((e) => e.getBoundingClientRect()).map((r) => [r.x, r.y]),
    );
    expect(new Set(boites.map(([x]) => x)).size, "colonnes").toBe(6);
    expect(new Set(boites.map(([, y]) => y)).size, "lignes").toBe(2);
    expect(
      await icones.evaluateAll(
        (l) => l.filter((e) => (e as HTMLElement).tabIndex === 0).length,
      ),
    ).toBe(1);
    await page.screenshot({ path: `${DOSSIER}/modes-${largeur}.png` });
    await icones.first().click();
    await page.keyboard.press("ArrowRight");
    await expect(icones.nth(1)).toBeChecked();
    await expect(icones.nth(1)).toBeFocused();
  });

test("vocabulaire : pas de compteur à zéro pendant la lecture (ET19)", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  // The answers wait until told to come.
  await page.evaluate(() => {
    const w = window as unknown as {
      __TAURI_INTERNALS__: {
        invoke: (c: string, a?: unknown) => Promise<unknown>;
      };
      repondre: () => void;
    };
    const invoke = w.__TAURI_INTERNALS__.invoke.bind(w.__TAURI_INTERNALS__);
    const attente = new Promise<void>((fin) => (w.repondre = fin));
    w.__TAURI_INTERNALS__.invoke = async (c, a) => {
      if (c === "list_packs" || c === "get_vocabulary") await attente;
      return invoke(c, a);
    };
  });
  await page.getByRole("button", { name: "Vocabulaire", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Termes", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Packs", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Correction juste après/)).toBeVisible();
  await expect(page.getByText(/^0 (terme|\/ 200)/)).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as { repondre: () => void }).repondre(),
  );
  await expect(page.getByRole("tab", { name: "Termes · 6" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Packs · 1" })).toBeVisible();
});

test("vocabulaire : l’en-tête suit l’onglet, le saut de ligne se voit (PE26, PE21)", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  const ajouter = page.getByRole("button", { name: "Ajouter un terme" });
  await expect(ajouter).toBeVisible();
  await page.getByRole("tab", { name: /^Remplacements/ }).click();
  await expect(ajouter).toHaveCount(0);
  await page.getByRole("button", { name: "Ponctuation dictée" }).click();
  const rules = page.locator("main [data-search-result]");
  await expect(rules).toHaveCount(16);
  const valeurs = () =>
    rules.evaluateAll((list) =>
      list.map((row) => row.textContent?.split("Remplacé par ")[1]),
    );
  expect(await valeurs()).toContain("↵");
  expect(await valeurs()).toContain("↵↵");
  expect((await valeurs()).filter((v) => !v)).toEqual([]);
  // A ↵ typed there is kept as a line break.
  await rules.first().click();
  const champ = page.getByRole("textbox", { name: "Texte à insérer" });
  await champ.fill("a↵b");
  await champ.blur();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const w = window as unknown as {
          __TAURI_INTERNALS__: {
            invoke: (
              c: string,
            ) => Promise<{ text_replacements: { to: string }[] }>;
          };
        };
        const s = await w.__TAURI_INTERNALS__.invoke("get_app_settings");
        return s.text_replacements[0]?.to;
      }),
    )
    .toBe("a\nb");
  await page.screenshot({ path: `${DOSSIER}/remplacements.png` });
});

test("vocabulaire : les packs en deux groupes titrés (HV-13)", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: /^Packs/ }).click();
  for (const nom of ["Installés", "Sur klythi.app"])
    await expect(
      page.getByRole("heading", { level: 2, name: nom }),
    ).toBeVisible();
  const description = page.getByText(/^Transaction, gestion et copropriété/);
  await expect(description).toBeVisible();
  expect(
    await description.evaluate((e) => e.scrollHeight <= e.clientHeight),
    "description entière",
  ).toBe(true);
  await page.screenshot({ path: `${DOSSIER}/packs.png` });
});

test("réglages, Windows : tout le sommaire tient à 700 px (MW-16)", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  const nav = sommaire(page);
  // A wider font than this machine's must not wrap a second line.
  await page.addStyleTag({ content: "nav { letter-spacing: 0.08em }" });
  // Just under the height where the second lines come back, and over it.
  for (const height of [700, 805, 806]) {
    await page.setViewportSize({ width: 1040, height });
    // The rows take their new height a frame before the column does: read
    // once the window has drawn at this size, then until it settles.
    await page.waitForFunction((h) => window.innerHeight === h, height);
    await page.evaluate(
      () =>
        new Promise((fait) =>
          requestAnimationFrame(() => requestAnimationFrame(fait)),
        ),
    );
    await expect
      .poll(() => nav.evaluate((e) => e.scrollHeight - e.clientHeight), {
        message: `rien à défiler à ${height} px`,
      })
      .toBeLessThanOrEqual(0);
  }
  await expect(nav.getByText("Langue, micro, autorisations")).toBeVisible();
  await page.setViewportSize({ width: 1040, height: 700 });
  await expect(nav.getByRole("button", { name: /^À propos/ })).toBeInViewport({
    ratio: 1,
  });
  await page.screenshot({ path: `${DOSSIER}/reglages.png` });
});

test("réglages, Windows : le collage dans une seule section (PE27)", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  const texte = page.getByRole("region", { name: "Texte", exact: true });
  const methode = texte.getByRole("combobox", { name: /^Méthode de collage/ });
  await expect(methode).toBeVisible();
  await methode.selectOption({ label: "Frappe directe" });
  await expect(texte.getByText("Attente avant la frappe")).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Avancé" })
      .getByText("Méthode de collage"),
  ).toHaveCount(0);
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("réglages, Mac : pas de méthode de collage, encoche au conditionnel (PE27, MW-17)", async ({
  page,
}) => {
  await ouvrirCoquille(page, "macos");
  await allerA(page, "Réglages");
  await expect(page.getByText("Méthode de collage")).toHaveCount(0);
  const position = page.getByRole("combobox", { name: /pastille/ });
  await position.selectOption({
    label: "En haut, dans l’encoche s’il y en a une",
  });
  await position.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${DOSSIER}/encoche.png` });
});

test("autorisations : l’aide revient une fois l’accès accordé (PE16, MW-11)", async ({
  page,
}) => {
  await page.goto("/?priseenmain&plateforme=macos&autorisations=manquantes");
  await page.getByRole("button", { name: "Commencer" }).click();
  const micro = page.getByRole("group", { name: "Micro" });
  await micro.getByRole("button", { name: "Autoriser…" }).click();
  const acces = page.getByRole("group", { name: "Collage automatique" });
  await acces.getByRole("button", { name: "Autoriser…" }).click();
  await expect(acces.getByText("Autorisé")).toBeVisible();
  await expect(acces).toHaveAccessibleDescription(
    "Klythi colle le texte là où macOS le permet. Ailleurs, il le copie.",
  );
  await expect(page.getByText("Ouvrir les Réglages")).toHaveCount(0);
});

test("raccourci de dictée : l’enregistrer, l’abandonner, revenir au défaut (PE28)", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réglages");
  await sommaire(page)
    .getByRole("button", { name: /^Raccourcis/ })
    .click();
  const dicter = page.getByRole("button", { name: /^Dicter/ });
  const avant = (await dicter.getAttribute("aria-label")) ?? "";
  await dicter.click();
  await expect(dicter).toHaveText("Appuyez sur le raccourci…");
  await page.keyboard.press("Escape");
  await expect(dicter).toHaveAttribute("aria-label", avant);

  await dicter.click();
  await page.keyboard.down("Control");
  await page.keyboard.down("Alt");
  await page.keyboard.press("k");
  await page.keyboard.up("Alt");
  await page.keyboard.up("Control");
  await expect(dicter).toHaveAccessibleName(/Ctrl\+Alt\+K, modifier$/);
  // The sidebar's reminder follows: the binding was saved, not only drawn.
  await expect(
    page.locator('[data-coquille="barre-laterale"]').getByText("Ctrl Alt K"),
  ).toBeAttached();

  const defaut = page
    .getByRole("region", { name: "Raccourcis", exact: true })
    .getByRole("button", { name: "Par défaut" })
    .first();
  await defaut.click();
  await expect(dicter).toHaveAttribute("aria-label", avant);
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("A11Y-13 : dans Modèles, chaque « Supprimer » dit ce qu'il supprime", async ({
  page,
}) => {
  await page.goto("/");
  await allerA(page, "Modèles");
  await page.getByRole("tab", { name: "Texte et IA" }).click();
  const boutons = page.getByRole("button", { name: /^Supprimer / });
  await expect(boutons.first()).toBeVisible();
  const noms = await boutons.evaluateAll((liste) =>
    liste.map((b) => b.getAttribute("aria-label")),
  );
  expect(new Set(noms).size).toBe(noms.length);
  await expect(
    page.getByRole("button", { name: "Supprimer", exact: true }),
  ).toHaveCount(0);
});
