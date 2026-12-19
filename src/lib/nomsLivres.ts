import i18n from "i18next";
import type { SummaryTemplate } from "@/bindings";

/**
 * The shipped modes keep their French name in the settings, as the Mac app
 * writes them. Until the user renames one, the interface shows it in its own
 * language; a renamed mode shows the user's name.
 */
const MODES_LIVRES: Record<string, string> = {
  "Voix brute": "brut",
  Nettoyage: "nettoyage",
  Message: "message",
  Courriel: "courriel",
  Note: "note",
  Consigne: "consigne",
};

/** The name of a mode as the interface shows it. */
export const nomMode = (nom: string): string => {
  const cle = MODES_LIVRES[nom];
  return cle ? i18n.t(`commun:modesLivres.${cle}`) : nom;
};

/** The name of a summary template, by its fixed id; Rust's name otherwise. */
export const nomGabarit = (gabarit: Pick<SummaryTemplate, "id" | "name">) =>
  i18n.t(`commun:gabarits.${gabarit.id}`, { defaultValue: gabarit.name });

/**
 * Names Rust and the Mac app write in French in the library: the meeting's
 * tracks and the voices told apart by number. They stay French on disk (the
 * format is the Mac app's); the interface shows them in its own language.
 */
const VOIX_LIVREES: Record<string, string> = { Moi: "moi", Autres: "autres" };
const INTERVENANT = /^Intervenant (\d+)$/;

/** The name of a speaker or a track as the interface shows it. */
export const nomVoix = (nom: string): string => {
  const cle = VOIX_LIVREES[nom];
  if (cle) return i18n.t(`commun:voixLivrees.${cle}`);
  const numero = INTERVENANT.exec(nom)?.[1];
  return numero ? i18n.t("commun:voixLivrees.intervenant", { n: numero }) : nom;
};

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

/**
 * A meeting's default title, as `meetings::pipeline::default_title` writes
 * it ("Réunion du 19 décembre 2026 à 14:05"); older ones may lack the year
 * or the time.
 */
const TITRE_PAR_DEFAUT =
  /^Réunion du (\d{1,2})(?:er)? (\p{L}+)(?: (\d{4}))?(?: à (\d{1,2})[:h](\d{2}))?$/u;

/**
 * The title of a meeting or a transcript as the interface shows it: the
 * default French title is rewritten in the interface's language, a title
 * someone gave stays as it is.
 */
export const titreProjet = (titre: string): string => {
  const langue = i18n.language || "fr";
  if (langue.startsWith("fr")) return titre;
  const m = TITRE_PAR_DEFAUT.exec(titre.trim());
  if (!m) return titre;
  const [, jour, nomMois, annee, heure, minute] = m;
  const mois = MOIS.indexOf(nomMois.toLowerCase());
  if (mois < 0) return titre;
  const avecHeure = heure !== undefined && minute !== undefined;
  const date = new Date(
    annee ? Number(annee) : 2000,
    mois,
    Number(jour),
    avecHeure ? Number(heure) : 0,
    avecHeure ? Number(minute) : 0,
  );
  const texte = new Intl.DateTimeFormat(langue, {
    day: "numeric",
    month: "long",
    ...(annee ? { year: "numeric" } : {}),
    ...(avecHeure ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(date);
  return i18n.t("commun:titreReunion", { date: texte });
};
