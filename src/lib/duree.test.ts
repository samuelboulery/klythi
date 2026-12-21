// Run: node src/lib/duree.test.ts
import assert from "node:assert/strict";
import { duree, horloge } from "./duree.ts";

assert.equal(duree(0), "1 s");
assert.equal(duree(45), "45 s");
assert.equal(duree(2820), "47 min");
assert.equal(duree(3725), "1 h 02");
assert.equal(duree(3900), "1 h 05");
assert.equal(duree(7200), "2 h");
assert.equal(duree(45, "en"), "45 sec");
assert.equal(duree(2820, "en-US"), "47 min");
assert.equal(duree(3900, "en"), "1 hr 5 min");
assert.equal(duree(7200, "en"), "2 hr");
assert.equal(duree(95, "fr-FR"), "1 min");

assert.equal(horloge(0), "0:00");
assert.equal(horloge(12.4), "0:12");
assert.equal(horloge(59.9), "0:59");
assert.equal(horloge(767), "12:47");
assert.equal(horloge(3725), "1:02:05");
assert.equal(horloge(5592), "1:33:12");
assert.equal(horloge(-3), "0:00");
