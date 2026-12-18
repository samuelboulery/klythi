import { cx } from "./cx";
/**
 * Splits a shortcut into keys. A Mac one carries its modifiers as symbols
 * ("⇧⌘Espace"), a Windows one joins names with a plus ("Ctrl+Maj+Espace").
 */
export const decouperTouches = (libelle: string): string[] => {
  const texte = libelle.trim();
  if (texte.length > 1 && texte.includes("+")) {
    return texte.split("+").map((t) => t.trim() || "+");
  }
  const touches: string[] = [];
  let reste = texte;
  while (reste && "⌃⌥⇧⌘".includes(reste[0])) {
    touches.push(reste[0]);
    reste = reste.slice(1);
  }
  if (reste.trim()) touches.push(reste.trim());
  return touches;
};

/**
 * One drawn keyboard key: 13px in the main window, 11px (`compacte`) in the
 * small windows, where the HUD and the panneau count their pixels.
 */
export const Touche = ({
  libelle,
  compacte = false,
}: {
  libelle: string;
  compacte?: boolean;
}) => (
  <kbd
    className={cx(
      "rounded-touche bg-surface-survol px-demi py-fin font-sans normal-case tracking-normal tabular-nums text-encre-second",
      compacte ? "text-legende" : "text-corps",
    )}
  >
    {libelle}
  </kbd>
);

/** A shortcut drawn key by key: the only way a combination is written. */
export const Touches = ({
  libelle,
  compacte = false,
}: {
  libelle: string;
  compacte?: boolean;
}) => (
  <span
    className="inline-flex items-center gap-serre"
    aria-label={libelle}
    role="img"
  >
    {decouperTouches(libelle).map((touche, index) => (
      <Touche key={index} libelle={touche} compacte={compacte} />
    ))}
  </span>
);
