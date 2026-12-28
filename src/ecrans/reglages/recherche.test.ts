import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIBELLES, SECTIONS, libellesDe, repond } from "./recherche.ts";

/** The `reglages` texts of a language, read as i18next would, "" if absent. */
const textes = (langue: string) => {
  const json = JSON.parse(
    readFileSync(
      new URL(`../../i18n/locales/${langue}/reglages.json`, import.meta.url),
      "utf8",
    ),
  );
  return (cle: string): string => {
    const v = cle
      .split(".")
      .reduce<unknown>(
        (o, k) =>
          o && typeof o === "object" ? (o as Record<string, unknown>)[k] : "",
        json,
      );
    return typeof v === "string" ? v : "";
  };
};

const trouve = (langue: string, cherche: string) => {
  const texte = textes(langue);
  return SECTIONS.flatMap((s) =>
    LIBELLES[s].filter((cle) => repond(cle, cherche, texte)),
  );
};

// UX-PE11: the words people type, not only the labels' own.
const attendus: [string, string, string][] = [
  ["fr", "sombre", "apparence.theme"],
  ["fr", "coller", "texte.collage.methode"],
  ["fr", "mise à jour", "apropos.maj.titre"],
  ["fr", "démarrage", "dictee.session.ouvrir"],
  ["fr", "raccourci", "raccourcis.dicter"],
  ["en", "dark", "apparence.theme"],
  ["en", "paste", "texte.collage.methode"],
  ["en", "update", "apropos.maj.titre"],
  ["en", "startup", "dictee.session.ouvrir"],
];
for (const [langue, cherche, cle] of attendus)
  assert.ok(
    trouve(langue, cherche).includes(cle),
    `${langue} « ${cherche} » trouve ${cle}`,
  );

// The label still answers, accents and case ignored.
assert.ok(trouve("fr", "THEME").includes("apparence.theme"));
for (const [language, query] of [
  ["fr", "collage automatique"],
  ["en", "automatic paste"],
]) {
  const found = (mac: boolean) =>
    libellesDe("dictee", mac).some((key) =>
      repond(key, query, textes(language)),
    );
  assert.ok(found(true), query);
  assert.ok(!found(false), query);
}
// Every keyword key names a setting the search lists.
const motsCles = (o: unknown, chemin: string[] = []): string[] =>
  o && typeof o === "object"
    ? Object.entries(o).flatMap(([k, v]) => motsCles(v, [...chemin, k]))
    : [chemin.join(".")];
for (const langue of ["fr", "en"]) {
  const json = JSON.parse(
    readFileSync(
      new URL(`../../i18n/locales/${langue}/reglages.json`, import.meta.url),
      "utf8",
    ),
  );
  const listes = new Set(Object.values(LIBELLES).flat());
  for (const cle of motsCles(json.motsCles))
    assert.ok(listes.has(cle), `${langue} motsCles.${cle} : un réglage listé`);
}
