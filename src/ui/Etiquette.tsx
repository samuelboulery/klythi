import type { ReactNode } from "react";
import { cx } from "./cx";

export interface EtiquetteProps {
  children: ReactNode;
  /**
   * The small windows (HUD, carnet): the label takes their text role,
   * given in `className` (the HUD's 12 px role), in place of `text-corps`.
   */
  compacte?: boolean;
  /** Placement only: `shrink-0`, `truncate`, `max-w-30`, `tabular-nums`. */
  className?: string;
}

/**
 * A small category next to a name: a tag, a word type, "Recommended", the
 * mode in the HUD, a count. One drawing for all of them (UI audit HV-15):
 * a key's radius on the resting fill, body ink. Not a button, not a link.
 */
export const Etiquette = ({
  children,
  compacte = false,
  className,
}: EtiquetteProps) => (
  <span
    className={cx(
      "whitespace-nowrap rounded-touche bg-surface-repos px-demi py-fin text-encre-corps",
      !compacte && "text-corps",
      className,
    )}
  >
    {children}
  </span>
);
