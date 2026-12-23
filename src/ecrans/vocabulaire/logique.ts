import type { TermKind, VocabularyTerm } from "@/bindings";

/** Kinds, in the order the form offers them. */
export const TYPES: TermKind[] = [
  "proper-name",
  "acronym",
  "place",
  "jargon",
  "other",
];

export const plier = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Pronunciations typed in one field, separated by commas or semicolons. */
export const aliasDepuis = (texte: string): string[] => {
  const vus = new Set<string>();
  return texte
    .split(/[,;\n]+/)
    .map((a) => a.trim().replace(/\s+/g, " "))
    .filter((a) => {
      const cle = plier(a);
      if (!cle || vus.has(cle)) return false;
      vus.add(cle);
      return true;
    });
};

/** The terms whose form or one of its pronunciations holds `recherche`. */
export const filtrer = (
  termes: VocabularyTerm[],
  recherche: string,
  category?: (term: VocabularyTerm) => string,
): VocabularyTerm[] => {
  const q = plier(recherche);
  if (!q) return termes;
  return termes.filter((t) =>
    [t.form, ...(t.aliases ?? []), category?.(t) ?? ""].some((x) =>
      plier(x).includes(q),
    ),
  );
};

/** Whether `forme` is already in the list, but for case and accents. */
export const dejaLa = (
  termes: VocabularyTerm[],
  forme: string,
  sauf?: number,
): boolean =>
  termes.some((t, i) => i !== sauf && plier(t.form) === plier(forme));

/** The list with `terme` at `index` (or added at the top when null). */
export const avec = (
  termes: VocabularyTerm[],
  terme: VocabularyTerm,
  index: number | null,
): VocabularyTerm[] =>
  index === null
    ? [terme, ...termes]
    : termes.map((t, i) => (i === index ? terme : t));

/**
 * `texte` cut around the forms Klythi wrote, so the screen can mark them.
 * Longest form first, whole words only, case kept as written.
 */
export const segments = (
  texte: string,
  formes: string[],
): { texte: string; corrige: boolean }[] => {
  const tri = [...formes].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!tri.length) return [{ texte, corrige: false }];
  const echappe = tri.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const motif = new RegExp(
    `(?<![\\p{L}\\p{N}])(${echappe.join("|")})(?![\\p{L}\\p{N}])`,
    "gu",
  );
  const morceaux: { texte: string; corrige: boolean }[] = [];
  let debut = 0;
  for (const m of texte.matchAll(motif)) {
    const i = m.index ?? 0;
    if (i > debut)
      morceaux.push({ texte: texte.slice(debut, i), corrige: false });
    morceaux.push({ texte: m[0], corrige: true });
    debut = i + m[0].length;
  }
  if (debut < texte.length)
    morceaux.push({ texte: texte.slice(debut), corrige: false });
  return morceaux;
};

/**
 * `texte` with every whole-word occurrence of `entendu` (case and spacing
 * aside) written `forme`.
 */
export const remplacerEntendu = (
  texte: string,
  entendu: string,
  forme: string,
): string => {
  const mots = entendu
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!mots.length) return texte;
  const motif = new RegExp(
    `(?<![\\p{L}\\p{N}])${mots.join("\\s+")}(?![\\p{L}\\p{N}])`,
    "giu",
  );
  return texte.replace(motif, () => forme);
};

/**
 * A replacement's text in its one-line field, which would drop a line break
 * and look empty: each break shows as ↵, and a ↵ typed there is one
 * (UX-PE21).
 */
export const avecSauts = (texte: string): string =>
  texte.replace(/\r?\n/g, "↵");
export const sansSauts = (texte: string): string => texte.replace(/↵/g, "\n");
