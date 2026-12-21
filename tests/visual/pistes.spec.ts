import { expect, test, type Page } from "@playwright/test";
import { allerA, ouvrirCoquille } from "./outils";

test.use({ launchOptions: { args: ["--mute-audio"] } });

// No devices, files or wall clock. Observe the detached audio elements the
// editor creates for playback, and supply their metadata only on play.
const tracks = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { tracks: HTMLAudioElement[] }).tracks.map(
      ({ currentTime, paused, playbackRate }) => [
        currentTime,
        paused,
        playbackRate,
      ],
    ),
  );

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const tracks: Audio[] = [];
    class Audio extends EventTarget {
      currentTime = 0;
      duration = 60;
      paused = true;
      playbackRate = 1;
      constructor() {
        super();
        tracks.push(this);
      }
      async play() {
        this.dispatchEvent(new Event("loadedmetadata"));
        this.paused = false;
      }
      pause() {
        this.paused = true;
      }
      removeAttribute() {}
      load() {}
    }
    Object.assign(window, { Audio, tracks });
  });
  await ouvrirCoquille(page);
});

test("l’éditeur permet de préparer une écoute sans ouvrir le média", async ({
  page,
}) => {
  await allerA(page, "Transcriptions");
  await page
    .getByRole("button", { name: /Entretien de saison/ })
    .first()
    .click();
  const bar = page.getByRole("slider", {
    name: "Se déplacer dans la transcription",
  });
  await expect(bar).toHaveAttribute("max", "31");
  await bar.click();
  const position = Number(await bar.inputValue());
  expect(position).toBeGreaterThan(14);
  expect(position).toBeLessThan(17);
  await bar.press("Home");
  await bar.press("ArrowRight");
  await expect(bar).toHaveAttribute("aria-valuetext", "0:01 / 0:31");
  expect(await tracks(page)).toEqual([]);
  await page.getByRole("button", { name: "Lire", exact: true }).click();
  await expect(bar).toHaveAttribute("max", "60");
  expect(await tracks(page)).toEqual([[1, false, 1]]);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await bar.press("End");
  expect(await tracks(page)).toEqual([[60, true, 1]]);
  await page.emulateMedia({ forcedColors: "active" });
  await expect(bar).toHaveCSS("appearance", "auto");
});

test("deux pistes indépendantes dans la fiche et synchronisées en édition", async ({
  page,
}) => {
  await allerA(page, "Réunions");
  await page.getByText("Point hebdomadaire", { exact: true }).first().click();
  const me = page.getByRole("slider", { name: "Position dans la piste Moi" });
  const others = page.getByRole("slider", {
    name: "Position dans la piste Autres",
  });
  await me.press("ArrowRight");
  await expect(me).toHaveValue("1");
  await expect(others).toHaveValue("0");
  await expect(page.locator("audio").first()).toHaveJSProperty("paused", true);

  await page.getByRole("button", { name: "Modifier la transcription" }).click();
  const bar = page.getByRole("slider", {
    name: "Se déplacer dans la transcription",
  });
  await expect(bar).toHaveAttribute("max", "1860");
  await bar.press("ArrowRight");
  await page.getByRole("button", { name: "Lire", exact: true }).click();
  await page.getByRole("button", { name: "Lecture plus lente" }).click();
  await bar.press("ArrowRight");
  expect(await tracks(page)).toEqual([
    [2, false, 0.75],
    [2, false, 0.75],
  ]);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await bar.press("ArrowLeft");
  expect(await tracks(page)).toEqual([
    [1, true, 0.75],
    [1, true, 0.75],
  ]);
});
