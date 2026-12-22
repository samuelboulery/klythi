import {
  forwardRef,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cx } from "./cx";

const SURFACE =
  "focus-contour mouvement-doux rounded-controle border bg-surface-repos text-encre-corps transition-colors placeholder:text-encre-second disabled:opacity-desactive";

export interface ChampTexteProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Refused entry: the edge turns to full ink. Say why next to the field. */
  invalide?: boolean;
  /**
   * The small windows (the notebook): the field takes their text role, given
   * in `className`, in place of `text-corps`.
   */
  compacte?: boolean;
}

/** Single-line field on the control surface. Give it a width (`className="w-55"`). */
export const ChampTexte = forwardRef<HTMLInputElement, ChampTexteProps>(
  (
    { invalide = false, compacte = false, className, type = "text", ...rest },
    ref,
  ) => (
    <input
      ref={ref}
      type={type}
      aria-invalid={invalide || undefined}
      className={cx(
        SURFACE,
        "h-controle",
        compacte ? "px-petit" : "text-corps px-moyen",
        invalide ? "border-erreur" : "border-arete-champ",
        className,
      )}
      {...rest}
    />
  ),
);
ChampTexte.displayName = "ChampTexte";

export interface ZoneTexteProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalide?: boolean;
}

/** The same field over several lines. */
export const ZoneTexte = forwardRef<HTMLTextAreaElement, ZoneTexteProps>(
  ({ invalide = false, className, rows = 4, ...rest }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalide || undefined}
      className={cx(
        SURFACE,
        "w-full resize-y px-moyen py-petit text-corps",
        invalide ? "border-erreur" : "border-arete-champ",
        className,
      )}
      {...rest}
    />
  ),
);
ZoneTexte.displayName = "ZoneTexte";
