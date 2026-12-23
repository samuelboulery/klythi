import { expect, test, type Page } from "@playwright/test";
import { allerA, ouvrirCoquille } from "./outils";

const forme = (page: Page) =>
  page.getByRole("textbox", { name: "Orthographe exacte" });
const alias = (page: Page) =>
  page.getByRole("textbox", { name: "Prononciation" });
const type = (page: Page) => page.getByRole("combobox", { name: "Type" });
const ajouter = (page: Page) =>
  page.getByRole("button", { name: "Ajouter un terme" });

const back = (page: Page) =>
  page
    .locator("[data-entete-page]")
    .getByRole("button", { name: "Vocabulaire" })
    .click();
const resume = (page: Page) =>
  page.getByRole("button", { name: "Vocabulaire", exact: true }).click();
test("un ajout reste en mémoire après Ctrl+K, sans ajout prématuré", async ({
  page,
}) => {
  await page.setViewportSize({ width: 520, height: 350 });
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await ajouter(page).click();
  await forme(page).fill("Mon brouillon");
  await type(page).selectOption("place");
  await alias(page).fill("ma ville; ");
  await page.keyboard.press("Control+k");
  const recherche = page
    .getByRole("dialog", { name: "Accès rapide" })
    .getByRole("searchbox");
  await recherche.fill("reglages");
  await recherche.press("Enter");
  await expect(
    page.getByRole("heading", { level: 1, name: "Réglages" }),
  ).toBeVisible();
  await resume(page);
  await expect(forme(page)).toHaveValue("Mon brouillon");
  await back(page);
  await expect(page.getByRole("tab", { name: "Termes · 6" })).toBeVisible();
  await ajouter(page).click();
  await expect(forme(page)).toHaveValue("Mon brouillon");
  await expect(alias(page)).toHaveValue("ma ville; ");
  await expect(type(page)).toHaveValue("place");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Termes · 7" })).toBeVisible();
  await ajouter(page).click();
  await expect(forme(page)).toHaveValue("");
});

// A dictation can add a term or an alias while a Vocabulary form is open.
const capture = (page: Page, form: string) =>
  page.evaluate((name) => {
    const mock = window as unknown as {
      __TAURI_INTERNALS__: {
        invoke: (cmd: string, args: unknown) => Promise<unknown>;
      };
    };
    return mock.__TAURI_INTERNALS__.invoke("add_vocabulary_term", {
      term: {
        form: name,
        aliases: ["autre prononciation"],
        kind: "proper-name",
      },
    });
  }, form);

test("une modification suit le terme après un changement de rubrique et d’ordre", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("button", { name: "Modifier RGAA" }).click();
  await forme(page).fill("Référentiel");
  await alias(page).fill("mon premier alias; le second, ");
  await type(page).selectOption("jargon");
  await allerA(page, "Dictées");
  await capture(page, "Autre terme");
  await resume(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "Modifier un terme" }),
  ).toBeVisible();
  await expect(forme(page)).toHaveValue("Référentiel");
  await back(page);
  await page.getByRole("button", { name: /Modifier RGAA.*Brouillon/ }).click();
  await expect(forme(page)).toHaveValue("Référentiel");
  await expect(alias(page)).toHaveValue("mon premier alias; le second, ");
  await expect(type(page)).toHaveValue("jargon");
  await capture(page, "Ajout tardif");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("tab", { name: "Termes · 8" })).toBeVisible();
  for (const name of ["Autre terme", "Ajout tardif", "Klythi", "Référentiel"]) {
    await expect(
      page.getByRole("button", { name: "Modifier " + name }),
    ).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Modifier RGAA" })).toHaveCount(
    0,
  );
});

test("onglets, filtre et annulation gardent les autres brouillons intacts", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await ajouter(page).click();
  await forme(page).fill("Mon ajout");
  await back(page);
  const terme = page.getByRole("button", { name: "Modifier RGAA" });
  await terme.click();
  await alias(page).fill("Mon alias");
  await back(page);
  await page.getByRole("tab", { name: /^Packs/ }).click();
  await page.getByRole("tab", { name: /^Termes/ }).click();
  await terme.click();
  await expect(alias(page)).toHaveValue("Mon alias");
  await back(page);
  const search = page.getByRole("searchbox");
  await search.fill("Klythi");
  await expect(terme).toHaveCount(0);
  await search.clear();
  await terme.click();
  await expect(alias(page)).toHaveValue("Mon alias");
  await back(page);
  await expect(terme).toContainText("Brouillon");
  await ajouter(page).click();
  await expect(forme(page)).toHaveValue("Mon ajout");
  await forme(page).press("Escape");
  await expect(forme(page)).toHaveCount(0);
  await terme.click();
  await expect(alias(page)).toHaveValue("Mon alias");
  await page.getByRole("button", { name: "Annuler" }).click();
  await terme.click();
  await expect(alias(page)).toHaveValue("R G A A");
  await back(page);
  await ajouter(page).click();
  await expect(forme(page)).toHaveValue("");
});

