// The live transcript as the carnet keeps it. An event carries only the
// lines added since the one before (`first`, docs/contrat.md): they go after
// the lines already there, the earlier ones unchanged.
import type { LiveTranscript } from "@/bindings";

/** `avant` with the change `suite` applied. */
export const suivreDirect = (
  avant: LiveTranscript | null,
  suite: LiveTranscript,
): LiveTranscript => {
  // 0: everything (the command, a new recording, the stop).
  if (suite.first === 0 || !avant) return suite;
  // Lines already there, sent again (the command answered after an event),
  // are replaced, never doubled; a gap keeps what is there.
  const lignes = avant.lines.slice(0, suite.first).concat(suite.lines);
  return { ...suite, first: 0, lines: lignes };
};
