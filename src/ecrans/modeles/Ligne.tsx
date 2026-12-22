import type { ReactNode } from "react";
import { Icone } from "@/ui";
import { PixelTile } from "@/ui/PixelTile";

/**
 * A row of a model list: name and facts on the left, actions on the right.
 * A check on the name line marks the current model. The recommendation
 * and facts read in body ink, the benchmark in secondary ink (HV-07).
 */
export const Ligne = ({
  nom,
  activeLabel,
  detail,
  apercu,
  children,
  bas,
}: {
  nom: string;
  activeLabel?: string;
  detail?: string;
  /** What helps to choose, or why an action is missing: one more line. */
  apercu?: string;
  /** The actions. */
  children?: ReactNode;
  /** Full-width content under the row (progress). */
  bas?: ReactNode;
}) => (
  <div className="flex flex-col gap-petit py-large">
    <div className="flex flex-wrap items-center justify-between gap-large">
      <span className="flex flex-1 basis-libelle min-w-0 items-center gap-large">
        <PixelTile seed={nom} />
        <span className="flex min-w-0 flex-1 flex-col gap-demi [overflow-wrap:anywhere]">
          <span className="flex flex-wrap items-center gap-x-petit gap-y-fin">
            <span className="text-nom font-medium text-encre-titre">{nom}</span>
            {activeLabel && (
              <span className="ml-auto inline-flex items-center gap-fin text-corps font-medium text-succes">
                <Icone symbole="checkmark" cote={15} />
                {activeLabel}
              </span>
            )}
          </span>
          {detail && (
            <span className="text-corps text-encre-corps">{detail}</span>
          )}
          {apercu && (
            <span className="text-corps text-encre-second">{apercu}</span>
          )}
        </span>
      </span>
      {children && (
        <span className="ml-auto flex flex-wrap items-center gap-petit [&>button:first-of-type]:text-accent">
          {children}
        </span>
      )}
    </div>
    {bas}
  </div>
);
