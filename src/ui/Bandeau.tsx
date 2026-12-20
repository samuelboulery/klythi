import type { ReactNode } from "react";
import { Icone } from "./icones/Icone";

export interface BandeauProps {
  /** The fact. A failed command is shown here, never swallowed. */
  message: string;
  /**
   * `alerte` (default): something failed or blocks, `role="alert"` and the
   * warning triangle. `info`: an invitation or a proposal, `role="status"`
   * (read when polite) and no triangle.
   */
  ton?: "alerte" | "info";
  /** Replaces the glyph: the triangle of an alert, nothing for an info. */
  icone?: ReactNode;
  /** The button that settles it. */
  actions?: ReactNode;
}

/**
 * Strip at the top of a page. Never a color alone: the art direction has no
 * red, the glyph and the contrast carry an alert.
 */
export const Bandeau = ({
  message,
  ton = "alerte",
  icone,
  actions,
}: BandeauProps) => (
  <div
    role={ton === "alerte" ? "alert" : "status"}
    className="flex items-center gap-petit rounded-controle border border-arete-bandeau bg-surface-repos px-moyen py-petit text-encre-titre"
  >
    {icone ??
      (ton === "alerte" && (
        <Icone symbole="exclamationmark.triangle" cote={14} />
      ))}
    <p className="min-w-0 flex-1 select-text text-corps">{message}</p>
    {actions && (
      <div className="flex shrink-0 items-center gap-petit">{actions}</div>
    )}
  </div>
);
