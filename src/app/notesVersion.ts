/** A run of text in a note: plain, bold or code. */
export type Segment = string | { gras: string } | { code: string };

export type Bloc =
  | { type: "paragraphe"; texte: Segment[] }
  | { type: "intertitre"; texte: string }
  | { type: "liste"; elements: Segment[][] };

export interface TexteNote {
  titre: string;
  /** Two sentences at most, shown in the banner. */
  resume: string;
  article: Bloc[];
}

/** One release, from notes-version/<date>/ by scripts/notes-version.mjs. */
export interface NoteVersion {
  /** Rank by date, from 1: what `whats_new_last_seen_version` counts. */
  id: number;
  date: string;
  systemes?: readonly ("macos" | "windows")[];
  images: { src: string; alt: { fr: string; en: string } }[];
  textes: { fr: TexteNote; en: TexteNote };
}
