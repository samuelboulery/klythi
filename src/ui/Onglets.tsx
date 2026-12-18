import { useRef, type KeyboardEvent } from "react";
import { cx } from "./cx";

export interface OptionOnglet<T extends string> {
  valeur: T;
  libelle: string;
}

export interface OngletsProps<T extends string> {
  options: OptionOnglet<T>[];
  valeur: T;
  onChange: (valeur: T) => void;
  /** Accessible name of the set. */
  "aria-label": string;
  /**
   * Drawn as one bordered control, the height of a picker: for a filter
   * among pickers (UI audit RA8), where loose tabs read as another style.
   */
  encadre?: boolean;
}

/** Tabs: the active one is lighter, never of another color. Arrows move. */
export const Onglets = <T extends string>({
  options,
  valeur,
  onChange,
  encadre = false,
  ...rest
}: OngletsProps<T>) => {
  const liste = useRef<HTMLDivElement>(null);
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
      role="tablist"
      className={cx(
        "flex w-fit shrink-0",
        encadre
          ? "h-controle items-stretch rounded-controle border border-arete-champ bg-surface-repos"
          : "gap-serre",
      )}
      {...rest}
    >
      {options.map((option, index) => {
        const actif = option.valeur === valeur;
        return (
          <button
            key={option.valeur}
            type="button"
            role="tab"
            aria-selected={actif}
            tabIndex={actif ? 0 : -1}
            onClick={() => onChange(option.valeur)}
            onKeyDown={(e) => deplacer(e, index)}
            className={cx(
              "focus-contour mouvement-vif cursor-pointer whitespace-nowrap px-moyen text-corps transition-colors hover:brightness-125",
              encadre ? "rounded-icone" : "h-controle rounded-controle",
              actif
                ? "bg-surface-selection font-medium text-encre-titre"
                : encadre
                  ? "text-encre-second"
                  : "bg-surface-onglet text-encre-second",
            )}
          >
            {option.libelle}
          </button>
        );
      })}
    </div>
  );
};
