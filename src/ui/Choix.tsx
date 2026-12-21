import {
  useRef,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cx } from "./cx";
import { Icone } from "./icones/Icone";
import { Legende } from "./Legende";

export interface OptionChoix<T extends string> {
  valeur: T;
  /**
   * What the option shows. `carte`, `ligne`: the body, which names the
   * option. `tuile`: the preview in the frame, `libelle` under it. `icone`:
   * the glyph, `libelle` names it.
   */
  contenu: ReactNode;
  /** Name shown under a `tuile`, or the name of an `icone` (and its tooltip). */
  libelle?: string;
  /** Title of the run of options it opens (`Legende`), for a long choice. */
  groupe?: string;
  desactive?: boolean;
}

/**
 * - `carte`: a card with a drawn radio, for a choice that needs a sentence
 *   (a model, a gesture);
 * - `ligne`: a row of a short list, no radio, the choice reads by its frame;
 * - `tuile`: a framed preview and its name under it (a theme), ticked;
 * - `icone`: a square glyph, named by `libelle`.
 */
export type FormeChoix = "carte" | "ligne" | "tuile" | "icone";

export interface ChoixProps<T extends string> extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "onChange" | "role"
> {
  options: OptionChoix<T>[];
  /** The option chosen, or null while none is. */
  valeur: T | null;
  onChange: (valeur: T) => void;
  forme?: FormeChoix;
  /** `carte` only: radius 12 and padding 12, for three cards in a row. */
  compacte?: boolean;
  /** Layout of the options (a grid, a column), of each group's run if grouped. */
  className?: string;
}

/** The one look of "this option is chosen", whatever the shape (DS-04). */
const CHOISI = "border-accent bg-surface-choisie text-encre-titre";
const LIBRE = "border-arete-controle hover:border-arete-survol";

const FORMES: Record<
  FormeChoix,
  { base: string; choisi: string; libre: string }
> = {
  carte: {
    base: "flex items-start border text-left",
    choisi: CHOISI,
    libre: cx(LIBRE, "bg-surface-effleuree"),
  },
  ligne: {
    base: "flex min-h-controle items-center gap-petit rounded-controle border px-petit py-serre text-left text-corps",
    choisi: CHOISI,
    libre: "border-transparent text-encre-corps hover:bg-surface-effleuree",
  },
  tuile: {
    base: "group flex flex-col gap-demi rounded-ligne text-left",
    choisi: "",
    libre: "",
  },
  icone: {
    base: "grid size-controle place-items-center rounded-controle border",
    choisi: CHOISI,
    libre:
      "border-transparent text-encre-second hover:bg-surface-survol hover:text-encre-titre",
  },
};

/** The drawn radio of a `carte`: 16px, filled by the accent once chosen. */
const Pastille = ({ choisi }: { choisi: boolean }) => (
  <span
    aria-hidden
    data-pastille
    className={cx(
      "mouvement-vif grid size-4 shrink-0 place-items-center rounded-full border transition-colors",
      choisi
        ? "border-accent-plein bg-accent-plein"
        : "border-arete-champ bg-surface-repos",
    )}
  >
    {choisi && <span className="size-1.5 rounded-full bg-encre-sur-plein" />}
  </span>
);

/**
 * An exclusive choice: a radio group drawn the same way in every theme.
 * One option is tabbable (the chosen one, or the first); arrows move and
 * choose, Home and End jump, Space and Enter choose. Name the group with
 * `aria-label` or `aria-labelledby`.
 */
export const Choix = <T extends string>({
  options,
  valeur,
  onChange,
  forme = "carte",
  compacte = false,
  className,
  ...rest
}: ChoixProps<T>) => {
  const racine = useRef<HTMLDivElement>(null);
  const actives = options.filter((o) => !o.desactive);
  const focalisable =
    actives.find((o) => o.valeur === valeur)?.valeur ?? actives[0]?.valeur;

  const deplacer = (e: KeyboardEvent, option: OptionChoix<T>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!option.desactive) onChange(option.valeur);
      return;
    }
    const index = actives.indexOf(option);
    const cibles: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowRight: index + 1,
      ArrowUp: index - 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: actives.length - 1,
    };
    if (!(e.key in cibles) || actives.length === 0) return;
    e.preventDefault();
    const suivant = actives[(cibles[e.key] + actives.length) % actives.length];
    onChange(suivant.valeur);
    racine.current
      ?.querySelector<HTMLElement>(
        `[role="radio"][data-valeur="${CSS.escape(suivant.valeur)}"]`,
      )
      ?.focus();
  };

  const f = FORMES[forme];
  const rendre = (option: OptionChoix<T>) => {
    const choisi = option.valeur === valeur;
    return (
      <div
        key={option.valeur}
        role="radio"
        aria-checked={choisi}
        aria-disabled={option.desactive || undefined}
        aria-label={forme === "icone" ? option.libelle : undefined}
        title={forme === "icone" ? option.libelle : undefined}
        data-valeur={option.valeur}
        tabIndex={option.valeur === focalisable ? 0 : -1}
        onClick={() => !option.desactive && onChange(option.valeur)}
        onKeyDown={(e) => deplacer(e, option)}
        className={cx(
          "focus-contour mouvement-doux cursor-pointer transition-colors aria-disabled:pointer-events-none aria-disabled:opacity-desactive",
          f.base,
          forme === "carte" &&
            (compacte
              ? "gap-petit rounded-ligne p-moyen"
              : "gap-moyen rounded-carte p-large"),
          choisi ? f.choisi : f.libre,
        )}
      >
        {forme === "carte" && (
          <span className="mt-fin">
            <Pastille choisi={choisi} />
          </span>
        )}
        {forme === "tuile" ? (
          <>
            <span
              className={cx(
                "mouvement-doux relative flex h-14 overflow-hidden rounded-ligne border transition-colors",
                choisi
                  ? "border-accent shadow-[inset_0_0_0_1px_var(--color-accent-obsidienne)]"
                  : "border-arete-controle group-hover:border-arete-survol",
              )}
            >
              {option.contenu}
              {choisi && (
                <span className="absolute top-serre right-serre grid size-4 place-items-center rounded-full bg-accent-plein text-encre-sur-plein">
                  <Icone symbole="checkmark" cote={11} epaisseur={3} />
                </span>
              )}
            </span>
            <span
              className={cx(
                "text-corps",
                choisi ? "font-medium text-encre-titre" : "text-encre-corps",
              )}
            >
              {option.libelle}
            </span>
          </>
        ) : forme === "carte" ? (
          <span className="flex min-w-0 flex-1 flex-col">{option.contenu}</span>
        ) : (
          option.contenu
        )}
      </div>
    );
  };

  const groupes = options.some((o) => o.groupe !== undefined)
    ? options.reduce<{ titre?: string; options: OptionChoix<T>[] }[]>(
        (liste, o) => {
          const dernier = liste[liste.length - 1];
          if (dernier && dernier.titre === o.groupe) dernier.options.push(o);
          else liste.push({ titre: o.groupe, options: [o] });
          return liste;
        },
        [],
      )
    : null;

  return (
    <div
      ref={racine}
      role="radiogroup"
      className={groupes ? "flex flex-col gap-large" : className}
      {...rest}
    >
      {groupes
        ? groupes.map((g, i) => (
            <div key={g.titre ?? i} className="flex flex-col gap-petit">
              {g.titre !== undefined && <Legende>{g.titre}</Legende>}
              <div className={className}>{g.options.map(rendre)}</div>
            </div>
          ))
        : options.map(rendre)}
    </div>
  );
};
