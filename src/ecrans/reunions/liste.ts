// Pure logic of the Meetings screen: days, durations, the report's shape, the
// notebook's lines. No React and no Tauri, so `node liste.test.ts` runs it.
import type { MeetingListItem, MeetingSegmentView } from "@/bindings";

export interface GroupeJour {
  /** Local day, `year-month-day`. */
  cle: string;
  /** Midnight of that day, local time. */
  jour: Date;
  reunions: MeetingListItem[];
}

const cleJour = (d: Date) =>
  `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/**
 * The meetings grouped by local day of their start, latest day first and, in
 * a day, latest meeting first (Mac: `VueReunions.parJour`).
 */
export const parJour = (reunions: MeetingListItem[]): GroupeJour[] => {
  const triees = reunions
    .map((r) => ({ r, debut: new Date(r.started_at) }))
    .filter(({ debut }) => !Number.isNaN(debut.getTime()))
    .sort((a, b) => b.debut.getTime() - a.debut.getTime());
  const groupes: GroupeJour[] = [];
  for (const { r, debut } of triees) {
    const cle = cleJour(debut);
    const dernier = groupes[groupes.length - 1];
    if (dernier?.cle === cle) dernier.reunions.push(r);
    else
      groupes.push({
        cle,
        jour: new Date(debut.getFullYear(), debut.getMonth(), debut.getDate()),
        reunions: [r],
      });
  }
  return groupes;
};

/** "Today", "Yesterday", else "Tuesday 4 November" (year if it differs). */
export const titreJour = (
  jour: Date,
  maintenant: Date,
  langue: string,
  libelles: { aujourdhui: string; hier: string },
): string => {
  if (cleJour(jour) === cleJour(maintenant)) return libelles.aujourdhui;
  const veille = new Date(maintenant);
  veille.setDate(veille.getDate() - 1);
  if (cleJour(jour) === cleJour(veille)) return libelles.hier;
  const titre = new Intl.DateTimeFormat(langue, {
    weekday: "long",
    day: "numeric",
    month: "long",
    // As in Dictations: the year only when it isn't this one.
    ...(jour.getFullYear() === maintenant.getFullYear()
      ? {}
      : { year: "numeric" }),
  }).format(jour);
  return titre.charAt(0).toUpperCase() + titre.slice(1);
};

/** Lowercase, no accents: the form searches compare on. */
export const sansAccent = (texte: string): string =>
  texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const PUCE = /^([•\-*\u2013\u2014]\s+|•|\d+[.)]\s+)/;
const BORD_TITRE = /^[#*_:\s  ]+|[#*_:\s  ]+$/g;

/** A report line that reads as a heading: short, no bullet, no final stop. */
export const estTitre = (ligne: string): boolean => {
  const texte = ligne.trim().replace(BORD_TITRE, "");
  return (
    texte.length > 0 &&
    texte.length <= 48 &&
    !PUCE.test(ligne.trim()) &&
    !/[.!?…,;]$/.test(texte)
  );
};

export const texteTitre = (ligne: string): string =>
  ligne.trim().replace(BORD_TITRE, "");

/**
 * The report cut around its "Actions" part (Mac: `ActionReunion.decouper`):
 * what comes before and after. The screen puts the checkable list, kept by
 * Rust, in place of that part. Without one: the whole text in `avant`.
 */
export const decouperCompteRendu = (
  compteRendu: string,
): { avant: string; apres: string } => {
  const lignes = compteRendu.split(/\r?\n/);
  let titre = -1;
  let suite = lignes.length;
  for (let rang = 0; rang < lignes.length; rang++) {
    const ligne = lignes[rang].trim();
    if (ligne === "") continue;
    if (titre < 0) {
      if (ligne.replace(BORD_TITRE, "").toLowerCase() === "actions")
        titre = rang;
      continue;
    }
    // A line without a bullet closes the part.
    if (!PUCE.test(ligne)) {
      suite = rang;
      break;
    }
  }
  if (titre < 0) return { avant: compteRendu, apres: "" };
  const joindre = (l: string[]) => l.join("\n").trim();
  return {
    avant: joindre(lignes.slice(0, titre)),
    apres: joindre(lignes.slice(suite)),
  };
};

export interface LigneNote {
  /** Start of the line in the meeting, or null when the line has no time. */
  ms: number | null;
  texte: string;
}

/** Notebook notes, one per line: "0:47  text" or "1:02:05  text". */
export const lignesNotes = (notes: string | null): LigneNote[] =>
  (notes ?? "")
    .split(/\r?\n/)
    .map((ligne) => ligne.trim())
    .filter((ligne) => ligne !== "")
    .map((ligne) => {
      const m = ligne.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})\s+(.*)$/);
      if (!m) return { ms: null, texte: ligne };
      const [, h, min, s, texte] = m;
      return { ms: ((+(h ?? 0) * 60 + +min) * 60 + +s) * 1000, texte };
    });

export interface LigneFil {
  /** Null for a note without a time. */
  ms: number | null;
  texte: string;
  /** Rank of the marked segment; null for a note. */
  repere: number | null;
}

/**
 * Notes and markers as one list in time order, as the notebook shows them. A
 * note without a time stays under the one it followed; at the same moment,
 * the note comes first.
 */
export const filNotesReperes = (
  notes: string | null,
  segments: Pick<MeetingSegmentView, "start_ms" | "text">[],
  estRepere: (rang: number) => boolean,
): LigneFil[] => {
  let precedent = -1;
  const lignes = lignesNotes(notes).map((l) => {
    precedent = l.ms ?? precedent;
    return { rangTemps: precedent, ligne: { ...l, repere: null } as LigneFil };
  });
  const reperes = segments.flatMap((s, i) =>
    estRepere(i)
      ? [
          {
            rangTemps: s.start_ms,
            ligne: { ms: s.start_ms, texte: s.text, repere: i } as LigneFil,
          },
        ]
      : [],
  );
  return [...lignes, ...reperes]
    .sort((a, b) => a.rangTemps - b.rangTemps)
    .map((x) => x.ligne);
};

/** Rank of the segment being said at `ms`: the last that started by then. */
export const segmentAu = (
  segments: MeetingSegmentView[],
  ms: number,
): number => {
  let rang = -1;
  segments.forEach((s, i) => {
    if (s.start_ms <= ms) rang = i;
  });
  return rang;
};

/** Colour index 1 to 6 of a speaker, by order of first appearance. */
export const rangVoix = (voix: string[], nom: string): number => {
  const i = voix.indexOf(nom);
  return ((i < 0 ? 0 : i) % 6) + 1;
};

/** Before a meeting's id in the navigation: the editor of its transcript. */
export const EDITER = "editer:";
