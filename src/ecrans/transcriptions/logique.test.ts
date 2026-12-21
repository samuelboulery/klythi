// Run: node src/ecrans/transcriptions/logique.test.ts
import assert from "node:assert/strict";
import type { SegmentView } from "@/bindings";
import {
  caracteresAvant,
  courant,
  dossierDe,
  decalageDe,
  fenetre,
  gesteHistorique,
  horodatage,
  memesSegments,
  nomDecalage,
  occurrences,
  pastilles,
  remplacerPlage,
  teinteVoix,
  trouver,
  vitesseSuivante,
} from "./logique.ts";

const seg = (text: string, start_ms: number): SegmentView => ({
  speaker: null,
  text,
  start_ms,
  end_ms: start_ms + 1000,
  favorite: false,
});

// Accents and case ignored, offsets stay those of the original text.
assert.deepEqual(trouver("Réunion ÉTÉ réunion", "reunion"), [
  { debut: 0, fin: 7 },
  { debut: 12, fin: 19 },
]);
assert.deepEqual(trouver("abc", "  "), []);
assert.equal(
  remplacerPlage("Bonjour le monde", { debut: 8, fin: 10 }, "un"),
  "Bonjour un monde",
);
assert.equal(occurrences([seg("a b", 0), seg("b", 1000)], "b").length, 2);

// split counts scalar values, not UTF-16 units.
assert.equal(caracteresAvant("a😀bc", 3), 2);

assert.equal(courant([seg("a", 0), seg("b", 1000), seg("c", 2000)], 1500), 1);
assert.equal(courant([seg("a", 500)], 100), null);

assert.equal(horodatage(65_250, true), "1:05.250");
assert.equal(horodatage(3_725_000, false), "1:02:05");
assert.equal(nomDecalage(-100, "fr"), "−0,1 s");
assert.equal(vitesseSuivante(2, true), 2);
assert.equal(vitesseSuivante(1, false), 0.75);
assert.deepEqual(pastilles(["a", "b", "c", "d", "e"]), ["a", "b", "c", "+2"]);
assert.equal(teinteVoix("Moi"), "bg-encre-second");
assert.equal(teinteVoix("Claire"), teinteVoix("Claire"));
assert.equal(dossierDe("C:\\x\\y.wav"), "C:\\x");
// Window: 1000 rows of 50 px, 200 px viewport scrolled to 5000.
const f = fenetre(new Map(), 1000, 50, 5000, 200, 100);
assert.equal(f.debut, 98);
assert.equal(f.fin, 106);
assert.equal(f.avant, 98 * 50);
assert.equal(f.avant + 8 * 50 + f.apres, f.total);
assert.equal(f.total, 50_000);
// A measured row moves what follows.
assert.equal(decalageDe(new Map([[0, 80]]), 2, 50), 130);
assert.deepEqual(fenetre(new Map(), 0, 50, 0, 200, 100).fin, 0);
// Undo and redo: the system's modifier alone (audit MW-20).
const touche = (key: string, m: Partial<KeyboardEvent> = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...m,
});
assert.equal(gesteHistorique(touche("z", { metaKey: true }), true), "annuler");
assert.equal(gesteHistorique(touche("z", { ctrlKey: true }), true), null);
assert.equal(
  gesteHistorique(touche("Z", { metaKey: true, shiftKey: true }), true),
  "retablir",
);
assert.equal(gesteHistorique(touche("y", { metaKey: true }), true), null);
assert.equal(gesteHistorique(touche("z", { ctrlKey: true }), false), "annuler");
assert.equal(gesteHistorique(touche("z", { metaKey: true }), false), null);
assert.equal(
  gesteHistorique(touche("y", { ctrlKey: true }), false),
  "retablir",
);
assert.equal(
  gesteHistorique(touche("z", { ctrlKey: true, altKey: true }), false),
  null,
);

assert.ok(memesSegments([seg("a", 0)], [seg("a", 0)]));
assert.ok(!memesSegments([seg("a", 0)], [seg("a", 1)]));
assert.ok(!memesSegments([seg("a", 0)], []));

console.log("logique: ok");
