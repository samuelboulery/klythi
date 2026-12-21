// Run: node src/ecrans/vocabulaire/logique.test.ts
import assert from "node:assert/strict";
import type { VocabularyTerm } from "@/bindings";
import {
  aliasDepuis,
  avec,
  avecSauts,
  dejaLa,
  filtrer,
  remplacerEntendu,
  sansSauts,
  segments,
} from "./logique.ts";

const terme = (form: string, aliases: string[] = []): VocabularyTerm => ({
  form,
  aliases,
  kind: "other",
});

assert.deepEqual(aliasDepuis(" figue ma, Figue  Ma ;; cube ernetes "), [
  "figue ma",
  "cube ernetes",
]);

const liste = [terme("Lefèvre", ["lefebvre"]), terme("Kubernetes")];
assert.deepEqual(filtrer(liste, "LEFEB"), [liste[0]]);
assert.deepEqual(filtrer(liste, "  "), liste);
assert.equal(dejaLa(liste, "lefevre"), true);
assert.equal(dejaLa(liste, "lefevre", 0), false);
assert.deepEqual(avec(liste, terme("Figma"), null)[0], terme("Figma"));
assert.deepEqual(avec(liste, terme("K8s"), 1)[1], terme("K8s"));

assert.deepEqual(segments("le RGAA de Klythi, pas RGAAX", ["Klythi", "RGAA"]), [
  { texte: "le ", corrige: false },
  { texte: "RGAA", corrige: true },
  { texte: " de ", corrige: false },
  { texte: "Klythi", corrige: true },
  { texte: ", pas RGAAX", corrige: false },
]);
assert.deepEqual(segments("rien", []), [{ texte: "rien", corrige: false }]);

assert.equal(
  remplacerEntendu(
    "Je branche Sous pas  base, et sous pas basement.",
    "sous pas base",
    "Supabase",
  ),
  "Je branche Supabase, et sous pas basement.",
);
assert.equal(remplacerEntendu("rien", "  ", "X"), "rien");

// A line break shows as ↵ in the one-line field, and comes back as one.
assert.equal(avecSauts("\n\n"), "↵↵");
assert.equal(avecSauts("a\r\nb"), "a↵b");
assert.equal(sansSauts("a↵b"), "a\nb");

console.log("vocabulaire/logique: ok");
