import { useId, type ReactNode } from "react";
import { Legende } from "./Legende";

export interface GroupeProps {
  titre?: string;
  /** `Rangee` children. A hairline is drawn between two of them. */
  children: ReactNode;
  /** Explanation under the group, in place of a footer. */
  note?: ReactNode;
  /** What the group is about, under its title (a note goes under the group). */
  intro?: ReactNode;
  /** Controls at the end of the title's line, such as the list's order. */
  actions?: ReactNode;
}

/**
 * One carved surface for a whole list of rows. Never one card per row: the
 * edge marks a change of nature, not a change of line.
 */
export const Groupe = ({
  titre,
  children,
  note,
  intro,
  actions,
}: GroupeProps) => {
  const id = useId();
  return (
    <section
      aria-labelledby={titre ? id : undefined}
      className="flex w-full flex-col gap-petit"
    >
      {actions ? (
        <div className="flex items-end justify-between gap-moyen">
          {titre ? <Legende id={id}>{titre}</Legende> : <span />}
          <div className="flex items-center gap-petit">{actions}</div>
        </div>
      ) : (
        titre && <Legende id={id}>{titre}</Legende>
      )}
      {intro && <p className="text-corps text-encre-second">{intro}</p>}
      <div className="surface-taillee flex flex-col rounded-carte [&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:top-0 [&>*+*]:before:right-0 [&>*+*]:before:left-large [&>*+*]:before:h-px [&>*+*]:before:bg-arete-filet">
        {children}
      </div>
      {note && <p className="text-corps text-encre-second">{note}</p>}
    </section>
  );
};
