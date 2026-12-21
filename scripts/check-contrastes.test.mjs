import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contraste,
  copierObsidienne,
  desordres,
  lireThemes,
  ORDRE_FONDS,
} from "./check-contrastes.mjs";

const NOIR = [0, 0, 0];
const BLANC = [255, 255, 255];

const css = `@theme static {
  --color-*: initial;
  --color-fond: #000000;
  /* --color-fond: #ffffff; */
  --color-encre: rgb(255 255 255 / 0.5);
  @keyframes x { to { opacity: 0; } }
}
:root,
[data-theme="obsidienne"] { --autre: 1; }
[data-theme="obsidienne"] {
  color-scheme: dark;
  --color-fond: #123456;
}
[data-theme="clair"] { --color-fond: #ffffff; }
`;

test("contraste : les bornes de WCAG", () => {
  assert.equal(contraste(NOIR, BLANC), 21);
  assert.equal(contraste(BLANC, BLANC), 1);
});

test("thèmes : ce qu'un thème ne pose pas vient de @theme", () => {
  const themes = lireThemes(css);
  assert.deepEqual(themes.clair.fond.rvb, BLANC);
  assert.equal(themes.clair.encre.a, 0.5);
});

test("Obsidienne : recopiée de @theme, le reste du fichier intact", () => {
  const copie = copierObsidienne(css);
  assert.deepEqual(lireThemes(copie).obsidienne.fond.rvb, NOIR);
  assert.match(copie, /--autre: 1/);
  assert.equal(copierObsidienne(copie), copie);
});

test("fonds : deux voisins égaux ou inversés sont signalés", () => {
  const theme = Object.fromEntries(
    ORDRE_FONDS.map((nom, i) => [nom, { rvb: BLANC, a: (i + 1) / 20 }]),
  );
  assert.deepEqual(desordres({ theme }), []);
  theme["surface-survol"].a = theme["surface-choisie"].a;
  assert.equal(desordres({ theme }).length, 1);
});
