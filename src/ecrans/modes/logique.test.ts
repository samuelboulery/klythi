// Run: node src/ecrans/modes/logique.test.ts
import assert from "node:assert/strict";
import type { Mode } from "@/bindings";
import {
  appsProposees,
  copieDe,
  deplacer,
  egaux,
  nouveauMode,
  resume,
  symboleDe,
  teinteDe,
} from "./logique.ts";

const mode = (extra: Partial<Mode> = {}): Mode => ({
  id: "a",
  name: "Message",
  icon: "message",
  tint: "blue",
  processing: "message",
  instructions: "",
  apps: [],
  context: false,
  shortcut: null,
  ...extra,
});
const mots = {
  traitement: "Message",
  aucuneApp: "Aucune app associée",
  nomApp: (id: string) => id.toUpperCase(),
};

// The same information is never repeated in the title, subtitle and keycap.
assert.equal(resume(mode(), mots), "Aucune app associée");
assert.equal(
  resume(mode({ name: "Pro" }), mots),
  "Message · Aucune app associée",
);
assert.equal(
  resume(mode({ name: "Pro", apps: ["x", "y"] }), mots),
  "Message · X, Y",
);
assert.equal(
  resume(mode({ name: "Pro", apps: ["x"], shortcut: "ctrl+m" }), mots),
  "Message · X",
);
assert.equal(resume(mode({ apps: ["x"] }), mots), "X");

// reorder
assert.deepEqual(deplacer(["a", "b", "c"], "b", -1), ["b", "a", "c"]);
assert.deepEqual(deplacer(["a", "b", "c"], "c", 1), ["a", "b", "c"]);
assert.deepEqual(deplacer(["a", "b", "c"], "z", 1), ["a", "b", "c"]);

// a copy keeps no app and no shortcut
const copie = copieDe(
  mode({ apps: ["x"], shortcut: "ctrl+m", context: true }),
  "Message (copie)",
);
assert.deepEqual(
  [copie.apps, copie.shortcut, copie.context, copie.name],
  [[], null, true, "Message (copie)"],
);
assert.equal(nouveauMode("N").processing, "cleanup");

// equality ignores nothing that matters, and reads missing fields as defaults
assert.equal(egaux(mode(), mode()), true);
assert.equal(egaux(mode(), mode({ name: "Autre" })), false);
assert.equal(egaux(mode(), mode({ apps: ["x"] })), false);
assert.equal(egaux(mode({ icon: undefined }), mode({ icon: "mic" })), true);

// fallbacks
assert.equal(symboleDe("mail"), "envelope");
assert.equal(symboleDe("inconnue"), "mic");
assert.equal(teinteDe("red"), "blue");
assert.equal(teinteDe("teal"), "teal");

// app picker: the ones already tied are left out, the rest by name
assert.deepEqual(
  appsProposees(
    [
      { id: "b", name: "Zed" },
      { id: "a", name: "Atom" },
      { id: "c", name: "Mail" },
    ],
    ["c"],
  ).map((a) => a.id),
  ["a", "b"],
);

console.log("logique.test.ts ok");
