#!/usr/bin/env node
// Every namespace file has the same keys in French and English, and holds
// valid JSON. Node only, no dependency. Exit code 1 on the first mismatch set.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { texte } from "./typographie.mjs";

const LOCALES = join(import.meta.dirname, "..", "src", "i18n", "locales");
const LANGUAGES = ["fr", "en"];

/** "a.b.c" for every leaf of a nested object. */
const keys = (value, prefix = "") =>
  Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return child !== null && typeof child === "object"
      ? keys(child, path)
      : [path];
  });

const errors = [];

const found = readdirSync(LOCALES).filter((name) => !name.startsWith("."));
const extra = found.filter((name) => !LANGUAGES.includes(name));
if (extra.length)
  errors.push(
    `unexpected locale folders: ${extra.join(", ")} (only ${LANGUAGES.join(", ")})`,
  );

const namespaces = new Set(
  LANGUAGES.flatMap((lang) =>
    readdirSync(join(LOCALES, lang))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5)),
  ),
);

for (const namespace of [...namespaces].sort()) {
  const byLanguage = {};
  for (const lang of LANGUAGES) {
    const file = join(LOCALES, lang, `${namespace}.json`);
    try {
      byLanguage[lang] = new Set(keys(JSON.parse(readFileSync(file, "utf8"))));
    } catch (error) {
      errors.push(
        `${lang}/${namespace}.json: ${error.code === "ENOENT" ? "missing" : error.message}`,
      );
    }
  }
  if (Object.keys(byLanguage).length !== LANGUAGES.length) continue;
  const [first, second] = LANGUAGES;
  for (const [from, to] of [
    [first, second],
    [second, first],
  ]) {
    const absent = [...byLanguage[from]].filter(
      (key) => !byLanguage[to].has(key),
    );
    if (absent.length) {
      errors.push(
        `${to}/${namespace}.json lacks ${absent.length} key(s) present in ${from}:\n  ${absent.join("\n  ")}`,
      );
    }
  }
}

/** Every leaf of a nested object, with its path. */
const leaves = (value, prefix = "") =>
  Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return child !== null && typeof child === "object"
      ? leaves(child, path)
      : [[path, child]];
  });

// French texts take the typographic apostrophe (’), never the straight one.
for (const namespace of [...namespaces].sort()) {
  const file = join(LOCALES, "fr", `${namespace}.json`);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    continue;
  }
  const straight = leaves(parsed).filter(
    ([, text]) => typeof text === "string" && text.includes("'"),
  );
  if (straight.length)
    errors.push(
      `fr/${namespace}.json: straight apostrophe in ${straight.length} text(s), use ’:\n  ${straight.map(([path]) => path).join("\n  ")}`,
    );
}

// French typography (audit B1): the site's rule (scripts/typographie.mjs), a
// no-break space before : ; ? ! and inside « », plus one between a number and
// its unit (10 s, {{taille}} Go, 15 h) and in thousands (2 000).
const INSECABLE = "\u00a0";
const typographie = (text) =>
  texte(text, "fr")
    .replace(
      /(?<=\d|\}\})[ \t]+(?=(?:s|ms|min|h|Go|Mo|ko|%)(?![\p{L}\d]))/gu,
      INSECABLE,
    )
    .replace(/(?<=\d)[ \t](?=\d{3}(?!\d))/g, INSECABLE);
// Texts another change owns, to fix there; this list may only shrink.
const TYPOGRAPHIE_EN_ATTENTE = new Set([
  "reglages:raccourcis.modes.toggle",
  "translation:settings.debug.holdThreshold.description",
  "translation:settings.debug.keyboardDiagnostic.run",
]);
for (const namespace of [...namespaces].sort()) {
  let parsed;
  try {
    parsed = JSON.parse(
      readFileSync(join(LOCALES, "fr", `${namespace}.json`), "utf8"),
    );
  } catch {
    continue;
  }
  const fautifs = leaves(parsed)
    .filter(
      ([path, text]) =>
        typeof text === "string" &&
        typographie(text) !== text &&
        !TYPOGRAPHIE_EN_ATTENTE.has(`${namespace}:${path}`),
    )
    .map(
      ([path, text]) =>
        `${path}: ${JSON.stringify(typographie(text)).replace(/\u00a0/g, "\\u00a0")}`,
    );
  if (fautifs.length)
    errors.push(
      `fr/${namespace}.json: French typography in ${fautifs.length} text(s), expected (no-break spaces as \\u00a0):\n  ${fautifs.join("\n  ")}`,
    );
  for (const cle of TYPOGRAPHIE_EN_ATTENTE) {
    const [ns, path] = cle.split(":");
    const text = ns === namespace && leaves(parsed).find(([p]) => p === path);
    if (text && typographie(text[1]) === text[1])
      errors.push(
        `${cle} is fixed: remove it from TYPOGRAPHIE_EN_ATTENTE in scripts/check-translations.mjs`,
      );
  }
}

if (errors.length) {
  console.error(`check:translations failed\n${errors.join("\n")}`);
  process.exit(1);
}
console.log(
  `check:translations ok: ${namespaces.size} namespaces, same keys in ${LANGUAGES.join(" and ")}`,
);
