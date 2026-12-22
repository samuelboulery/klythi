import { expect, test, type Page } from "@playwright/test";
import { attendreStable, commandesSansFixture } from "./outils";

type MockWindow = {
  __TAURI_INTERNALS__: {
    invoke: (cmd: string, args?: unknown) => Promise<unknown>;
  };
};
const qwen = "Qwen3-1.7B-Q4_K_M.gguf";
const selection = (page: Page) =>
  page.evaluate(async () => {
    const { __TAURI_INTERNALS__: api } = window as unknown as MockWindow;
    const settings = (await api.invoke("get_klythi_settings")) as {
      text_model: { local_model: string };
    };
    return settings.text_model.local_model;
  });

test("prise en main : on peut comparer les profils de dictée sans défiler", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1040, height: 700 });
  await page.goto("/?priseenmain&premiermodele&plateforme=macos");
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  const profils = page.getByRole("radio");
  await expect(profils).toHaveCount(4);
  await attendreStable(page);
  await expect(profils.last()).toBeInViewport({ ratio: 1 });
  await profils.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(profils.nth(1)).toBeChecked();
  await expect(profils.nth(1)).toBeFocused();
  await expect(
    page
      .getByRole("combobox", { name: "Modèle de texte" })
      .getByRole("option", { name: "Apple Intelligence" }),
  ).toHaveCount(0);
});

test("prise en main : comparer les modèles de texte puis télécharger celui choisi", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  await page.getByRole("button", { name: "Commencer" }).click();
  const choix = page.getByRole("combobox", { name: "Modèle de texte" });
  const access = page.getByRole("button", {
    name: "Modèle de texte facultatif",
  });
  await access.focus();
  await page.keyboard.press("Enter");
  await expect(choix).toBeFocused();
  await expect(choix).toBeInViewport({ ratio: 1 });
  await expect(choix.locator("option")).toHaveCount(3);
  await choix.selectOption(qwen);
  expect(await selection(page)).toBe("gemma-4-E2B-it-Q4_0.gguf");
  await page.getByRole("button", { name: /Télécharger.*1,1 Go/ }).click();

  await page.evaluate(
    (id) =>
      window.klythiMock?.emit("model-download", {
        family: "text",
        model_id: id,
        status: { state: "downloading", downloaded_bytes: 3, total_bytes: 4 },
      }),
    qwen,
  );
  const progress = page.getByRole("progressbar", { name: /Qwen3/ });
  await expect(progress).toHaveAttribute("aria-valuenow", "75");
  await expect(progress).toBeInViewport({ ratio: 1 });
  const section = page.getByRole("region", { name: /facultatif/i });
  const cadre = await section.boundingBox();
  const barre = await progress.boundingBox();
  expect(barre!.x - cadre!.x).toBeGreaterThanOrEqual(16);
  expect(
    cadre!.x + cadre!.width - barre!.x - barre!.width,
  ).toBeGreaterThanOrEqual(16);
  expect(await selection(page)).toBe("gemma-4-E2B-it-Q4_0.gguf");
  expect(await commandesSansFixture(page)).toEqual([]);
});

test("prise en main : revenir des modes amène au sélecteur de texte", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Commencer").click();
  await button("Passer").click();
  await button("Continuer").click();
  await page.evaluate(() => {
    const { __TAURI_INTERNALS__: api } = window as unknown as MockWindow;
    const invoke = api.invoke.bind(api);
    api.invoke = (cmd, args) =>
      cmd === "get_text_model_status"
        ? Promise.resolve({
            source: "local",
            model: "",
            problem: "not_downloaded",
            server: { state: "stopped" },
          })
        : invoke(cmd, args);
  });
  await button("Passer").click();
  await button("Choisir un modèle de texte").click();
  const picker = page.getByRole("combobox", { name: "Modèle de texte" });
  await expect(picker).toBeFocused();
  await expect(picker).toBeInViewport({ ratio: 1 });
  await picker.selectOption(qwen);
  await page.getByRole("button", { name: /Télécharger Qwen3/ }).click();
  await expect.poll(() => selection(page)).toBe(qwen);
});

