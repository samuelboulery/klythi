import { expect, test, type Locator, type Page } from "@playwright/test";
import { allerA, attendreStable, ouvrirCoquille } from "./outils";

// What the second UX/UI audit found (lot H): HV-05, HV-06, HV-07, HV-09,
// HV-15, PE14. Measured in the simulator, Windows unless said.

test.use({ launchOptions: { args: ["--mute-audio"] } });

const boite = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error("élément sans boîte");
  return b;
};

const style = (l: Locator, propriete: string) =>
  l.evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), propriete);

const ouvrirEditeur = async (page: Page, plateforme: "windows" | "macos") => {
  await ouvrirCoquille(page, plateforme);
  await allerA(page, "Transcriptions");
  await page
    .getByRole("button", { name: /Entretien de saison/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Entretien de saison" }),
  ).toBeVisible();
  await attendreStable(page);
};

for (const plateforme of ["windows", "macos"] as const) {
  test(`HV-05 (${plateforme}) : une réplique d'une ligne tient en une ligne et 16 px, l'heure sur la ligne du texte`, async ({
    page,
  }) => {
    await ouvrirEditeur(page, plateforme);
    const ligne = page
      .getByRole("list", { name: "Segments de la transcription" })
      .getByRole("listitem")
      .first();
    const rangee = ligne.locator("[data-rang]");
    const champ = ligne.getByRole("textbox");
    // One line of text (text-lecture: 21 px, 23 on Windows), and 8 px
    // above and under: 37 or 39 px, not 56.
    const ligneTexte = parseFloat(await style(champ, "line-height"));
    expect((await boite(champ)).height).toBe(ligneTexte);
    expect((await boite(rangee)).height).toBe(ligneTexte + 16);
    // The time's line box starts where the text's does.
    const heure = ligne.getByRole("button", { name: /^Lire depuis/ });
    const h = await boite(heure);
    const lh = parseFloat(await style(heure, "line-height"));
    const debutHeure = h.y + (h.height - lh) / 2;
    expect(Math.abs(debutHeure - (await boite(champ)).y)).toBeLessThanOrEqual(
      0.5,
    );
    // The hover menus stay reachable, inside the row.
    await rangee.hover();
    const plus = ligne.getByRole("button", { name: "Autres actions" });
    await expect(plus).toBeVisible();
    const p = await boite(plus);
    const r = await boite(rangee);
    expect(p.y).toBeGreaterThanOrEqual(r.y);
    expect(p.y + p.height).toBeLessThanOrEqual(r.y + r.height);
  });
}

test("PE14 : libellés de l'éditeur, deux groupes dans Affichage et édition", async ({
  page,
}) => {
  await ouvrirEditeur(page, "windows");
  await page.getByRole("button", { name: "Affichage et édition" }).click();
  const menu = page.getByRole("menu", { name: "Affichage et édition" });
  await expect(menu.getByRole("separator")).toHaveCount(1);
  // The view toggles above the line, the edits under it.
  const ligne = await boite(menu.getByRole("separator"));
  const vue = await boite(
    menu.getByRole("menuitem", { name: "Suivre la lecture" }),
  );
  const nettoyer = menu.getByRole("menuitem", { name: "Nettoyer le texte" });
  expect(vue.y).toBeLessThan(ligne.y);
  expect((await boite(nettoyer)).y).toBeGreaterThan(ligne.y);
  await expect(nettoyer).toHaveAccessibleDescription(
    /annotations.*répétés.*trois fois/,
  );
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Exporter" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Exporter en .txt à côté du fichier" }),
  ).toHaveAccessibleDescription(/format personnalisé/);
  await page.keyboard.press("Escape");

  const premiere = page.locator("[data-rang='0']");
  await premiere.hover();
  await premiere.getByRole("button", { name: "Autres actions" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Supprimer les segments identiques" }),
  ).toHaveAccessibleDescription(/même texte/);
});

