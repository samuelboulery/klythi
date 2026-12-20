// Vocabulary of the simulated backend. Made-up terms; `?vocabulaire=vide`
// starts empty, `?vocabulaire=whisper` names a model that hears the list,
// `?vocabulaire=hors-ligne` leaves klythi.app unanswered.
import type {
  CataloguePack,
  PackInfo,
  VocabularyFileReport,
  VocabularyStatus,
  VocabularyTerm,
  VocabularyTrial,
} from "@/bindings";

const scenario = new URLSearchParams(window.location.search).get("vocabulaire");

let termes: VocabularyTerm[] =
  scenario === "vide"
    ? []
    : [
        { form: "Klythi", aliases: ["clitie", "cliti"], kind: "proper-name" },
        { form: "RGAA", aliases: ["R G A A"], kind: "acronym" },
        { form: "Lefèvre", aliases: ["lefebvre"], kind: "proper-name" },
        { form: "Villeurbanne", aliases: ["ville urbaine"], kind: "place" },
        { form: "design tokens", aliases: [], kind: "jargon" },
        { form: "Kubernetes", aliases: [], kind: "other" },
      ];

export const lire = (): VocabularyTerm[] => structuredClone(termes);

export const ecrire = (liste: VocabularyTerm[]): VocabularyTerm[] => {
  if (liste.length > 200) throw { code: "invalid_input", message: "200" };
  termes = liste
    .map((t) => ({
      form: t.form.trim(),
      aliases: (t.aliases ?? []).map((a) => a.trim()).filter(Boolean),
      kind: t.kind ?? "other",
    }))
    .filter((t) => t.form);
  return lire();
};

export const ajouter = (terme: VocabularyTerm): VocabularyTerm[] => {
  const connu = termes.find(
    (t) => t.form.toLowerCase() === terme.form.trim().toLowerCase(),
  );
  if (connu)
    connu.aliases = [...(connu.aliases ?? []), ...(terme.aliases ?? [])];
  else termes = [{ ...terme, form: terme.form.trim() }, ...termes];
  return lire();
};

