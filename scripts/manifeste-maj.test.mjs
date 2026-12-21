import { test } from "node:test";
import assert from "node:assert/strict";
import { manifeste } from "./manifeste-maj.mjs";

const signature = Buffer.from(
  "untrusted comment: signature from tauri secret key\nRUQ…\n",
).toString("base64");
const base = {
  version: "1.0.0-beta.42",
  signature,
  url: "https://github.com/samuelboulery/klythi/releases/download/v1.0.0-beta.42/Klythi-macOS.app.tar.gz",
  numero: "42",
  date: new Date("2026-12-18T12:00:00Z"),
};

test("un manifeste complet a la forme que lit l'updater de Tauri", () => {
  assert.deepEqual(manifeste(base), {
    version: "1.0.0-beta.42",
    notes: "Bêta 42.",
    pub_date: "2026-12-18T12:00:00.000Z",
    platforms: { "darwin-aarch64": { signature, url: base.url } },
  });
});

test("latest.json porte les notes de la version, « Bêta N. » sans elles", () => {
  const notes =
    "## La réunion s’écrit en direct\n\nLe texte arrive pendant la réunion.\n";
  assert.equal(manifeste({ ...base, notes }).notes, notes.trim());
  assert.equal(manifeste({ ...base, notes: " \n" }).notes, "Bêta 42.");
});

test("la signature perd le saut de ligne du fichier .sig", () => {
  const m = manifeste({ ...base, signature: `${signature}\n` });
  assert.equal(m.platforms["darwin-aarch64"].signature, signature);
});

for (const [cas, champs, raison] of [
  ["version sans bêta", { version: "1.0.0" }, /x\.y\.z-beta\.N/],
  ["numéro différent", { numero: "41" }, /numéro 41/],
  ["signature vide", { signature: " \n" }, /signature vide/],
  [
    "signature qui n'est pas minisign",
    { signature: "abc" },
    /signature illisible/,
  ],
  ["url en http", { url: base.url.replace("https", "http") }, /attendu https/],
  [
    "url d'une autre version",
    { url: base.url.replace("beta.42", "beta.41") },
    /archive de v1\.0\.0-beta\.42/,
  ],
  ["url absente", { url: undefined }, /invalide/],
]) {
  test(`refuse : ${cas}`, () => {
    assert.throws(() => manifeste({ ...base, ...champs }), raison);
  });
}