test("un alias modifié ailleurs ne peut pas être écrasé par une validation", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  const terme = page.getByRole("button", { name: "Modifier RGAA" });
  await terme.click();
  await alias(page).fill("Mon brouillon");
  await capture(page, "RGAA");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("alert")).toContainText("Ce terme a changé");
  await expect(
    page.getByRole("button", { name: "Enregistrer" }),
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: "Retirer" })).toHaveCount(0);
  await expect(alias(page)).toHaveValue("Mon brouillon");
  await page.getByRole("button", { name: "Annuler" }).click();
  await terme.click();
  await expect(alias(page)).toHaveValue("R G A A, autre prononciation");
});

test("le rechargement de la fenêtre efface un brouillon non validé", async ({
  page,
}) => {
  await page.goto("/?langue=en&plateforme=macos");
  await allerA(page, "Vocabulary");
  await page.getByRole("button", { name: "Add a term" }).click();
  await page
    .getByRole("textbox", { name: "Exact spelling" })
    .fill("Temporary entry");
  await page.reload();
  await allerA(page, "Vocabulary");
  await expect(
    page.getByRole("textbox", { name: "Exact spelling" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Add a term" }).click();
  await expect(
    page.getByRole("textbox", { name: "Exact spelling" }),
  ).toHaveValue("");
});

test("un terme retiré ailleurs reste consultable en brouillon sans écraser la ligne suivante", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("button", { name: "Modifier RGAA" }).click();
  await forme(page).fill("Mon sigle");
  await allerA(page, "Dictées");
  await page.evaluate(async () => {
    const mock = window as unknown as {
      __TAURI_INTERNALS__: {
        invoke: (cmd: string, args?: unknown) => Promise<{ form: string }[]>;
      };
    };
    const terms = await mock.__TAURI_INTERNALS__.invoke("get_vocabulary");
    await mock.__TAURI_INTERNALS__.invoke("set_vocabulary", {
      terms: terms.filter((term) => term.form !== "RGAA"),
    });
  });
  await resume(page);
  await expect(forme(page)).toHaveValue("Mon sigle");
  await expect(
    page.getByRole("button", { name: "Enregistrer" }),
  ).toBeDisabled();
  await back(page);
  await page.getByRole("button", { name: "Modifier Lefèvre" }).click();
  await expect(forme(page)).toHaveValue("Lefèvre");
  await back(page);
  await page.getByRole("button", { name: /Reprendre.*RGAA/ }).click();
  await expect(forme(page)).toHaveValue("Mon sigle");
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(
    page.getByRole("button", { name: /Reprendre.*RGAA/ }),
  ).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Termes · 5" })).toBeVisible();
});

test("chaque règle garde son identité quand deux expressions sont identiques", async ({
  page,
}) => {
  await ouvrirCoquille(page);
  await allerA(page, "Vocabulaire");
  await page.getByRole("tab", { name: /^Remplacements/ }).click();
  const add = page.getByRole("button", { name: "Ajouter un remplacement" });
  const expression = page.getByRole("textbox", { name: "Expression dictée" });
  const output = page.getByRole("textbox", { name: "Texte à insérer" });
  const rows = page.locator("main [data-search-result]");
  for (const [index, text] of ["Premier", "Second"].entries()) {
    await add.click();
    await expression.fill("test");
    await output.fill(text);
    await output.press("Enter");
    await expect(rows).toHaveCount(index + 1);
  }
  await rows.nth(1).click();
  await expect(output).toHaveValue("Second");
  await output.fill("Brouillon");
  await output.blur();
  await allerA(page, "Dictées");
  await resume(page);
  await expect(output).toHaveValue("Brouillon");
  await back(page);
  await expect(rows.first()).not.toContainText("Brouillon");
  await expect(rows.nth(1)).toContainText("Second");
  await expect(rows.nth(1)).toContainText("Brouillon");
  await rows.nth(1).click();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(rows.nth(1)).not.toContainText("Brouillon");
  await rows.nth(1).click();
  await expect(output).toHaveValue("Second");
  await page.getByRole("button", { name: "Retirer" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Premier");
  await rows.first().click();
  await expect(output).toHaveValue("Premier");
});