/** Exact replacement of forms and pronunciations, longest first. */
export const essayer = (texte: string): VocabularyTrial => {
  const paires = termes
    .flatMap((t) => [t.form, ...(t.aliases ?? [])].map((a) => [a, t.form]))
    .sort((a, b) => b[0].length - a[0].length);
  let sortie = texte;
  const corrected: string[] = [];
  for (const [entendu, forme] of paires) {
    const motif = new RegExp(
      `\\b${entendu.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
      "giu",
    );
    sortie = sortie.replace(motif, (trouve) => {
      if (trouve !== forme && !corrected.includes(forme)) corrected.push(forme);
      return forme;
    });
  }
  return { text: sortie, corrected };
};

export const etat = (): VocabularyStatus =>
  scenario === "whisper"
    ? {
        hearing: "while-listening",
        model_id: "whisper-turbo",
        model_name: "Whisper Large v3 Turbo",
      }
    : {
        hearing: "after-only",
        model_id: "parakeet-tdt-0.6b-v3",
        model_name: "Parakeet TDT 0.6B V3",
      };

let listePacks: PackInfo[] = [
  {
    id: "developpement",
    version: "1.0.0",
    name: { fr: "Développement logiciel", en: "Software development" },
    description: { fr: "", en: "" },
    term_count: 48,
    sample: ["GitHub", "GitLab", "Git", "Kubernetes"],
    source: "included",
    active: false,
  },
  {
    id: "design-ux",
    version: "1.0.0",
    name: { fr: "Design et UX", en: "Design and UX" },
    description: { fr: "", en: "" },
    term_count: 36,
    sample: ["Figma", "FigJam", "Sketch", "Miro"],
    source: "included",
    active: true,
  },
];

export const packs = (): PackInfo[] => structuredClone(listePacks);

export const activerPack = (id: string, actif: boolean): PackInfo[] => {
  listePacks = listePacks.map((p) =>
    p.id === id ? { ...p, active: actif } : p,
  );
  return packs();
};

/** The picker returns a file: an imaginary pack of a trade. */
export const importerPack = (): PackInfo => {
  const pack: PackInfo = {
    id: "atelier-bois",
    version: "1.0.0",
    name: { fr: "Atelier bois", en: "Woodshop" },
    description: { fr: "", en: "" },
    term_count: 24,
    sample: ["tenon", "mortaise", "chanfrein", "varlope"],
    source: "imported",
    active: true,
  };
  listePacks = [...listePacks.filter((p) => p.id !== pack.id), pack];
  return pack;
};

export const retirerPack = (id: string): PackInfo[] => {
  listePacks = listePacks.filter((p) => p.id !== id);
  return packs();
};

/** The catalogue on klythi.app: one pack here already, one newer than the
 * included copy, one new. */
const catalogue: CataloguePack[] = [
  {
    id: "design-ux",
    version: "1.0.0",
    name: { fr: "Design et UX", en: "Design and UX" },
    description: { fr: "", en: "" },
    term_count: 36,
    size: 5059,
    state: "installed",
  },
  {
    id: "developpement",
    version: "1.1.0",
    name: { fr: "Développement logiciel", en: "Software development" },
    description: {
      fr: "Langages, outils et services du développement.",
      en: "Languages, tools and services of software work.",
    },
    term_count: 52,
    size: 7210,
    state: "update",
  },
  {
    id: "immobilier",
    version: "1.0.0",
    name: { fr: "Immobilier", en: "Real estate" },
    description: {
      fr: "Transaction, gestion et copropriété : compromis, DPE, syndic, loi Carrez.",
      en: "Sales, management and co-ownership terms.",
    },
    term_count: 22,
    size: 3120,
    state: "available",
  },
];

export const catalogueEnLigne = (): CataloguePack[] => {
  if (scenario === "hors-ligne") {
    throw {
      code: "network",
      message: "https://klythi.app/packs/catalogue.json: offline",
    };
  }
  return structuredClone(catalogue);
};

export const telechargerPack = (id: string): PackInfo => {
  const offre = catalogue.find((c) => c.id === id);
  if (!offre) throw { code: "not_found", message: `No pack ${id}` };
  offre.state = "installed";
  const deja = listePacks.find((p) => p.id === id);
  const pack: PackInfo = {
    id,
    version: offre.version,
    name: offre.name,
    description: offre.description,
    term_count: offre.term_count,
    sample: deja?.sample ?? ["DPE", "loi Carrez", "compromis de vente", "VEFA"],
    source: "downloaded",
    active: deja ? deja.active : true,
  };
  listePacks = deja
    ? listePacks.map((p) => (p.id === id ? pack : p))
    : [...listePacks, pack];
  return structuredClone(pack);
};

/** The whole vocabulary to a file: what is here. */
export const exporterTout = (regles: number): VocabularyFileReport => ({
  terms: termes.length,
  replacements: regles,
  packs: listePacks.filter((p) => p.source !== "included").length,
  ignored: 0,
});

/** The picker returns a file from another computer: two new terms, one
 * already here, and an imported pack. */
export const importerTout = (): VocabularyFileReport => {
  const avant = termes.length;
  for (const terme of [
    { form: "Croix-Rousse", aliases: ["croix rousse"], kind: "place" },
    { form: "SNCF", aliases: ["S N C F"], kind: "acronym" },
    { form: "RGAA", aliases: [], kind: "acronym" },
  ] satisfies VocabularyTerm[])
    if (!termes.some((t) => t.form.toLowerCase() === terme.form.toLowerCase()))
      termes = [...termes, terme];
  const neuf = !listePacks.some((p) => p.id === "atelier-bois");
  importerPack();
  return {
    terms: termes.length - avant,
    replacements: 0,
    packs: neuf ? 1 : 0,
    ignored: 1,
  };
};
