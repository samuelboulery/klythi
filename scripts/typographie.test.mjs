// The site's typography (audit L10): the hand-written pages are already set,
// and the rules leave markup, scripts and entities alone.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { PAGES, typographier } from "./typographie.mjs";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const N = "\u00a0";

test("les pages écrites à la main sont typographiées", () => {
  for (const [page, langue] of PAGES) {
    const html = fs.readFileSync(path.join(racine, page), "utf8");
    assert.equal(
      typographier(html, langue),
      html,
      `${page} : node scripts/typographie.mjs --ecrire`,
    );
  }
});

test("français : insécables et apostrophes dans le texte seulement", () => {
  assert.equal(
    typographier(`<p title="l'a : b">L'app : « oui » ?</p>`, "fr"),
    `<p title="l'a : b">L’app${N}: «${N}oui${N}»${N}?</p>`,
  );
  assert.equal(typographier("<p>Prêt!</p>", "fr"), `<p>Prêt${N}!</p>`);
});

test("les entités, les scripts et le code ne bougent pas", () => {
  assert.equal(typographier("<p>A &amp; B</p>", "fr"), "<p>A &amp; B</p>");
  assert.equal(typographier("<p>a&nbsp;: b</p>", "fr"), `<p>a${N}: b</p>`);
  const brut = `<script>const a = 'x' ? 1 : 2;</script><code>l'a : b</code>`;
  assert.equal(typographier(brut, "fr"), brut);
});

test("anglais : apostrophes seulement", () => {
  assert.equal(
    typographier("<p>It's here: yes?</p>", "en"),
    "<p>It’s here: yes?</p>",
  );
});

test("après une balise de texte, et guillemets anglais (audit CT14)", () => {
  assert.equal(
    typographier("<p><strong>Mot</strong> : suite</p>", "fr"),
    `<p><strong>Mot</strong>${N}: suite</p>`,
  );
  assert.equal(
    typographier("<p>Nouveau</p>\n  : rien", "fr"),
    "<p>Nouveau</p>\n  : rien",
  );
  assert.equal(
    typographier(`<p title="a "b"">Press "Delete".</p>`, "en"),
    `<p title="a "b"">Press “Delete”.</p>`,
  );
});
