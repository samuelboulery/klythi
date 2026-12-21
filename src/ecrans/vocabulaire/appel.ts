import i18n from "@/i18n";
import type { Reponse, Resultat } from "@/ecrans/modes/appel";
import { phraseErreur } from "@/lib/erreurs";

/**
 * Settles a Vocabulary command: the data, or the sentence of its `ApiError`'s
 * code in `vocabulaire:erreurs` (a refused term, not a refused mode). With
 * `fichier`, a refused value is a file that is no vocabulary or pack:
 * `vocabulaire:erreurs.fichier`. Rust's English message goes to the console.
 */
export const appeler = async <T>(
  commande: Promise<Resultat<T>>,
  options: { fichier?: boolean } = {},
): Promise<Reponse<T>> => {
  try {
    const r = await commande;
    if (r.status === "ok") return { ok: true, data: r.data };
    console.error("command failed:", r.error);
    const phrase = phraseErreur(r.error, "vocabulaire");
    const code =
      typeof r.error === "object" && r.error ? String(r.error.code) : "";
    return {
      ok: false,
      message:
        options.fichier && code
          ? i18n.t(`vocabulaire:erreurs.fichier.${code}`, {
              defaultValue: phrase,
            })
          : phrase,
    };
  } catch (e) {
    console.error("command rejected:", e);
    return { ok: false, message: phraseErreur(e) };
  }
};