test("prise en main : un fichier personnel reste actif jusqu’à Utiliser, même si le téléchargement échoue", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele");
  const start = page.getByRole("button", { name: "Commencer" });
  await expect(start).toBeVisible();
  const path = "/models/exemple.gguf";
  await page.evaluate(async (custom) => {
    const { __TAURI_INTERNALS__: api } = window as unknown as MockWindow;
    const invoke = api.invoke.bind(api);
    const settings = (await invoke("get_klythi_settings")) as {
      text_model: { local_model: string };
    };
    settings.text_model.local_model = custom;
    await invoke("set_klythi_settings", { settings });
    api.invoke = async (cmd, args) => {
      const result = await invoke(cmd, args);
      if (cmd === "get_text_model_status") {
        return { ...(result as object), model: "exemple.gguf" };
      }
      return result;
    };
  }, path);
  await start.click();
  const picker = page.getByRole("combobox", { name: "Modèle de texte" });
  await expect(picker.locator("option:checked")).toHaveText("exemple.gguf");
  await picker.selectOption(qwen);
  const download = page.getByRole("button", { name: /Télécharger Qwen3/ });
  await download.click();
  await expect(download).toHaveCount(0);
  await page.evaluate(
    (id) =>
      window.klythiMock?.emit("model-download", {
        family: "text",
        model_id: id,
        status: { state: "failed", message: "network" },
      }),
    qwen,
  );
  await expect(page.getByRole("alert")).toContainText("Qwen3");
  expect(await selection(page)).toBe(path);
  await download.click();
  await expect(download).toHaveCount(0);
  await page.evaluate(async (id) => {
    const { __TAURI_INTERNALS__: api } = window as unknown as MockWindow;
    const invoke = api.invoke.bind(api);
    api.invoke = async (cmd, args) => {
      const result = await invoke(cmd, args);
      return cmd === "list_local_text_models"
        ? (result as { id: string }[]).map((model) =>
            model.id === id ? { ...model, installed: true } : model,
          )
        : result;
    };
    await window.klythiMock?.emit("model-download", {
      family: "text",
      model_id: id,
      status: { state: "done" },
    });
  }, qwen);
  const use = page.getByRole("button", { name: "Utiliser" });
  await expect(use).toBeVisible();
  expect(await selection(page)).toBe(path);
  await use.click();
  await expect.poll(() => selection(page)).toBe(qwen);
});

test("prise en main : Apple indisponible laisse les modèles locaux accessibles", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele&plateforme=macos");
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.evaluate(() => {
    const { __TAURI_INTERNALS__: api } = window as unknown as MockWindow;
    const invoke = api.invoke.bind(api);
    api.invoke = async (cmd, args) => {
      const result = await invoke(cmd, args);
      if (cmd !== "get_text_model_status") return result;
      const status = result as { source: string };
      return {
        ...status,
        problem:
          status.source === "apple"
            ? "apple_needs_newer_macos"
            : "not_downloaded",
      };
    };
  });
  await page.getByRole("button", { name: "Continuer" }).click();
  const picker = page.getByRole("combobox", { name: "Modèle de texte" });
  await picker.selectOption("apple");
  await page.getByRole("button", { name: "Utiliser" }).click();
  await expect(page.getByRole("alert")).toContainText("Apple Intelligence");
  await expect(picker.locator("option")).toHaveCount(3);
  await picker.selectOption(qwen);
  await expect(
    page.getByRole("button", { name: /Télécharger Qwen3/ }),
  ).toBeEnabled();
});

test("prise en main : aucun raccourci vers un sélecteur absent", async ({
  page,
}) => {
  await page.goto("/?priseenmain&premiermodele&plateforme=macos");
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.evaluate(() => {
    const { __TAURI_INTERNALS__: api } = window as unknown as MockWindow;
    const invoke = api.invoke.bind(api);
    api.invoke = async (cmd, args) => {
      if (cmd === "list_local_text_models") return [];
      if (cmd === "get_text_model_status")
        return {
          source: "apple",
          model: "",
          problem: "apple_needs_newer_macos",
          server: { state: "stopped" },
        };
      return invoke(cmd, args);
    };
  });
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("alert")).toContainText("Apple Intelligence");
  await expect(
    page.getByRole("combobox", { name: "Modèle de texte" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Modèle de texte facultatif" }),
  ).toHaveCount(0);
});
