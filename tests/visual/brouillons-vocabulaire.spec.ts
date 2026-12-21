import { expect, test, type Page } from "@playwright/test";
import { allerA, ouvrirCoquille } from "./outils";

const forme = (page: Page) => page.getByRole("textbox", { name: "S’écrit" });
const alias = (page: Page) =>
  page.getByRole("textbox", { name: "Se dit aussi" });
const type = (page: Page) => page.getByRole("combobox", { name: "Type" });
const ajouter = (page: Page) =>
  page.getByRole("button", { name: "Ajouter un terme" });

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
  await allerA(page, "Vocabulaire");
  await expect(page.getByRole("tab", { name: "Termes · 6" })).toBeVisible();
  await expect(forme(page)).toHaveValue("Mon brouillon");
  await expect(alias(page)).toHaveValue("ma ville; ");
  await expect(type(page)).toHaveValue("place");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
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
  await allerA(page, "Vocabulaire");
  await expect(
    page.getByRole("button", { name: "Modifier RGAA" }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(forme(page)).toHaveValue("Référentiel");
  await expect(alias(page)).toHaveValue("mon premier alias; le second, ");
  await expect(type(page)).toHaveValue("jargon");
  await capture(page, "Ajout tardif");
  await page.getByRole("button", { name: "Valider" }).click();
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
  const terme = page.getByRole("button", { name: "Modifier RGAA" });
  await terme.click();
  await alias(page).fill("Mon alias");
  await page.getByRole("tab", { name: /^Packs/ }).click();
  await page.getByRole("tab", { name: /^Termes/ }).click();
  await expect(alias(page)).toHaveValue("Mon alias");
  const search = page.getByRole("searchbox");
  await search.fill("Klythi");
  await expect(terme).toHaveCount(0);
  await search.clear();
  await expect(alias(page)).toHaveValue("Mon alias");
  await terme.click();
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
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByRole("alert")).toContainText("Ce terme a changé");
  await expect(page.getByRole("button", { name: "Valider" })).toBeDisabled();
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
  await page.getByRole("textbox", { name: "Spelled" }).fill("Temporary entry");
  await page.reload();
  await allerA(page, "Vocabulary");
  await expect(page.getByRole("textbox", { name: "Spelled" })).toHaveCount(0);
  await page.getByRole("button", { name: "Add a term" }).click();
  await expect(page.getByRole("textbox", { name: "Spelled" })).toHaveValue("");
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
  await allerA(page, "Vocabulaire");
  await expect(forme(page)).toHaveValue("Mon sigle");
  await expect(page.getByRole("button", { name: "Valider" })).toBeDisabled();
  await page.getByRole("button", { name: "Modifier Lefèvre" }).click();
  await expect(forme(page)).toHaveValue("Lefèvre");
  await page.getByRole("button", { name: /Reprendre.*RGAA/ }).click();
  await expect(forme(page)).toHaveValue("Mon sigle");
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(
    page.getByRole("button", { name: /Reprendre.*RGAA/ }),
  ).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Termes · 5" })).toBeVisible();
});
