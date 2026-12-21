import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export interface LigneListeProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "className"
> {
  /** One line, centred: a dictation. Without it, two lines on the first one's baseline. */
  uneLigne?: boolean;
  /** Tighter, for rows of text inside a group: notes, passages of an answer. */
  compacte?: boolean;
  /**
   * Buttons over the row's end, shown under the pointer and on keyboard
   * focus. Leave them room in the row (an empty `w-controle` span), or hide
   * what they cover with `group-hover:opacity-0`.
   */
  actions?: ReactNode;
  /** Keeps the actions shown: a "copied" check. */
  actionsVisibles?: boolean;
  /**
   * What the row shows, in reading order. It names the button: no
   * `aria-label` that would hide part of it (audit A11Y-04).
   */
  children: ReactNode;
}

/**
 * A row of a list that opens something: a dictation, a project, a meeting,
 * a note. The whole row is one button, its actions sit on top of its end.
 */
export const LigneListe = ({
  uneLigne = false,
  compacte = false,
  actions,
  actionsVisibles = false,
  children,
  ...bouton
}: LigneListeProps) => (
  <div className="group relative">
    <button
      type="button"
      {...bouton}
      className={cx(
        "focus-contour mouvement-doux flex w-full cursor-pointer gap-moyen rounded-carte px-large text-left transition-colors hover:bg-surface-effleuree",
        compacte
          ? "items-baseline py-petit"
          : uneLigne
            ? "min-h-10 items-center py-moyen"
            : "min-h-12 items-baseline py-moyen",
      )}
    >
      {children}
    </button>
    {actions && (
      <div
        className={cx(
          "mouvement-doux absolute inset-y-0 right-large flex items-center gap-petit transition-opacity",
          actionsVisibles
            ? "opacity-100"
            : "pointer-events-none opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100",
        )}
      >
        {actions}
      </div>
    )}
  </div>
);
