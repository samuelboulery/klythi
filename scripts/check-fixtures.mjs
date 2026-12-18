// Every command the interface calls has its answer in the simulated backend
// (src/dev/fixtures), or the tests never exercise it (audit Q5). Commands
// without one are listed in scripts/fixtures-manquantes.txt: the list may
// only shrink. A new command without a fixture fails; a listed one that got
// its fixture must leave the list.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const racine = new URL("..", import.meta.url).pathname;
const fichiers = (dossier) =>
  readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.(ts|tsx)$/.test(nom) ? [chemin] : [];
  });

const src = join(racine, "src");
const appelees = new Set();
for (const f of fichiers(src)) {
  if (f.endsWith("bindings.ts") || f.includes("/dev/")) continue;
  for (const m of readFileSync(f, "utf8").matchAll(
    /\bcommands\s*\.\s*(\w+)\s*\(/g,
  ))
    appelees.add(m[1]);
}

// The keys of `commandFixtures` and of the objects spread into it.
const fixtures = new Set();
for (const f of fichiers(join(src, "dev", "fixtures"))) {
  for (const m of readFileSync(f, "utf8").matchAll(/^ {2,4}(\w+)\s*[:(]/gm))
    fixtures.add(m[1]);
}

const liste = join(racine, "scripts", "fixtures-manquantes.txt");
const connues = new Set(
  readFileSync(liste, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#")),
);

const manquantes = [...appelees].filter((c) => !fixtures.has(c)).sort();
const nouvelles = manquantes.filter((c) => !connues.has(c));
const resolues = [...connues].filter((c) => !manquantes.includes(c)).sort();

if (process.argv.includes("--ecrire")) {
  const entete =
    "# Commandes appelées par l'interface sans réponse dans src/dev/fixtures.\n# Généré par `node scripts/check-fixtures.mjs --ecrire` ; la liste ne doit que raccourcir.\n";
  const { writeFileSync } = await import("node:fs");
  writeFileSync(liste, entete + manquantes.join("\n") + "\n");
  console.log(`check:fixtures : ${manquantes.length} commandes listées`);
  process.exit(0);
}

let echec = false;
if (nouvelles.length) {
  echec = true;
  console.error(
    `Commandes sans fixture (à ajouter dans src/dev/fixtures) :\n  ${nouvelles.join("\n  ")}`,
  );
}
if (resolues.length) {
  echec = true;
  console.error(
    `Commandes qui ont maintenant une fixture, à retirer de scripts/fixtures-manquantes.txt :\n  ${resolues.join("\n  ")}`,
  );
}
if (echec) process.exit(1);
console.log(
  `check:fixtures ok : ${appelees.size} commandes appelées, ${manquantes.length} encore sans fixture`,
);
