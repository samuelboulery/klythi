#!/usr/bin/env node
// Writes the third-party notices that ship with the app (audit LIV5):
// every crate linked into klythi and klythi-voix, every npm package of the
// interface bundle, and the native libraries sherpa-onnx links in, each with
// its licence and the licence files it publishes. llama-server keeps its own
// files next to it (resources/llama, staged by fetch-sidecars).
//
//   node scripts/licences-tierces.mjs [--target <triple>] [--sortie <fichier>]
//
// --target keeps the crates of one platform only (cargo --filter-platform).
// The file goes to src-tauri/resources/licences/, which the bundle takes in
// (resources/**/*) and Réglages > À propos opens. Not committed: construire
// generates it before each build.

import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const racine = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (nom) => {
  const i = args.indexOf(nom);
  return i >= 0 ? args[i + 1] : undefined;
};
const cible = option("--target");
const sortie = resolve(
  option("--sortie") ??
    join(racine, "src-tauri/resources/licences/THIRD-PARTY-NOTICES.txt"),
);

/** Licence files a package publishes at its root. */
const FICHIER_LICENCE =
  /^(licen[cs]e|copying|notice|unlicense|third[-_]party)/i;

const fichiersLicence = (dossier) => {
  if (!existsSync(dossier)) return [];
  return readdirSync(dossier, { withFileTypes: true })
    .filter((e) => e.isFile() && FICHIER_LICENCE.test(e.name))
    .map((e) => e.name)
    .sort()
    .map((nom) => ({ nom, texte: readFileSync(join(dossier, nom), "utf8") }));
};

/** The crates a binary links: normal dependencies, from the root, no proc-macro. */
const crates = (manifeste) => {
  const cmd = [
    "metadata",
    "--locked",
    "--format-version",
    "1",
    "--manifest-path",
    join(racine, manifeste),
  ];
  if (cible) cmd.push("--filter-platform", cible);
  const meta = JSON.parse(
    execFileSync("cargo", cmd, { encoding: "utf8", maxBuffer: 1 << 28 }),
  );
  const paquets = new Map(meta.packages.map((p) => [p.id, p]));
  const noeuds = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  const vus = new Set();
  const pile = [meta.resolve.root];
  while (pile.length) {
    const id = pile.pop();
    if (vus.has(id)) continue;
    vus.add(id);
    for (const dep of noeuds.get(id)?.deps ?? []) {
      if (dep.dep_kinds.some((k) => k.kind === null)) pile.push(dep.pkg);
    }
  }
  return [...vus]
    .map((id) => paquets.get(id))
    .filter((p) => p.source !== null) // Klythi's own crates
    .filter((p) => !p.targets.every((t) => t.kind.includes("proc-macro")))
    .map((p) => ({
      nom: p.name,
      version: p.version,
      licence: p.license ?? (p.license_file ? "voir le fichier" : "?"),
      source: p.repository ?? `https://crates.io/crates/${p.name}`,
      fichiers: fichiersLicence(dirname(p.manifest_path)),
    }));
};

/** The npm packages Vite bundles: the production dependencies. */
const paquetsNpm = () => {
  // Through the shell: on Windows pnpm is a .cmd shim, which execFileSync
  // cannot find (ENOENT).
  const sortiePnpm = execSync("pnpm licenses list --prod --json", {
    cwd: racine,
    encoding: "utf8",
    maxBuffer: 1 << 26,
  });
  const parLicence = JSON.parse(sortiePnpm);
  return Object.values(parLicence)
    .flat()
    .flatMap((p) =>
      p.versions.map((version, i) => ({
        nom: p.name,
        version,
        licence: p.license,
        source: p.homepage ?? `https://www.npmjs.com/package/${p.name}`,
        fichiers: fichiersLicence(p.paths[i] ?? p.paths[0]),
      })),
    );
};

const natifs = JSON.parse(
  readFileSync(join(racine, "scripts/licences/natifs.json"), "utf8"),
).map((n) => ({
  ...n,
  fichiers: n.fichiers.map((f) => ({
    nom: f,
    texte: readFileSync(join(racine, f), "utf8"),
  })),
}));

const uniques = (liste) => {
  const vus = new Map();
  for (const p of liste) vus.set(`${p.nom}@${p.version}`, p);
  return [...vus.values()].sort(
    (a, b) => a.nom.localeCompare(b.nom) || a.version.localeCompare(b.version),
  );
};

const rubriques = [
  [
    "Rust crates",
    uniques([
      ...crates("src-tauri/Cargo.toml"),
      ...crates("crates/klythi-voix/Cargo.toml"),
    ]),
  ],
  ["npm packages (interface)", uniques(paquetsNpm())],
  ["Native libraries", natifs],
  [
    "Fonts",
    [
      ["Geist", "geist"],
      ["IBM Plex Mono", "mono"],
      ["Schibsted Grotesk", "schibsted-grotesk"],
    ].map(([nom, fichier]) => {
      const source = `src/styles/fonts/${fichier}-OFL.txt`;
      return {
        nom,
        version: "",
        licence: "OFL-1.1",
        source,
        fichiers: [
          { nom: source, texte: readFileSync(join(racine, source), "utf8") },
        ],
      };
    }),
  ],
];

// One copy of each licence text, numbered, that the components point to.
const textes = new Map();
const numero = (texte) => {
  const cle = createHash("sha256").update(texte.trim()).digest("hex");
  if (!textes.has(cle)) textes.set(cle, { n: textes.size + 1, texte });
  return textes.get(cle).n;
};

const lignes = [
  "Klythi: third-party notices",
  "",
  "Klythi includes the software listed below. Each entry gives its version,",
  "its licence as its authors declare it, where it comes from, and the",
  "numbers of the licence texts it publishes, printed in full at the end.",
  "llama-server and its libraries carry their own licence files next to them",
  "(llama/). On Windows, the Microsoft Visual C++ runtime is redistributed",
  "under the terms of Visual Studio's redistributable code.",
  "",
];
for (const [titre, liste] of rubriques) {
  lignes.push(`## ${titre} (${liste.length})`, "");
  for (const p of liste) {
    const refs = p.fichiers.map((f) => `[${numero(f.texte)}] ${f.nom}`);
    lignes.push(`${p.nom} ${p.version}`);
    lignes.push(`  Licence: ${p.licence}`);
    lignes.push(`  Source: ${p.source}`);
    lignes.push(
      refs.length
        ? `  Texts: ${refs.join(", ")}`
        : "  Texts: none published, see the standard text of its licence",
    );
    lignes.push("");
  }
}
lignes.push("## Licence texts", "");
for (const { n, texte } of textes.values()) {
  lignes.push(`==== [${n}]`, "", texte.trimEnd(), "");
}

mkdirSync(dirname(sortie), { recursive: true });
writeFileSync(sortie, lignes.join("\n"));
const total = rubriques.reduce((s, [, l]) => s + l.length, 0);
console.log(
  `${total} composants, ${textes.size} textes de licence -> ${sortie}`,
);
