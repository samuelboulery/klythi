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
