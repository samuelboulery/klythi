import { usePreferenceList } from "./preferences";
import { useId, type ReactNode } from "react";
import { Legende } from "./Legende";
import type { NiveauTitre } from "./niveau";

export interface GroupeProps {
  titre?: string;
  /** Flat library rows share the page background. */
  liste?: boolean;
  /** `Rangee` children. A hairline is drawn between two of them. */
  children: ReactNode;
  /** Explanation under the group, in place of a footer. */
  note?: ReactNode;
  /** What the group is about, under its title (a note goes under the group). */
  intro?: ReactNode;
  /** Controls at the end of the title's line, such as the list's order. */
  actions?: ReactNode;
  /** Heading level of `titre`, as `Legende`. */
  niveau?: NiveauTitre;
}

/**
 * One carved surface for a whole list of rows. Never one card per row: the
 * edge marks a change of nature, not a change of line.
 */
export const Groupe = ({
  titre,
  liste = false,
  children,
  note,
  intro,
  actions,
  niveau,
}: GroupeProps) => {
  const id = useId();
  const preference = usePreferenceList();
  const legende = titre ? (
    <Legende id={id} niveau={niveau}>
      {titre}
    </Legende>
  ) : null;
  return (
    <section
      aria-labelledby={titre ? id : undefined}
      className={
        preference
          ? "flex w-full flex-col gap-moyen"
          : "flex w-full flex-col gap-petit"
      }
    >
      {actions ? (
        <div className="flex flex-wrap items-center justify-between gap-moyen">
          {legende ?? <span />}
          <div className="flex items-center gap-petit">{actions}</div>
        </div>
      ) : (
        legende
      )}
      {intro && <p className="text-corps text-encre-second">{intro}</p>}
      <div
        className={
          preference
            ? "flex min-w-0 flex-col divide-y divide-arete-filet border-y border-arete-filet"
            : liste
              ? "flex flex-col divide-y divide-arete-filet border-b border-arete-filet"
              : "surface-taillee flex flex-col rounded-carte [&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:top-0 [&>*+*]:before:right-0 [&>*+*]:before:left-large [&>*+*]:before:h-px [&>*+*]:before:bg-arete-filet"
        }
      >
        {children}
      </div>
      {note && <p className="text-corps text-encre-second">{note}</p>}
    </section>
  );
};
