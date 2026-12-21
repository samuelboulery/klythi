#!/usr/bin/env node
// Contrast of every theme of src/styles/tokens.css (WCAG 2.2: 1.4.3, 1.4.11),
// and the order of its fills (docs/interface.md, Colors). Node only, no
// browser: the tokens are read as text and their opacities laid over the
// surface they sit on.
//   node scripts/check-contrastes.mjs            fails on a pair under its floor
//   node scripts/check-contrastes.mjs --mesures  also prints the lowest of each pair
//   node scripts/check-contrastes.mjs --ecrire   copies @theme into Obsidienne's block
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The high-contrast themes: text at 7:1 (AAA). */
const estContraste = (theme) => theme.startsWith("contraste-");

/** Fills, lightest first: each one at least as strong as the one before. */
export const ORDRE_FONDS = [
  "surface-effleuree",
  "surface-onglet",
  "surface-repos",
  "surface-bouton",
  "surface-choisie",
  "surface-survol",
  "surface-selection",
  "surface-piste",
];

const SOCLES = ["fond-obsidienne", "surface-taillee"];
const VOIX = [1, 2, 3, 4, 5, 6].map((n) => `voix-${n}`);
const TEINTES = [
  "gray",
  "blue",
  "indigo",
  "orange",
  "green",
  "purple",
  "teal",
].map((t) => `teinte-${t}`);

/**
 * What must be told apart: `sur` lists the grounds (a page or a card), and
 * `par` a fill laid over them. `texte` pairs rise to 7:1 in the high-contrast
 * themes; `fort` is the floor there of a shape that rises too.
 */
const PAIRES = [
  // Text on the page and on a card, and on the strongest fill it is set on.
  {
    encres: ["encre-titre", "encre-corps", "encre-second"],
    sur: SOCLES,
    texte: true,
  },
  {
    encres: ["encre-titre", "encre-corps", "encre-second"],
    sur: SOCLES,
    par: "surface-repos",
    texte: true,
  },
  {
    encres: ["encre-titre"],
    sur: SOCLES,
    par: "surface-selection",
    texte: true,
  },
  // Text written in a color: a link, a timer, a voice's name (the notebook).
  {
    encres: ["accent-obsidienne", "ambre-repli", "voix-2", "succes", "erreur"],
    sur: SOCLES,
    texte: true,
  },
  {
    encres: ["blanc"],
    sur: ["accent-plein", "accent-plein-survol"],
    texte: true,
  },
  // Selected section, search suggestion and search placeholder.
  {
    encres: ["accent-obsidienne"],
    sur: SOCLES,
    par: "nav-active",
    texte: true,
  },
  { encres: ["encre-second"], sur: SOCLES, par: "surface-survol", texte: true },
  // Shapes: 3:1.
  { encres: ["arete-champ", "accent-obsidienne", ...VOIX], sur: SOCLES },
  // A switch reads by its thumb: accent-plein itself has no floor.
  { encres: ["pouce-eteint"], sur: SOCLES, par: "surface-piste" },
  { encres: ["blanc"], sur: TEINTES, fort: 4.5 },
];

const couleur = (texte) => {
  const hex = texte.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (hex)
    return {
      rvb: [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)),
      a: hex[2] ? parseInt(hex[2], 16) / 255 : 1,
    };
  const rgb = texte.match(
    /^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*([\d.]+)\s*)?\)$/,
  );
  if (rgb)
    return {
      rvb: rgb.slice(1, 4).map(Number),
      a: rgb[4] === undefined ? 1 : Number(rgb[4]),
    };
  return null;
};

const poserSur = (dessus, fond) =>
  dessus.rvb.map((c, i) => c * dessus.a + fond[i] * (1 - dessus.a));

const luminance = (rvb) => {
  const [r, v, b] = rvb.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
};

export const contraste = (a, b) => {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair + 0.05) / (sombre + 0.05);
};

const couleurs = (bloc) =>
  Object.fromEntries(
    [...bloc.matchAll(/--color-([a-z0-9-]+):\s*([^;]+);/g)]
      .map(([, nom, valeur]) => [nom, couleur(valeur.trim())])
      .filter(([, valeur]) => valeur),
  );

