import type { ReactNode } from "react";
import { Etiquette } from "@/ui";

/**
 * A row of a model list: name and facts on the left, actions on the right.
 * Not a `Rangee` (a label): it holds several buttons. What decides (in use,
 * recommended) is a label next to the name; the facts read in body ink, the
 * preview in faint ink (UI audit HV-07).
 */
export const Ligne = ({
  nom,
  etiquettes = [],
  detail,
  apercu,
  children,
  bas,
}: {
  nom: string;
  /** The words that decide: "In use", "Recommended". */
  etiquettes?: string[];
  detail?: string;
  /** What helps to choose, or why an action is missing: one more line. */
  apercu?: string;
  /** The actions. */
  children?: ReactNode;
  /** Full-width content under the row (progress). */
  bas?: ReactNode;
}) => (
  <div className="flex flex-col gap-petit px-large py-large">
    <div className="flex items-center justify-between gap-moyen">
      <span className="flex min-w-0 flex-col gap-fin">
        <span className="flex flex-wrap items-center gap-x-petit gap-y-fin">
          <span className="text-nom font-medium text-encre-titre">{nom}</span>
          {etiquettes.map((e) => (
            <Etiquette key={e}>{e}</Etiquette>
          ))}
        </span>
        {detail && (
          <span className="text-corps text-encre-corps">{detail}</span>
        )}
        {apercu && (
          <span className="text-corps text-encre-second">{apercu}</span>
        )}
      </span>
      {children && (
        <span className="flex shrink-0 items-center gap-petit">{children}</span>
      )}
    </div>
    {bas}
  </div>
);
