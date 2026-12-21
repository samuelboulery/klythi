// Run: node src/lib/menuContextuel.test.ts
import assert from "node:assert/strict";
import { bloquerMenuContextuel, garderMenuNatif } from "./menuContextuel.ts";

/** A stand-in element: `closest` answers for the selectors it matches. */
const element = (champ: boolean, editable = false) => ({
  isContentEditable: editable,
  closest: () => (champ ? {} : null),
});

assert.equal(garderMenuNatif(null), false);
assert.equal(garderMenuNatif({}), false);
assert.equal(garderMenuNatif(element(false)), false);
assert.equal(garderMenuNatif(element(true)), true);
assert.equal(garderMenuNatif(element(false, true)), true);

// The listener cancels the menu outside fields, and only there.
let ecouteur: ((e: Event) => void) | null = null;
const fenetre = {
  addEventListener: (_: "contextmenu", f: (e: Event) => void) => {
    ecouteur = f;
  },
  removeEventListener: () => {
    ecouteur = null;
  },
};
const retirer = bloquerMenuContextuel(fenetre);
const clic = (cible: unknown) => {
  let annule = false;
  ecouteur?.({
    target: cible,
    preventDefault: () => {
      annule = true;
    },
  } as unknown as Event);
  return annule;
};
assert.equal(clic(element(false)), true);
assert.equal(clic(element(true)), false);
retirer();
assert.equal(ecouteur, null);
