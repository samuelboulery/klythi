import { expect, test, type Page } from "@playwright/test";
import {
  allerA,
  attendreStable,
  figerHorloge,
  ouvrirCoquille,
  RUBRIQUES,
} from "./outils";

// What the second UX/UI audit found (lot A): DS-01, HV-01, HV-03, PE01,
// PE02, PE03, PE09.

const ouvrirFiche = async (page: Page, titre: string) => {
  await figerHorloge(page);
  await ouvrirCoquille(page);
  await allerA(page, "Réunions");
  await page
    .getByRole("button", { name: new RegExp(`^\\S+(\\s[AP]M)? ${titre}`) })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: titre }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  await attendreStable(page);
};

const ouvrirDetailDictee = async (page: Page) => {
  await figerHorloge(page);
  await ouvrirCoquille(page);
  await allerA(page, "Dictées");
  await page
    .getByRole("button", {
      name: /^\d\d:\d\d La réunion de suivi/,
    })
    .click();
  const detail = page.getByRole("dialog", { name: "Dictée dans Courriel" });
  await expect(detail).toBeVisible();
  return detail;
};

test("DS-01 : un thème clair dessine les contrôles natifs en clair", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  const html = page.locator("html");
  const schema = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  await expect(html).toHaveAttribute("data-theme", "obsidienne");
  expect(await schema()).toBe("dark");
  await allerA(page, "Réglages");
  await page
    .getByRole("navigation", { name: "Sections des réglages" })
    .getByRole("button", { name: /^Langue et apparence/ })
    .click();
  await page.getByRole("radio", { name: "Trame Jour" }).click();
  await expect(html).toHaveAttribute("data-theme", "porcelaine");
  expect(await schema()).toBe("light");
});

test("HV-01 : le pied de la feuille d'une dictée tient dans la feuille", async ({
  page,
}) => {
  const detail = await ouvrirDetailDictee(page);
  const cadre = await detail.boundingBox();
  if (!cadre) throw new Error("sheet not laid out");
  for (const nom of ["Plus d’actions", "Copier", "Fermer"]) {
    const bouton = await detail
      .getByRole("button", { name: nom, exact: true })
      .boundingBox();
    if (!bouton) throw new Error(`${nom} not laid out`);
    expect(bouton.x + bouton.width, nom).toBeLessThanOrEqual(
      cadre.x + cadre.width,
    );
  }
  await detail.getByRole("button", { name: "Plus d’actions" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Copier le texte reconnu" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Mettre à la corbeille" }),
  ).toBeVisible();
});

test("PE09 : Échap sur un menu d'une feuille ne ferme que le menu", async ({
  page,
}) => {
  const detail = await ouvrirDetailDictee(page);
  await detail.getByRole("button", { name: "Retraiter avec…" }).click();
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);
  await expect(detail).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);
});

test("HV-03 : en anglais, l'heure d'une réunion tient sur une ligne", async ({
  page,
}) => {
  await figerHorloge(page);
  await page.goto("/?langue=en");
  await expect(page.locator('[data-coquille="barre-laterale"]')).toBeVisible();
  await page.getByRole("button", { name: "Meetings", exact: true }).click();
  await page.waitForLoadState("networkidle");
  await attendreStable(page);
  const heures = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("main time[datetime]"))
      .filter((el) => /^\d{1,2}:\d{2}\s?[AP]M$/.test(el.textContent ?? ""))
      .map((el) => ({
        texte: el.textContent,
        lignes: Math.round(
          el.getBoundingClientRect().height /
            parseFloat(getComputedStyle(el).lineHeight),
        ),
      })),
  );
  expect(heures).toHaveLength(3);
  for (const h of heures) expect(h.lignes, h.texte ?? "").toBe(1);
});

test("PE01 : renommer une personne dit qui, et prévient d'une fusion", async ({
  page,
}) => {
  await ouvrirFiche(page, "Point hebdomadaire");
  await page.getByRole("tab", { name: "Personnes", exact: true }).click();
  await page.getByRole("button", { name: "Renommer Camille" }).click();
  const dialogue = page.getByRole("dialog", { name: "Renommer Camille" });
  await expect(dialogue).toBeVisible();
  const champ = dialogue.getByRole("textbox", { name: "Nom" });
  await expect(champ).toHaveValue("Camille");
  await expect(dialogue.getByText(/fusionnées/)).toHaveCount(0);
  await champ.fill("Rémi");
  await expect(dialogue.getByText(/fusionnées/)).toBeVisible();
  await champ.fill("Alex");
  await expect(dialogue.getByText(/fusionnées/)).toHaveCount(0);
});

test("PE02 : la liste des actions du compte rendu s'intitule Actions", async ({
  page,
}) => {
  await ouvrirFiche(page, "Point hebdomadaire");
  await expect(
    page.getByRole("heading", { level: 3, name: "Actions", exact: true }),
  ).toBeVisible();
});

// PE03: a variable left as `{{name}}` reads as a bug. Every section, in both
// languages, and the menu of a transcription where one was found.
const NOMS_EN = [
  "Dictations",
  "Modes",
  "Transcriptions",
  "Meetings",
  "Vocabulary",
  "Settings",
  "Models",
];
for (const langue of ["fr", "en"] as const) {
  test(`PE03 : aucune variable brute dans les rubriques, ${langue}`, async ({
    page,
  }) => {
    await figerHorloge(page);
    await page.goto(`/?langue=${langue}`);
    await expect(
      page.locator('[data-coquille="barre-laterale"]'),
    ).toBeVisible();
    const noms = langue === "fr" ? RUBRIQUES.map((r) => r.nom) : NOMS_EN;
    const brutes: string[] = [];
    for (const nom of noms) {
      await page
        .locator('[data-coquille="barre-laterale"]')
        .getByRole("button", { name: nom, exact: true })
        .click();
      await expect(
        page.getByRole("heading", { level: 1, name: nom }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle");
      await attendreStable(page);
      const texte = await page.locator("body").innerText();
      if (texte.includes("{{")) brutes.push(nom);
    }
    expect(brutes).toEqual([]);
  });
}

test("PE03 : le menu d'une transcription nomme le gestionnaire de fichiers", async ({
  page,
}) => {
  await figerHorloge(page);
  await ouvrirCoquille(page);
  await allerA(page, "Transcriptions");
  // Shown under the pointer or on focus, like every row's actions.
  await page
    .getByRole("button", { name: /Actions pour/ })
    .first()
    .focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", {
      name: "Afficher le fichier dans l’Explorateur",
    }),
  ).toBeVisible();
  expect(await page.locator("body").innerText()).not.toContain("{{");
});
