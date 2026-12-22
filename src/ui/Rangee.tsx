import { usePreferenceList } from "./preferences";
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
 * `<label>`: a click on the text sets the control, named by the label and
 * described by the help. Around anything else (a button that opens something, several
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
  const preference = usePreferenceList();
  const padding = preference ? "py-large" : "px-large py-moyen";
  const idAide = useId();
  const idControle = useId();
  const texte = (
    <span
      className={cx(
        "flex min-w-0 flex-col gap-fin",
        !libre && "flex-1",
        !libre && aide && "basis-libelle",
        desactive && "opacity-desactive",
      )}
    >
      <span
        id={id}
        className={
          preference
            ? "text-nom font-medium text-encre-titre"
            : "text-corps font-medium text-encre-titre"
        }
      >
        {libelle}
      </span>
      {aide && (
        <span id={idAide} className="text-corps text-encre-second">
          {aide}
        </span>
      )}
    </span>
  );
  if (libre) {
    return (
      <div className={cx("flex flex-col gap-petit", padding)}>
        {texte}
        {children}
      </div>
    );
  }
  const classes =
    "flex flex-wrap items-center justify-between gap-x-moyen gap-y-petit " +
    padding;
  // The label alone names the control, the help describes it: read once,
  // after the name (audit A11Y-12).
  const description = aide ? idAide : undefined;
  const nomme = (props: Record<string, unknown>) =>
    props["aria-label"] !== undefined || props["aria-labelledby"] !== undefined;
  if (estSaisie(children)) {
    const saisie = children as ReactElement<Record<string, unknown>>;
    return (
      <label className={classes}>
        {texte}
        <span className="ml-auto flex max-w-full shrink-0 items-center gap-petit">
          {cloneElement(saisie, {
            ...(!nomme(saisie.props) && { "aria-labelledby": id }),
            "aria-describedby":
              [saisie.props["aria-describedby"], description]
                .filter(Boolean)
                .join(" ") || undefined,
          })}
        </span>
      </label>
    );
  }
  // A single button keeps the row's text in its name, as the label gave it,
  // followed by its own words ("Prise en main… Revoir").
  const seul =
    isValidElement<Record<string, unknown>>(children) &&
    children.type !== Fragment &&
    // A plain value (the version) has no role: a name on it is not read.
    children.type !== "span" &&
    !nomme(children.props)
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          id: (children.props.id as string | undefined) ?? idControle,
          "aria-labelledby": `${id} ${(children.props.id as string | undefined) ?? idControle}`,
          "aria-describedby": children.props["aria-describedby"] ?? description,
        })
      : null;
  const controle = children && (
    <span className="ml-auto flex max-w-full shrink-0 items-center gap-petit">
      {seul ?? children}
    </span>
  );
  return (
    <div
      role={children && !seul ? "group" : undefined}
      aria-labelledby={children && !seul ? id : undefined}
      aria-describedby={children && !seul ? description : undefined}
      className={classes}
    >
      {texte}
      {controle}
    </div>
  );
};
