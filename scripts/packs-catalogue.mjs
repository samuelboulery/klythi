#!/usr/bin/env node
// Writes the pack catalogue that the app downloads from klythi.app:
// site/packs/<id>.klythipack and site/packs/catalogue.json (size and
// SHA-256 of each file). Sources: the included packs
// (crates/klythi-core/packs/) and the ones offered only online
// (crates/klythi-core/packs/en-ligne/). `--check` fails when site/packs/
// is out of date.
import { createHash } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";

const racine = new URL("..", import.meta.url).pathname;
const sources = [
  "crates/klythi-core/packs",
  "crates/klythi-core/packs/en-ligne",
];
const sortie = join(racine, "site/packs");
const verifier = process.argv.includes("--check");

const fichiers = new Map();
const entrees = [];
for (const dossier of sources) {
  for (const nom of readdirSync(join(racine, dossier)).sort()) {
    if (!nom.endsWith(".klythipack")) continue;
    const texte = readFileSync(join(racine, dossier, nom), "utf8");
    const pack = JSON.parse(texte);
    if (pack.format !== 1 || `${pack.id}.klythipack` !== nom) {
      throw new Error(`${dossier}/${nom} : format ou id inattendu`);
    }
    if (fichiers.has(nom)) throw new Error(`${nom} en double`);
    const octets = Buffer.from(texte, "utf8");
    fichiers.set(nom, octets);
    entrees.push({
      id: pack.id,
      version: pack.version,
      nom: pack.nom,
      description: pack.description ?? { fr: "" },
      termes: pack.termes.length,
      fichier: nom,
      sha256: createHash("sha256").update(octets).digest("hex"),
      taille: octets.length,
    });
  }
}
const catalogue = `${JSON.stringify({ format: 1, packs: entrees }, null, 2)}\n`;

if (verifier) {
  const attendus = new Map([
    ...fichiers,
    ["catalogue.json", Buffer.from(catalogue)],
  ]);
  const presents = existsSync(sortie) ? readdirSync(sortie) : [];
  const ecarts = [...attendus].filter(
    ([nom, octets]) =>
      !presents.includes(nom) ||
      !readFileSync(join(sortie, nom)).equals(octets),
  );
  const en_trop = presents.filter((nom) => !attendus.has(nom));
  if (ecarts.length || en_trop.length) {
    console.error("site/packs/ n'est pas à jour : lancer pnpm packs");
    process.exit(1);
  }
  console.log(`site/packs/ à jour (${entrees.length} packs)`);
} else {
  rmSync(sortie, { recursive: true, force: true });
  mkdirSync(sortie, { recursive: true });
  for (const [nom, octets] of fichiers)
    writeFileSync(join(sortie, nom), octets);
  writeFileSync(join(sortie, "catalogue.json"), catalogue);
  console.log(`${entrees.length} packs écrits dans site/packs/`);
}
