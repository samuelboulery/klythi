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

test("la piste de référence coupe les deux lecteurs à la fin et après une erreur", async ({
  page,
}) => {
  await allerA(page, "Réunions");
  await page.getByText("Point hebdomadaire", { exact: true }).first().click();
  await page.getByRole("button", { name: "Modifier la transcription" }).click();
  const play = page.getByRole("button", { name: "Lire", exact: true });
  await play.click();
  await page.evaluate(() => {
    const { tracks } = window as unknown as { tracks: HTMLAudioElement[] };
    tracks[0].currentTime = tracks[0].duration;
    tracks[0].dispatchEvent(new Event("ended"));
  });
  await expect(play).toBeVisible();
  expect(await tracks(page)).toEqual([
    [60, true, 1],
    [0, true, 1],
  ]);
  await play.click();
  expect(await tracks(page)).toEqual([
    [0, false, 1],
    [0, false, 1],
  ]);
  await page.evaluate(() => {
    const { tracks } = window as unknown as { tracks: HTMLAudioElement[] };
    tracks[1].dispatchEvent(new Event("error"));
  });
  await expect(play).toBeVisible();
  expect(await tracks(page)).toEqual([
    [0, true, 1],
    [0, true, 1],
  ]);
});

test("l’extrait se déplace dans ses bornes et s’arrête quand un autre commence", async ({
  page,
}) => {
  // Attached audio elements stay silent. Their clocks only move in this test.
  await page.evaluate(() => {
    const paused = new WeakSet<HTMLMediaElement>();
    HTMLMediaElement.prototype.play = async function () {
      paused.delete(this);
      this.dispatchEvent(new Event("play"));
    };
    HTMLMediaElement.prototype.pause = function () {
      paused.add(this);
      this.dispatchEvent(new Event("pause"));
    };
    Object.defineProperty(HTMLMediaElement.prototype, "paused", {
      get() {
        return paused.has(this);
      },
    });
  });
  await allerA(page, "Réunions");
  await page.getByText("Atelier de cadrage", { exact: true }).first().click();
  await page.getByRole("tab", { name: "Personnes", exact: true }).click();
  const first = page.getByRole("button", { name: "Écouter Intervenant 1" });
  const second = page.getByRole("button", { name: "Écouter Intervenant 2" });
  const slider = page.getByRole("slider", { name: /Intervenant 1/ });
  await expect(slider).toHaveAttribute("max", "6");
  await slider.press("ArrowRight");
  await first.click();
  const a = page.getByRole("tabpanel").locator("audio").first();
  await expect(a).toHaveJSProperty("currentTime", 6);
  await second.click();
  await expect(a).toHaveJSProperty("paused", true);
  await expect(first).toBeVisible();
  await first.click();
  await a.evaluate((el: HTMLAudioElement) => {
    el.currentTime = 11;
    el.dispatchEvent(new Event("timeupdate"));
  });
  await expect(a).toHaveJSProperty("paused", true);
  await expect(slider).toHaveValue("6");
  await first.click();
  await expect(a).toHaveJSProperty("currentTime", 5);
  await page.getByRole("tab", { name: "Compte rendu", exact: true }).click();
  await expect(a).toHaveJSProperty("paused", true);
  await page.getByRole("tab", { name: "Personnes", exact: true }).click();

  await page.getByRole("button", { name: "Plus tard" }).first().click();
  await expect(slider).toHaveCount(0);
});

test("l’aperçu sonore est une capsule sans durée inventée", async ({
  page,
}) => {
  await allerA(page, "Réglages");
  await page.keyboard.press("Control+Shift+d");
  const button = page.getByRole("button", {
    name: "Écouter le début puis la fin",
  });
  await button.scrollIntoViewIfNeeded();
  const capsule = page.locator("[data-audio-capsule]").filter({ has: button });
  await expect(capsule.locator("canvas")).toBeVisible();
  await expect(capsule.getByRole("slider")).toHaveCount(0);
  await button.click();
  await expect(button).toHaveAttribute("aria-busy", "false");
});

test("le halo suit la lecture et s’immobilise avec la réduction de mouvement", async ({
  page,
}) => {
  await allerA(page, "Transcriptions");
  await page
    .getByRole("button", { name: /Entretien de saison/ })
    .first()
    .click();
  const bar = page.getByRole("slider");
  const pixels = page.locator("[data-audio-capsule] canvas");
  await bar.press("ArrowRight");
  await page.getByRole("button", { name: "Lire", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  const picture = () =>
    pixels.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  // The fake clock is fixed. With reduced motion the same light stays on.
  const still = await picture();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(async () => (await picture()) !== still).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(async () => (await picture()) === still).toBe(true);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  expect(await picture()).not.toBe(still);
});

test("quitter Personnes interrompt un extrait en cours de chargement sans erreur", async ({
  page,
}) => {
  await allerA(page, "Réunions");
  await page.getByText("Atelier de cadrage", { exact: true }).first().click();
  await page.getByRole("tab", { name: "Personnes" }).click();
  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = function () {
      return new Promise<void>((_, reject) => {
        this.addEventListener(
          "pause",
          () => reject(new DOMException("Interrupted", "AbortError")),
          { once: true },
        );
      });
    };
    HTMLMediaElement.prototype.pause = function () {
      this.dispatchEvent(new Event("pause"));
    };
  });
  const start = page.getByRole("button", { name: "Écouter Intervenant 1" });
  await start.click();
  await page.getByRole("tab", { name: "Notes", exact: true }).click();
  await page.getByRole("tab", { name: "Personnes" }).click();
  await expect(start).toBeVisible();
  await expect(page.getByText("Lecture impossible.")).toHaveCount(0);
});