test("un menu se ferme à Échap même quand son bouton a encore le focus", async ({
  page,
}) => {
  await ouvrirEditeur(page, "windows");
  const bouton = page.getByRole("button", { name: "Exporter" });
  await bouton.click();
  const menu = page.getByRole("menu", { name: "Exporter" });
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  await bouton.focus();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
});

test("HV-06 : la recherche et la question partagent un champ, avec une commande explicite", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Réunions");
  const recherche = page.getByRole("searchbox", {
    name: "Rechercher ou poser une question",
  });
  const demander = page.getByRole("button", { name: "Demander", exact: true });
  await expect(page.getByRole("searchbox")).toHaveCount(1);
  await expect(demander).toBeVisible();
  await expect(demander).toHaveAttribute("title", /modèle de texte/);
  const r = await boite(recherche);
  const d = await boite(demander);
  expect(Math.abs(r.y + r.height / 2 - d.y - d.height / 2)).toBeLessThan(2);
  expect(d.x).toBeGreaterThanOrEqual(r.x + r.width);
  await recherche.focus();
  await expect(
    page.getByRole("listbox", { name: "Suggestions" }).getByRole("option"),
  ).toHaveCount(3);
  await recherche.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(recherche).toBeFocused();
});

test("HV-07 : Modèles, « Utilisé » coché, les faits plus lisibles que l'aperçu", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  const utilise = page.getByText("Utilisé", { exact: true });
  await expect(utilise).toBeVisible();
  // On the name's line.
  const ligne = utilise.locator("../..");
  const nom = utilise.locator("xpath=preceding-sibling::span[1]");
  const u = await boite(utilise);
  const n = await boite(nom);
  expect(Math.abs(u.y + u.height / 2 - (n.y + n.height / 2))).toBeLessThan(3);
  // Facts in body ink, the preview fainter.
  const [, detail, apercu] = await ligne
    .locator(":scope > span")
    .evaluateAll((es) => es.map((e) => getComputedStyle(e).color));
  expect(detail).not.toBe(apercu);
});

test("HV-09 et HV-15 : noms, états et étiquettes ont des rôles distincts", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Modèles");
  const nomModele = page.getByText("Utilisé", { exact: true }).locator("..");
  const tailleNom = await style(
    nomModele.locator(":scope > span").first(),
    "font-size",
  );
  const etiquetteModele = page.getByText("Utilisé", { exact: true });
  const dessin = async (l: Locator) =>
    l.evaluate((e) => {
      const s = getComputedStyle(e);
      return [s.borderRadius, s.backgroundColor, s.borderTopWidth, s.color];
    });
  await expect(
    etiquetteModele.locator('[data-icone="checkmark"]'),
  ).toBeVisible();
  const status = await dessin(etiquetteModele);
  expect(status[1]).toBe("rgba(0, 0, 0, 0)");
  expect(status[3]).not.toBe(
    await style(nomModele.locator(":scope > span").first(), "color"),
  );

  await allerA(page, "Vocabulaire");
  const terme = page
    .locator("main")
    .getByText("Klythi", { exact: true })
    .first();
  expect(await style(terme, "font-size")).toBe(tailleNom);
  expect(await style(terme, "font-weight")).toBe("550");
  // The type appears on a separate line of plain secondary text in Trame.
  const type = page.getByText(/^Nom propre/).first();
  const [radius, background, border, color] = await dessin(type);
  expect([radius, background, border]).toEqual([
    "0px",
    "rgba(0, 0, 0, 0)",
    "0px",
  ]);
  expect(color).not.toBe(await style(terme, "color"));
  expect(parseFloat(await style(type, "font-size"))).toBeLessThan(
    parseFloat(tailleNom),
  );
  expect((await boite(type)).y).toBeGreaterThan((await boite(terme)).y);

  await allerA(page, "Transcriptions");
  const row = page.getByRole("button", { name: /Entretien de saison/ });
  const tag = await dessin(row.getByText("saison", { exact: true }));
  expect(tag[1]).not.toBe(status[1]);
  expect(parseFloat(tag[0])).toBeGreaterThan(0);
  expect(await dessin(row.getByText("interview", { exact: true }))).toEqual(
    tag,
  );
});
