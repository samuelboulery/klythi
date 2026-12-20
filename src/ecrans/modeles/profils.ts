import type { ModelInfo } from "@/bindings";

/**
 * Why one model rather than another, in the catalog's own measurements:
 * errors in the spoken language (FLEURS), speed on a 2020 laptop processor.
 * Shared by the getting-started and Models, so both say the same thing.
 */

/** The speech recognition of macOS: built in, nothing to download. */
export const SYSTEME = "apple-speech";

/** The length the speeds are told for: a dictation of 30 seconds. */
export const DICTEE_S = 30;

/** Fast enough for dictation: 30 s of speech ready in 4 s or less. */
const RAPIDE = DICTEE_S / 4;

export const base = (langue: string) => langue.split("-")[0].toLowerCase();

/** The model understands the language: "fr" matches "fr" and "fr-FR". */
export const parle = (info: ModelInfo, langue: string) =>
  info.supported_languages.some((l) => base(l) === base(langue));

/** Word error percent measured in this language, when it was. */
export const erreurDans = (info: ModelInfo, langue: string): number | null =>
  info.benchmark?.error_by_language[base(langue)] ?? null;

/** One word in how many to fix: 4.7 % gives 21. */
export const motsSur = (erreur: number) =>
  Math.max(1, Math.round(100 / erreur));

/** Seconds of waiting for `duree` seconds of speech, processor only. */
export const attente = (info: ModelInfo, duree = DICTEE_S): number | null => {
  const rt = info.benchmark?.realtime_cpu;
  return rt && rt > 0 ? duree / rt : null;
};

/** The same with a graphics card, when it was measured. */
export const attenteCarte = (
  info: ModelInfo,
  duree = DICTEE_S,
): number | null => {
  const rt = info.benchmark?.realtime_accelerated;
  return rt && rt > 0 ? duree / rt : null;
};

/** "1,4 s" under 3 s, "21 s" above. */
export const secondes = (s: number, langue: string) =>
  `${new Intl.NumberFormat(langue, {
    maximumFractionDigits: s < 3 ? 1 : 0,
  }).format(s)} s`;

export type Profil = "precis" | "leger" | "langues" | "systeme";

export interface ModeleProfil {
  profil: Profil;
  info: ModelInfo;
}

/**
 * At most one model per use, for the spoken language, among the models the
 * catalog recommends: the fewest errors among the fast ones, the lightest,
 * the one that knows the most languages, then the macOS one where this Mac
 * has it. A model fills only its first use.
 */
export const profils = (
  models: ModelInfo[],
  langue: string,
): ModeleProfil[] => {
  const candidats = models.filter(
    (m) => m.is_recommended && !m.is_custom && parle(m, langue),
  );
  const pris = new Set<string>();
  const sortie: ModeleProfil[] = [];
  const prendre = (profil: Profil, info: ModelInfo | undefined) => {
    if (!info || pris.has(info.id)) return;
    pris.add(info.id);
    sortie.push({ profil, info });
  };

  const erreur = (m: ModelInfo) => erreurDans(m, langue) ?? Infinity;
  const parErreur = (a: ModelInfo, b: ModelInfo) => erreur(a) - erreur(b);
  const rapides = candidats.filter(
    (m) => (m.benchmark?.realtime_cpu ?? 0) >= RAPIDE,
  );
  prendre(
    "precis",
    [...(rapides.length > 0 ? rapides : candidats)].sort(parErreur)[0],
  );
  prendre("leger", [...candidats].sort((a, b) => a.size_mb - b.size_mb)[0]);
  prendre(
    "langues",
    [...candidats].sort(
      (a, b) => b.supported_languages.length - a.supported_languages.length,
    )[0],
  );
  prendre(
    "systeme",
    models.find((m) => m.id === SYSTEME && parle(m, langue)),
  );
  return sortie;
};
