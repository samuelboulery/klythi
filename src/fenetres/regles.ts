// Pure rules of the small windows, ported from the Swift app and checked by
// tests/visual/fenetres.spec.ts. No Tauri, no React: types only.
import type {
  LiveTranscript,
  LiveTranscriptLine,
  MeetingStep,
  NotebookLine,
} from "@/bindings";

/** A message worded in two parts: the lead sentence, then the rest (Fenetre.swift, VueFenetre.scinder). */
export const scinder = (message: string): { titre: string; detail: string } => {
  const coupe = message.indexOf(". ");
  if (coupe < 0) return { titre: message, detail: "" };
  return {
    titre: message.slice(0, coupe + 1),
    detail: message.slice(coupe + 2),
  };
};

/** Words of a text, split on white space (Fenetre.swift, VueFenetre.mots). */
export const mots = (texte: string): number =>
  texte.split(/\s+/).filter(Boolean).length;

/** Bell of the 22 bars of the gauge, their height ceiling in px (Fenetre.swift, VueFenetre.cloche). */
export const CLOCHE = [
  3, 5.5, 7, 8.2, 9.2, 10.1, 10.8, 11.4, 11.8, 12.1, 12.3, 12.3, 12.1, 11.8,
  11.4, 10.8, 10.1, 9.2, 8.2, 7, 5.5, 3,
] as const;

/**
 * Slides the wave one notch and sets the level received on the right: the
 * wave crosses the gauge instead of beating as one (Fenetre.swift,
 * ModeleFenetre.pousser). Levels are kept between 0 and 1.
 */
export const pousser = (onde: readonly number[], niveau: number): number[] => {
  const n = Math.min(Math.max(niveau, 0), 1);
  if (onde.length !== CLOCHE.length) return CLOCHE.map(() => n);
  return [...onde.slice(1), n];
};

/** Height of a bar: the bell is the ceiling, rest keeps 16 % (Fenetre.swift, jaugeOnde). */
export const hauteurBarre = (plafond: number, v: number): number =>
  Math.max(2, plafond * (0.16 + 0.84 * v));

/** Bars lit by the still gauge of reduced motion (Fenetre.swift, jaugeFixe). */
export const barresAllumees = (niveau: number): number =>
  Math.round(Math.min(Math.max(niveau, 0), 1) * CLOCHE.length);

/**
 * Notes and markers in time order; at one position the marker comes first
 * (Carnet.swift, LigneCarnet.lignes).
 */
export const trierCarnet = (lignes: readonly NotebookLine[]): NotebookLine[] =>
  lignes
    .map((ligne, rang) => ({ ligne, rang }))
    .sort(
      (a, b) =>
        a.ligne.position_ms - b.ligne.position_ms ||
        Number(a.ligne.text !== null) - Number(b.ligne.text !== null) ||
        a.rang - b.rang,
    )
    .map(({ ligne }) => ligne);

/** A line of the carnet's live thread: something said, or a note or marker. */
export type LigneFil =
  | { genre: "parole"; ms: number; ligne: LiveTranscriptLine }
  | { genre: "carnet"; ms: number; ligne: NotebookLine };

/**
 * The live thread (Carnet.swift, `fil`): what each track said, with the
 * notes and markers, in the order of the recording. At the same moment the
 * words come before the note taken about them.
 */
export const filDirect = (
  paroles: readonly LiveTranscriptLine[],
  notes: readonly NotebookLine[],
): LigneFil[] =>
  [
    ...paroles.map((ligne): LigneFil => ({
      genre: "parole",
      ms: ligne.start_ms,
      ligne,
    })),
    ...trierCarnet(notes).map((ligne): LigneFil => ({
      genre: "carnet",
      ms: ligne.position_ms,
      ligne,
    })),
  ]
    .map((entree, rang) => ({ entree, rang }))
    .sort(
      (a, b) =>
        a.entree.ms - b.entree.ms ||
        Number(a.entree.genre === "carnet") -
          Number(b.entree.genre === "carnet") ||
        a.rang - b.rang,
    )
    .map(({ entree }) => entree);

/**
 * The meeting under way has a live transcript: it listens, has written
 * something, or failed. Its real state, not the setting, which may have
 * changed since the meeting started (Rust starts it then or never).
 */
export const aUnDirect = (direct: LiveTranscript | null): boolean =>
  direct != null &&
  (direct.running ||
    direct.failed ||
    direct.lines.length > 0 ||
    direct.pending.length > 0);

/**
 * What the pastille says after the stop: "Transcription 42 %" while the
 * tracks are transcribed, then "Compte rendu…" (Pastille.swift,
 * ContenuPastille.preparation). Null: the report step.
 */
export const pourcentPreparation = (step: MeetingStep): number | null =>
  step.state === "transcribing"
    ? Math.round(Math.min(Math.max(step.percent, 0), 100))
    : null;

/**
 * A dictation on one line, for the panel's excerpt (PanneauMenu.swift,
 * VueMenu.aPlat).
 */
export const aPlat = (texte: string): string =>
  texte.split(/\r?\n/).join(" ").trim();

/**
 * Lead sentence of an engine error, without paths, at most 160 characters
 * (VuePrincipale.swift, VueDictees.phraseErreur).
 */
export const phraseErreur = (message: string): string => {
  let t = message.replace(/ \(\/[^)]*\)/g, "");
  const fin = t.indexOf(". ");
  if (fin >= 0) t = t.slice(0, fin + 1);
  return t.length > 160 ? `${t.slice(0, 159).trim()}…` : t;
};

/** How far the pastille is pulled before it follows the cursor (px): less is a click. */
export const seuilGlisse = 4;

/** How long the unfolded pastille waits, once the cursor left it, to fold back (ms). */
export const replieApres = 500;

export { libelleRaccourci, raccourcisReunion } from "@/lib/utils/keyboard";
