import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx";

/**
 * `doux` is the default outlined button, `plein` the main action of a
 * page header, `fantome` a bare text button, `icone` a square with a glyph
 * (give it an `aria-label`).
 */
export type VarianteBouton = "doux" | "plein" | "fantome" | "icone";

export interface BoutonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBouton;
  /** Glyph set before the text, or alone with `variante="icone"`. */
  icone?: ReactNode;
}

const BASE =
  "focus-contour mouvement-doux inline-flex h-controle shrink-0 cursor-pointer select-none items-center justify-center gap-petit whitespace-nowrap rounded-controle text-corps font-[550] transition-[background-color,border-color,color,opacity,scale] active:scale-97 active:opacity-appui disabled:pointer-events-none disabled:opacity-desactive";

const VARIANTES: Record<VarianteBouton, string> = {
  doux: "border border-arete-controle bg-surface-taillee px-moyen text-encre-corps hover:border-arete-survol hover:bg-surface-selection hover:text-encre-titre",
  plein:
    "border border-transparent bg-accent-plein px-large shadow-action text-encre-sur-plein hover:bg-accent-plein-survol",
  fantome:
    "border border-transparent px-serre text-encre-second hover:text-encre-titre",
  icone:
    "w-controle border border-transparent text-encre-second hover:bg-surface-effleuree hover:text-accent",
};

/** Button of the art direction. Never the system chrome. */
export const Bouton = forwardRef<HTMLButtonElement, BoutonProps>(
  (
    { variante = "doux", icone, children, className, type = "button", ...rest },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      data-variante={variante}
      className={cx(BASE, VARIANTES[variante], className)}
      {...rest}
    >
      {icone}
      {variante !== "icone" && children}
    </button>
  ),
);
Bouton.displayName = "Bouton";
