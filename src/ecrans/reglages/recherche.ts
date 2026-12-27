export const SECTIONS = [
  "dictee",
  "raccourcis",
  "texte",
  "fichiers",
  "reunions",
  "historique",
  "notifications",
  "apparence",
  "avance",
  "apropos",
] as const;
export type SectionReglages = (typeof SECTIONS)[number];

/**
 * The settings of each section as they read on screen: what the contents
 * search finds. Translation keys of the `reglages` namespace.
 * ponytail: kept by hand next to the sections; a setting added without its
 * line here is reached by the contents, not by the search.
 */
export const LIBELLES: Record<SectionReglages, string[]> = {
  dictee: [
    "dictee.langue.langue",
    "dictee.pendant.hesitations",
    "dictee.pendant.sons",
    "dictee.pendant.couperSon",
    "dictee.micro.micro",
    "dictee.micro.sortie",
    "dictee.fenetre.fenetre",
    "dictee.fenetre.position",
    "dictee.audio.garder",
    "dictee.audio.efface",
    "dictee.session.ouvrir",
    "dictee.permissions.titre",
    "dictee.permissions.collage",
  ],
  raccourcis: [
    "raccourcis.dicter",
    "raccourcis.declenchement",
    "raccourcis.suivant",
    "raccourcis.repere",
    "raccourcis.carnet",
  ],
  texte: [
    "texte.collage.methode",
    "texte.collage.apres",
    "texte.vocabulaire.titre",
    "texte.vocabulaire.deplace",
  ],
  fichiers: [
    "fichiers.transcription.langue",
    "fichiers.export.horodatage",
    "fichiers.export.fin",
    "fichiers.export.millisecondes",
    "fichiers.export.caracteres",
    "fichiers.export.lignes",
    "fichiers.export.format",
    "fichiers.fin.nettoyer",
    "fichiers.fin.exporter",
    "fichiers.fin.dossier",
  ],
  reunions: [
    "reunions.detecter",
    "reunions.enchainer",
    "reunions.gabarit",
    "reunions.markdown",
    "reunions.position",
  ],
  historique: [
    "historique.garder",
    "historique.limite",
    "historique.duree",
    "historique.corbeille",
    "historique.vider",
  ],
  notifications: [
    "notifications.majs",
    "notifications.reunions",
    "notifications.fichiers",
    "notifications.essaiLibelle",
  ],
  apparence: [
    "apparence.langue.libelle",
    "apparence.taille.libelle",
    "apparence.theme",
    "apparence.familles.contraste",
  ],
  avance: ["avance.acceleration.titre", "avance.icone"],
  apropos: [
    "apropos.version",
    "apropos.credit",
    "apropos.licences",
    "apropos.licencesTierces",
    "apropos.maj.titre",
    "apropos.maj.auto",
    "apropos.maj.nouveautes",
  ],
};

/** The rows only the Mac shows: Windows updates come from the Store. */
const SEULEMENT_MAC = new Set([
  "notifications.majs",
  "apropos.maj.auto",
  "dictee.permissions.collage",
]);

/** The rows only Windows shows: the Mac offers no paste method. */
const SEULEMENT_WINDOWS = new Set(["texte.collage.methode"]);

/** The rows of a section the search can find on this system. */
export const libellesDe = (section: SectionReglages, macos: boolean) =>
  LIBELLES[section].filter(
    (cle) => !(macos ? SEULEMENT_WINDOWS : SEULEMENT_MAC).has(cle),
  );

/** Case, accents and spacing ignored (Bibliotheque.plier). */
export const plier = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * Whether a setting answers a search: its label, or one of the words people
 * use for it, which the label does not say ("sombre" for the theme, "coller"
 * for the paste method, UX-PE11). The words are `motsCles.<key>` in the
 * `reglages` namespace, comma separated; `texte` answers "" for a missing key.
 */
export const repond = (
  cle: string,
  cherche: string,
  texte: (cle: string) => string,
) => {
  const c = plier(cherche);
  if (!c) return false;
  return [texte(cle), ...texte(`motsCles.${cle}`).split(",")].some(
    (mot) => mot.trim() !== "" && plier(mot).includes(c),
  );
};
