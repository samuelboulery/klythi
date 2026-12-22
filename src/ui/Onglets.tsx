import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { Icone } from "./icones/Icone";
import type { Symbole } from "./icones/traces";
import { cx } from "./cx";

export interface OptionOnglet<T extends string> {
  valeur: T;
  libelle: string;
  icon?: Symbole;
}

interface Commun<T extends string> {
  options: OptionOnglet<T>[];
  valeur: T;
  onChange: (valeur: T) => void;
  /** Compact segmented tabs for the notebook. */
  segmente?: boolean;
  /** Full row with the active choice underlined, even for filters. */
  underline?: boolean;
  /** Accessible name of the set. */
  "aria-label": string;
}

/**
 * Two uses. With `id`, tabs: each one shows a view, wrapped in a
 * `PanneauOnglet` of the same `id`. With `filtre`, buttons that narrow the
 * list below: one bordered control, the height of a picker, among pickers
 * (UI audit RA8). A filter has no panel, so it is not a tab (A11Y-11).
 */
export type OngletsProps<T extends string> = Commun<T> &
  ({ id: string; filtre?: false } | { filtre: true; id?: undefined });

const idOnglet = (id: string, valeur: string) => `${id}-onglet-${valeur}`;
const idPanneau = (id: string) => `${id}-panneau`;

/** Tabs or a filter: the active one is lighter, never of another color. */
export const Onglets = <T extends string>({
  options,
  valeur,
  onChange,
  id,
  filtre = false,
  segmente = false,
  underline = false,
  ...rest
}: OngletsProps<T>) => {
  const liste = useRef<HTMLDivElement>(null);
  // Tabs are one stop, where arrows move; a filter's buttons are each one.
  const deplacer = (e: KeyboardEvent, index: number) => {
    const cibles: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: options.length - 1,
    };
    if (!(e.key in cibles)) return;
    e.preventDefault();
    const suivant = (cibles[e.key] + options.length) % options.length;
    onChange(options[suivant].valeur);
    liste.current
      ?.querySelectorAll<HTMLElement>('[role="tab"]')
      [suivant]?.focus();
  };
  return (
    <div
      ref={liste}
      role={filtre ? "group" : "tablist"}
      className={cx(
        "max-w-full shrink-0",
        segmente
          ? "grid w-full grid-cols-[2fr_3fr] rounded-ligne bg-surface-repos p-serre"
          : underline
            ? "flex w-full"
            : "flex w-fit",
        !segmente &&
          (filtre && !underline
            ? "h-controle items-stretch rounded-controle border border-arete-controle bg-surface-repos p-serre"
            : "flex-wrap gap-x-large border-b border-arete-filet"),
      )}
      {...rest}
    >
      {options.map((option, index) => {
        const actif = option.valeur === valeur;
        return (
          <button
            key={option.valeur}
            type="button"
            {...(id === undefined
              ? { "aria-pressed": actif }
              : {
                  role: "tab",
                  id: idOnglet(id, option.valeur),
                  "aria-selected": actif,
                  // Only the shown view exists: the others have no panel.
                  "aria-controls": actif ? idPanneau(id) : undefined,
                  tabIndex: actif ? 0 : -1,
                  onKeyDown: (e: KeyboardEvent) => deplacer(e, index),
                })}
            onClick={() => onChange(option.valeur)}
            className={cx(
              "focus-contour mouvement-vif cursor-pointer whitespace-nowrap text-corps font-medium transition-colors hover:text-accent",
              option.icon && "inline-flex items-center gap-petit",
              segmente
                ? "h-8 rounded-controle"
                : filtre && !underline
                  ? "rounded-[calc(var(--radius-controle)-var(--spacing-serre))] px-moyen"
                  : "h-controle border-b-2",
              actif
                ? segmente
                  ? "bg-surface-taillee font-semibold text-encre-titre"
                  : filtre && !underline
                    ? "bg-surface-taillee text-accent"
                    : "border-accent text-accent"
                : "border-transparent text-encre-second",
            )}
          >
            {option.icon && <Icone symbole={option.icon} cote={18} />}
            {option.libelle}
          </button>
        );
      })}
    </div>
  );
};

export interface PanneauOngletProps {
  /** The `id` of its `Onglets`. */
  id: string;
  /** The tab shown. */
  valeur: string;
  /** Its layout: the panel stands where the view did. */
  className?: string;
  children: ReactNode;
}

/** The view of the active tab, named by it. */
export const PanneauOnglet = ({
  id,
  valeur,
  className,
  children,
}: PanneauOngletProps) => (
  <div
    role="tabpanel"
    id={idPanneau(id)}
    aria-labelledby={idOnglet(id, valeur)}
    className={className}
  >
    {children}
  </div>
);
