import {
  cloneElement,
  Fragment,
  isValidElement,
  useId,
  type ReactElement,
  type ReactNode,
} from "react";
import { ChampTexte, ZoneTexte } from "./ChampTexte";
import { cx } from "./cx";
import { Interrupteur } from "./Interrupteur";
import { Selecteur } from "./Selecteur";

/** Controls a click on the row's text may set: never a button that opens a
 * page, a window or a file picker (audit U13). */
const SAISIES: unknown[] = [
  Interrupteur,
  Selecteur,
  ChampTexte,
  ZoneTexte,
  "input",
  "select",
  "textarea",
];

const estSaisie = (children: ReactNode) =>
  isValidElement(children) && SAISIES.includes(children.type);

export interface RangeeProps {
  libelle: string;
  /** One sentence under the label. */
  aide?: string;
  /** The control, set on the right. Without one the row is plain text. */
  children?: ReactNode;
  /** Dims the label with its control. Disable the control itself too. */
  desactive?: boolean;
  /**
   * Stacks free content under the label instead of a control on the right
   * (a list, a progress bar, several buttons).
   */
  libre?: boolean;
}

/**
 * Row of a `Groupe`: label on the left, control on the right, one gutter for
 * all. A label with help text keeps at least `libelle` of width: below it the
 * control moves under the text, still on the right, instead of squeezing it
 * into a column of single words. Around a switch, a list or a field it is a
 * `<label>`: the control takes the label as its name and a click on the text
 * sets it. Around anything else (a button that opens something, several
 * controls) it is a group named by the label, so a click on the text does
 * nothing. With `libre` it is a plain block.
 */
export const Rangee = ({
  libelle,
  aide,
  children,
  desactive = false,
  libre = false,
}: RangeeProps) => {
  const id = useId();
  const idControle = useId();
  const texte = (
    <span
      id={id}
      className={cx(
        "flex min-w-0 flex-col gap-fin",
        !libre && "flex-1",
        !libre && aide && "basis-libelle",
        desactive && "opacity-42",
      )}
    >
      <span className="text-corps text-encre-corps">{libelle}</span>
      {aide && <span className="text-corps text-encre-second">{aide}</span>}
    </span>
  );
  if (libre) {
    return (
      <div className="flex flex-col gap-petit px-large py-moyen">
        {texte}
        {children}
      </div>
    );
  }
  const classes =
    "flex flex-wrap items-center justify-between gap-x-moyen gap-y-petit px-large py-moyen";
  if (estSaisie(children)) {
    return (
      <label className={classes}>
        {texte}
        <span className="ml-auto flex shrink-0 items-center gap-petit">
          {children}
        </span>
      </label>
    );
  }
  // A single button keeps the row's text in its name, as the label gave it,
  // followed by its own words ("Prise en main… Revoir").
  const seul =
    isValidElement<Record<string, unknown>>(children) &&
    children.type !== Fragment &&
    children.props["aria-label"] === undefined &&
    children.props["aria-labelledby"] === undefined
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          id: (children.props.id as string | undefined) ?? idControle,
          "aria-labelledby": `${id} ${(children.props.id as string | undefined) ?? idControle}`,
        })
      : null;
  const controle = children && (
    <span className="ml-auto flex shrink-0 items-center gap-petit">
      {seul ?? children}
    </span>
  );
  return (
    <div
      role={children && !seul ? "group" : undefined}
      aria-labelledby={children && !seul ? id : undefined}
      className={classes}
    >
      {texte}
      {controle}
    </div>
  );
};
