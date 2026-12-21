// The gallery (`?galerie`) shows every primitive (docs/interface.md): what
// src/ui/index.ts exports and src/dev/galerie.tsx names must agree (DS-18).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const lire = (chemin) =>
  readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8");

/** Exported, but nothing to look at: a context around other primitives. */
const SANS_IMAGE = ["NiveauTitres"];

/** Components (`Bouton`) and hooks (`useConfirmation`); not `cx`, `SYMBOLES`. */
const primitives = [
  ...lire("src/ui/index.ts")
    .replace(/\/\/.*$/gm, "")
    .matchAll(/export \{([^}]*)\}/g),
]
  .flatMap(([, noms]) => noms.split(","))
  .map((nom) => nom.trim())
  .filter((nom) => /^([A-Z][a-z]|use[A-Z])/.test(nom))
  .filter((nom) => !SANS_IMAGE.includes(nom));

const galerie = lire("src/dev/galerie.tsx");
const sections = [...galerie.matchAll(/<Section titre="([^"]*)"/g)].flatMap(
  ([, titre]) => titre.split(", "),
);

test("galerie : une section nomme chaque primitive exportée", () => {
  assert.ok(primitives.length > 20, "primitives lues dans index.ts");
  assert.deepEqual(
    primitives.filter((nom) => !sections.includes(nom)),
    [],
  );
});

test("galerie : chaque section nomme des primitives qui existent", () => {
  assert.deepEqual(
    sections.filter((nom) => !primitives.includes(nom)),
    [],
  );
});

test("galerie : chaque primitive nommée y est posée", () => {
  assert.deepEqual(
    primitives.filter(
      (nom) => !new RegExp(`<${nom}[\\s>]|\\b${nom}\\(`).test(galerie),
    ),
    [],
  );
});
