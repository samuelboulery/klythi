// Run with node --test scripts/site-demos.spec.mjs on a machine with Playwright
// Chromium. The worker's unit tests and the static-site CI do not need a browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const origin = "http://localhost";
const site = new URL("../site/", import.meta.url);

async function openDemo(t, path) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    const asset = new URL(url.pathname.slice(1), site);
    if (url.origin !== origin || !asset.href.startsWith(site.href))
      return route.abort();
    return route.fulfill({ path: fileURLToPath(asset) });
  });
  await page.goto(origin + path);
  const app = page.frameLocator('[data-demo="app"]');
  const notes = page.frameLocator('[data-demo="reunion"]');
  return { page, app, notes };
}

for (const [path, question, title] of [
  ["/index.html", "Le budget a-t-il changé ?", "Suivi du budget"],
  ["/en/index.html", "Did the budget change?", "Budget review"],
]) {
  test(`${path} — retour à la réponse après saisie ou suggestion`, async (t) => {
    const { app } = await openDemo(t, path);
    const input = app.getByRole("combobox");
    const source = app.locator(".mk-source").filter({ hasText: title });
    for (const suggested of [false, true]) {
      if (suggested) {
        await input.click();
        await app.getByRole("option").first().click();
      } else {
        await input.fill(question);
        await input.press("Enter");
      }
      const answer = await app.locator(".mk-response").innerText();
      await source.click();
      await app.locator(".back").press("Enter");
      assert.equal((await input.inputValue()).replace(/\s/g, " "), question);
      assert.equal(await app.locator(".mk-source:focus").count(), 1);
      assert.equal(await app.locator(".mk-response").innerText(), answer);
      if (!suggested) {
        await input.fill("budget");
        const row = app.locator(".mk-open").filter({ hasText: title });
        await row.click();
        await app.locator(".back").click();
        assert.equal(await app.locator(".mk-open:focus").count(), 1);
        assert.equal(await input.inputValue(), "budget");
      }
      await app.locator(".search-clear").click();
      await app.locator(".mk-open").first().click();
      await app.locator(".back").click();
      assert.equal(await input.inputValue(), "");
      assert.equal(await app.locator(".mk-response").count(), 0);
      assert.ok((await app.locator(".mk-open").count()) > 1);
    }
  });
}

// Let the browser resolve color-mix() to the same sRGB values used for paint.
function fieldContrast(el) {
  const style = getComputedStyle(el);
  if (!parseFloat(style.borderTopWidth)) return 1;
  const ctx = document.createElement("canvas").getContext("2d");
  function luminance(color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, (value) => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  }
  const edge = luminance(style.borderTopColor);
  const inner = luminance(style.backgroundColor);
  const outer = luminance(style.getPropertyValue("--paper"));
  const ratio = (value) => Math.max(edge, value) / Math.min(edge, value);
  return Math.min(ratio(inner), ratio(outer));
}

test("les bords des champs atteignent 3:1 au repos et au survol, de jour et de nuit", async (t) => {
  const { page, app, notes } = await openDemo(t, "/index.html?theme=light");
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") await page.locator("#theme").click();
    for (const field of [
      app.locator(".search-field"),
      notes.locator("form input"),
    ]) {
      await page.mouse.move(0, 0);
      for (const state of ["rest", "hover"]) {
        if (state === "hover") await field.hover();
        const ratio = await field.evaluate(fieldContrast);
        assert.ok(
          ratio >= 3,
          `${theme} ${field} ${state}: ${ratio.toFixed(2)}:1`,
        );
      }
    }
  }
});