const sansCommentaires = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** Every theme's colors: the defaults of `@theme`, then what the theme sets. */
export const lireThemes = (source) => {
  const css = sansCommentaires(source);
  const defauts = couleurs(
    css.slice(css.indexOf("@theme"), css.indexOf("@keyframes")),
  );
  const themes = {};
  for (const [, selecteurs, bloc] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g))
    for (const [, nom] of selecteurs.matchAll(/\[data-theme="([a-z-]+)"\]/g))
      themes[nom] = { ...(themes[nom] ?? defauts), ...couleurs(bloc) };
  return themes;
};

export const mesurer = (themes) => {
  const mesures = [];
  for (const [theme, c] of Object.entries(themes))
    for (const { encres, sur, par, texte, fort = 3 } of PAIRES)
      for (const socle of sur) {
        const fond = par ? poserSur(c[par], c[socle].rvb) : c[socle].rvb;
        for (const encre of encres)
          mesures.push({
            theme,
            paire: `${encre} / ${par ? `${par} sur ` : ""}${socle}`,
            rapport: contraste(poserSur(c[encre], fond), fond),
            seuil: estContraste(theme) ? (texte ? 7 : fort) : texte ? 4.5 : 3,
          });
      }
  return mesures;
};

/** Fills out of order, by their opacity (one channel per theme). */
export const desordres = (themes) =>
  Object.entries(themes).flatMap(([theme, c]) =>
    ORDRE_FONDS.slice(1).flatMap((nom, i) => {
      const avant = ORDRE_FONDS[i];
      return c[nom].a > c[avant].a
        ? []
        : [`${theme}: ${avant} (${c[avant].a}) >= ${nom} (${c[nom].a})`];
    }),
  );

const BLOC =
  /(\n\[data-theme="obsidienne"\] \{\n)  color-scheme: dark;[^}]*(\}\n)/;

/** Obsidienne's block as `@theme` gives it: every color, and the shadow. */
export const copierObsidienne = (source) => {
  const css = sansCommentaires(source);
  const theme = css.slice(css.indexOf("@theme"), css.indexOf("@keyframes"));
  const lignes = [
    ...theme.matchAll(/--(?:color-[a-z0-9-]+|shadow-flottant):\s*([^;]+);/g),
  ]
    .filter(([, valeur]) => valeur !== "initial")
    .map(
      ([ligne]) =>
        `  ${ligne.replace(/\s+/g, " ").replace(/\( /, "(").replace(/ \)/, ")")}\n`,
    );
  return source.replace(
    BLOC,
    (_, debut, fin) =>
      `${debut}  color-scheme: dark;\n${lignes.join("")}${fin}`,
  );
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const chemin = fileURLToPath(
    new URL("../src/styles/tokens.css", import.meta.url),
  );
  let source = readFileSync(chemin, "utf8");
  const copie = copierObsidienne(source);
  if (process.argv.includes("--ecrire") && copie !== source) {
    writeFileSync(chemin, copie);
    source = copie;
  }
  const themes = lireThemes(source);
  const mesures = mesurer(themes);
  if (process.argv.includes("--mesures")) {
    const basses = new Map();
    for (const m of mesures)
      if (!(basses.get(m.paire)?.rapport <= m.rapport)) basses.set(m.paire, m);
    for (const m of basses.values())
      console.log(`${m.rapport.toFixed(2)}  ${m.paire}  (${m.theme})`);
  }
  const fautes = [
    ...(copie === source
      ? []
      : [
          "Obsidienne's block differs from @theme: node scripts/check-contrastes.mjs --ecrire",
        ]),
    ...mesures
      .filter((m) => m.rapport < m.seuil)
      .map(
        (m) =>
          `${m.theme}: ${m.paire} ${m.rapport.toFixed(2)}:1, under ${m.seuil}:1`,
      ),
    ...desordres(themes).map((d) => `fills out of order, ${d}`),
  ];
  if (fautes.length > 0) {
    console.error(`check:contrastes:\n${fautes.join("\n")}`);
    process.exit(1);
  }
  console.log(
    `check:contrastes ok (${Object.keys(themes).length} themes, ${mesures.length} pairs)`,
  );
}
