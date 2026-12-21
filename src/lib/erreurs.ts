import i18n from "@/i18n";

/**
 * The sentence shown for a failed command: ours, for its code. Rust's own
 * message is English and written for the log (`ApiError::message`); the
 * callers print it to the console and never show it.
 *
 * Every code has its sentence in `commun:erreurs`. `espace` is a namespace
 * whose `erreurs` block words a code again only where its screen adds
 * something (the meeting is gone, the field is a mode's name). An error that
 * is a bare string (Handy's older commands) or anything else reads as an
 * internal error.
 */
/**
 * The sentence for a failure of the webview itself (clipboard, file dialog,
 * audio), whose exception is English: logged, never shown.
 */
export const phraseLocale = (
  cle: "pressePapiers" | "dialogue" | "ouverture" | "lecture",
): string => i18n.t(`commun:erreurs.${cle}`);

export const phraseErreur = (erreur: unknown, espace?: string): string => {
  const generale = i18n.t("commun:erreurs.internal");
  if (!erreur || typeof erreur !== "object" || !("code" in erreur))
    return generale;
  const code = String((erreur as { code: unknown }).code);
  const commune = i18n.t(`commun:erreurs.${code}`, {
    defaultValue: generale,
  });
  return espace
    ? i18n.t(`${espace}:erreurs.${code}`, { defaultValue: commune })
    : commune;
};
