import type { TFunction } from "i18next";
import type { ApiError } from "@/bindings";
import { phraseErreur } from "@/lib/erreurs";

/** What a command returns on failure: a coded error, or a bare string (older commands). */
export type ErreurCommande = ApiError | string;

/**
 * The text of a failed command: the sentence of its code, in the `erreurs`
 * block of `t`'s namespace when it has one, otherwise the common one
 * (`phraseErreur`). The backend's English detail stays in the console.
 */
export const libelleErreur = (t: TFunction, erreur: unknown): string => {
  const commune = phraseErreur(erreur);
  if (erreur && typeof erreur === "object" && "code" in erreur) {
    const { code } = erreur as ApiError;
    return t(`erreurs.${code}`, { defaultValue: commune });
  }
  return commune;
};
