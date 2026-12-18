// docs/contrat.md ends with the list of every command registered in
// `specta_builder()` (src-tauri/src/lib.rs), and whether the interface calls
// it (audit C16). The list is generated: `node scripts/check-contrat.mjs
// --ecrire` rewrites it, and without `--ecrire` the script fails when it is
// stale, so a command added or retired without touching the contract breaks
// the CI.
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const racine = new URL("..", import.meta.url).pathname;
const DEBUT = "<!-- commandes:debut -->";
const FIN = "<!-- commandes:fin -->";

const fichiers = (dossier) =>
  readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.(ts|tsx)$/.test(nom) ? [chemin] : [];
  });

/** The paths listed in `collect_commands![...]`, in their order. */
export const commandesEnregistrees = (lib) => {
  const debut = lib.indexOf("collect_commands![");
  if (debut < 0) throw new Error("collect_commands! introuvable dans lib.rs");
  const fin = lib.indexOf("])", debut);
  return lib
    .slice(debut + "collect_commands![".length, fin)
    .split("\n")
    .map((l) => l.replace(/\/\/.*$/, "").trim())
    .filter(Boolean)
    .map((l) => l.replace(/,$/, ""));
};

export const camel = (snake) =>
  snake.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

/** A markdown table, padded as Prettier writes it. */
const tableau = (entete, rangees) => {
  const largeurs = entete.map((_, i) =>
    Math.max(...[entete, ...rangees].map((r) => r[i].length)),
  );
  const ligne = (r) =>
    `| ${r.map((c, i) => c.padEnd(largeurs[i])).join(" | ")} |`;
  return [
    ligne(entete),
    `| ${largeurs.map((l) => "-".repeat(l)).join(" | ")} |`,
    ...rangees.map(ligne),
  ];
};

/** The markdown between the markers, from the registered paths. */
export const section = (chemins, appelees) => {
  const lignes = chemins.map((chemin) => {
    const morceaux = chemin.split("::");
    const nom = morceaux.pop();
    const module = morceaux.length ? morceaux.join("::") : "lib";
    return { module, nom, appelee: appelees.has(camel(nom)) };
  });
  lignes.sort(
    (a, b) => a.module.localeCompare(b.module) || a.nom.localeCompare(b.nom),
  );
  const nbAppelees = lignes.filter((l) => l.appelee).length;
  return [
    DEBUT,
    "",
    `${lignes.length} commands, ${nbAppelees} called by the interface. Generated from`,
    "`specta_builder()` by `node scripts/check-contrat.mjs --ecrire`;",
    "`pnpm check:contrat` fails in CI when this list is stale. A command no",
    "screen calls is kept on purpose (remote control, a window the tests do not",
    "open) or is to retire.",
    "",
    ...tableau(
      ["Module", "Command", "Called by the interface"],
      lignes.map((l) => [
        `\`${l.module}\``,
        `\`${l.nom}\``,
        l.appelee ? "yes" : "no",
      ]),
    ),
    "",
    FIN,
  ].join("\n");
};

const principal = () => {
  const lib = readFileSync(join(racine, "src-tauri", "src", "lib.rs"), "utf8");
  const appelees = new Set();
  for (const f of fichiers(join(racine, "src"))) {
    if (f.endsWith("bindings.ts") || f.includes("/dev/")) continue;
    for (const m of readFileSync(f, "utf8").matchAll(
      /\bcommands\s*\.\s*(\w+)\s*\(/g,
    ))
      appelees.add(m[1]);
  }
  const attendue = section(commandesEnregistrees(lib), appelees);

  const chemin = join(racine, "docs", "contrat.md");
  const contrat = readFileSync(chemin, "utf8");
  const debut = contrat.indexOf(DEBUT);
  const fin = contrat.indexOf(FIN);
  if (debut < 0 || fin < debut) {
    console.error(`docs/contrat.md : marqueurs ${DEBUT} et ${FIN} absents`);
    process.exit(1);
  }
  const actuelle = contrat.slice(debut, fin + FIN.length);

  if (process.argv.includes("--ecrire")) {
    writeFileSync(
      chemin,
      contrat.slice(0, debut) + attendue + contrat.slice(fin + FIN.length),
    );
    console.log("check:contrat : liste des commandes réécrite");
    return;
  }
  if (actuelle !== attendue) {
    console.error(
      "docs/contrat.md : la liste des commandes n'est plus à jour. Lancer `node scripts/check-contrat.mjs --ecrire`.",
    );
    process.exit(1);
  }
  console.log("check:contrat ok");
};

if (import.meta.url === `file://${process.argv[1]}`) principal();
