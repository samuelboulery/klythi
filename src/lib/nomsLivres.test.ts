import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import i18n from "i18next";
import { nomVoix, titreProjet } from "./nomsLivres.ts";

const commun = (langue: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../i18n/locales/${langue}/commun.json`, import.meta.url),
      "utf8",
    ),
  ) as Record<string, unknown>;

await i18n.init({
  lng: "en",
  fallbackLng: "fr",
  interpolation: { escapeValue: false },
  showSupportNotice: false,
  resources: { fr: { commun: commun("fr") }, en: { commun: commun("en") } },
});

void test("the voices Rust names in French read in the interface's language", async () => {
  await i18n.changeLanguage("en");
  assert.equal(nomVoix("Moi"), "Me");
  assert.equal(nomVoix("Autres"), "Others");
  assert.equal(nomVoix("Intervenant 3"), "Speaker 3");
  assert.equal(nomVoix("Camille"), "Camille");
  assert.equal(nomVoix("Intervenant principal"), "Intervenant principal");
  await i18n.changeLanguage("fr");
  assert.equal(nomVoix("Intervenant 3"), "Intervenant 3");
  assert.equal(nomVoix("Moi"), "Moi");
});

void test("a default meeting title reads in the interface's language", async () => {
  await i18n.changeLanguage("en");
  assert.equal(
    titreProjet("Réunion du 19 décembre 2026 à 14:05"),
    "Meeting on December 19, 2026 at 2:05 PM",
  );
  assert.equal(titreProjet("Réunion du 27 novembre"), "Meeting on November 27");
  assert.equal(titreProjet("Réunion du conseil"), "Réunion du conseil");
  assert.equal(titreProjet("Point d’équipe"), "Point d’équipe");
  await i18n.changeLanguage("fr");
  assert.equal(
    titreProjet("Réunion du 19 décembre 2026 à 14:05"),
    "Réunion du 19 décembre 2026 à 14:05",
  );
});
