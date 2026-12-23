import { cx } from "./cx";
/**
 * Splits a shortcut into keys. A Mac one carries its modifiers as symbols
 * ("⇧⌘Espace"), a Windows one joins names with a plus ("Ctrl+Maj+Espace").
 */
export const decouperTouches = (libelle: string): string[] => {
  const texte = libelle.trim();
  // A "+" that ends the label is a key's own ("Ctrl+Pavé num. +").
  const noms = texte.split(/\+(?=.)/);
  if (noms.length > 1) return noms.map((t) => t.trim() || "+");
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
      "rounded-touche border border-arete-controle bg-surface-taillee px-demi py-fin font-mono normal-case tracking-normal tabular-nums text-encre-second",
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
