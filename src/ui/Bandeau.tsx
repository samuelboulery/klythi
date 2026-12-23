import type { ReactNode } from "react";
import { DetailTechnique } from "./DetailTechnique";
import { cx } from "./cx";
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
  /**
   * What the backend said, English: folded under the message, never in it
   * (audit ET1, ET8).
   */
  detail?: string | null;
}

/**
 * An alert always carries a label and a glyph in addition to its color.
 */
export const Bandeau = ({
  message,
  ton = "alerte",
  icone,
  actions,
  detail,
}: BandeauProps) => (
  <div
    role={ton === "alerte" ? "alert" : "status"}
    className={cx(
      "flex gap-petit rounded-controle border border-arete-bandeau bg-surface-repos px-moyen py-petit text-encre-titre",
      detail ? "items-start" : "items-center",
    )}
  >
    {icone ??
      (ton === "alerte" && (
        <Icone
          symbole="exclamationmark.triangle"
          cote={18}
          className="text-erreur"
        />
      ))}
    {detail ? (
      <div className="flex min-w-0 flex-1 flex-col gap-serre">
        <p className="select-text text-corps">{message}</p>
        <DetailTechnique texte={detail} />
      </div>
    ) : (
      <p className="min-w-0 flex-1 select-text text-corps">{message}</p>
    )}
    {actions && (
      <div className="flex shrink-0 items-center gap-petit">{actions}</div>
    )}
  </div>
);
