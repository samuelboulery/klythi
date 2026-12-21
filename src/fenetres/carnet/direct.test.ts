import assert from "node:assert/strict";
import type { LiveTranscript, LiveTranscriptLine } from "../../bindings.ts";
import { suivreDirect } from "./direct.ts";

const ligne = (id: number): LiveTranscriptLine => ({
  id,
  track: id % 2 ? "Autres" : "Moi",
  start_ms: id * 1000,
  end_ms: id * 1000 + 800,
  text: `phrase ${id}`,
});

const etat = (first: number, ids: number[]): LiveTranscript => ({
  first,
  lines: ids.map(ligne),
  pending: [],
  behind: false,
  running: true,
  failed: false,
});

// New lines go after the ones there.
const deux = suivreDirect(etat(0, [0, 1]), etat(2, [2]));
assert.deepEqual(
  deux.lines.map((l) => l.id),
  [0, 1, 2],
);
assert.equal(deux.first, 0);

// A change with no line keeps the lines and takes the rest.
const enPause = suivreDirect(deux, { ...etat(3, []), pending: ["Moi"] });
assert.equal(enPause.lines.length, 3);
assert.deepEqual(enPause.pending, ["Moi"]);

// A line already there is not doubled.
assert.deepEqual(
  suivreDirect(deux, etat(2, [2, 3])).lines.map((l) => l.id),
  [0, 1, 2, 3],
);

// 0 starts over: the command, a new recording, the stop.
assert.deepEqual(suivreDirect(deux, etat(0, [])).lines, []);
assert.equal(suivreDirect(null, etat(4, [4])).lines.length, 1);
