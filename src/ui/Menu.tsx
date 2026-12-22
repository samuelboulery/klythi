import {
  Fragment,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { usePressAway } from "@/hooks/usePressAway";
import { cx } from "./cx";
import { Icone } from "./icones/Icone";

export interface ElementMenu {
  libelle: string;
  action: () => void;
  icone?: ReactNode;
  desactive?: boolean;
  /** One line under the label, in second ink: what the entry does to what. */
  aide?: string;
  /** A hairline above the entry: it opens another group (UI audit PE14). */
  separe?: boolean;
}

export interface MenuProps {
  /** Text of the button, and its accessible name when `icone` is set. */
  titre: string;
  /** Glyph alone, without a chevron: the "more" button of a row. */
  icone?: ReactNode;
  elements: ElementMenu[];
  /** Side of the button the list is aligned on. */
  alignement?: "gauche" | "droite";
  /** What the button shows instead of `titre`, before its chevron. */
  declencheur?: ReactNode;
  /** The button and its list take the width of their parent. */
  pleineLargeur?: boolean;
  /**
   * Opens above whatever the room under it: a button at the foot of a
   * window that ends there (the tray panel).
   */
  versLeHaut?: boolean;
}

/** Where the list opens, and how tall it may be before it scrolls. */
interface Pose {
  versLeHaut: boolean;
  hauteur: number;
  /** Room from the button's anchored side to the far edge. */
  largeur: number;
}

/** The corner the list grows from: the one that touches its button. */
const ORIGINES = {
  bas: { gauche: "origin-top-left", droite: "origin-top-right" },
  haut: { gauche: "origin-bottom-left", droite: "origin-bottom-right" },
} as const;

/** Room kept between the list and the edge that would cut it. */
const MARGE = 8;
/**
 * The list opens under its button, or above when the room under it is too
 * short for its entries and there is more above. The edge is the window's,
 * or that of the nearest ancestor that clips (a sheet, a scrolling column):
 * past it the entries could not be reached.
 */
const poser = (
  bouton: HTMLElement,
  elements: ElementMenu[],
  alignement: "gauche" | "droite",
  forcerHaut = false,
): Pose => {
  const r = bouton.getBoundingClientRect();
  let haut = 0;
  let bas = window.innerHeight;
  let gauche = 0;
  let droite = window.innerWidth;
  for (let e = bouton.parentElement; e; e = e.parentElement) {
    const style = getComputedStyle(e);
    const cadre = e.getBoundingClientRect();
    if (style.overflowY !== "visible") {
      haut = Math.max(haut, cadre.top);
      bas = Math.min(bas, cadre.bottom);
    }
    if (style.overflowX !== "visible") {
      gauche = Math.max(gauche, cadre.left);
      droite = Math.min(droite, cadre.right);
    }
  }
  const dessous = bas - r.bottom - MARGE;
  const dessus = r.top - haut - MARGE;
  // The list does not exist yet. An entry is a control high, as the button
  // (28, 32 on Windows), and one with a help line about twice that.
  const entree = r.height;
  const lignes = elements.reduce((n, e) => n + (e.aide ? 2 : 1), 0);
  const besoin = lignes * entree + MARGE;
  const versLeHaut = forcerHaut || (dessous < besoin && dessus > dessous);
  return {
    versLeHaut,
    hauteur: Math.max(versLeHaut ? dessus : dessous, entree * 2),
    // A long entry wraps rather than leave the window (the tray panel's
    // ⋯, right-aligned near its left edge).
    largeur: Math.max(
      alignement === "droite"
        ? r.right - gauche - MARGE
        : droite - r.left - MARGE,
      entree * 4,
    ),
  };
};

/** Menu of actions: the surface of a picker and a chevron saying it opens. */
export const Menu = ({
  titre,
  icone,
  elements,
  alignement = "gauche",
  declencheur,
  pleineLargeur = false,
  versLeHaut = false,
}: MenuProps) => {
  const [ouvert, setOuvert] = useState(false);
  const [pose, setPose] = useState<Pose>({
    versLeHaut: false,
    hauteur: 0,
    largeur: 0,
  });
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const cadre = useRef<HTMLDivElement>(null);
  const id = useId();
  usePressAway(ouvert, racine, () => setOuvert(false));

  // A list taller than its room scrolls: cut it in the middle of an entry, so
  // that half of the next one shows there is more, never a sliver of it.
  useLayoutEffect(() => {
    const menu = cadre.current;
    if (!ouvert || !menu || menu.scrollHeight <= pose.hauteur) return;
    // Entries are placed inside the edge; the height counts it too.
    const bords = menu.offsetHeight - menu.clientHeight;
    let coupe = 0;
    for (const entree of menu.querySelectorAll<HTMLElement>(
      '[role="menuitem"]',
    )) {
      const milieu = entree.offsetTop + entree.offsetHeight / 2;
      if (milieu + bords > pose.hauteur) break;
      coupe = milieu;
    }
    if (coupe > 0) menu.style.maxHeight = `${coupe + bords}px`;
  }, [ouvert, pose]);

  const entrees = () =>
    Array.from(
      racine.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not(:disabled)',
      ) ?? [],
    );
  const ouvrir = (dernier = false) => {
    if (bouton.current)
      setPose(poser(bouton.current, elements, alignement, versLeHaut));
    setOuvert(true);
    requestAnimationFrame(() => {
      const liste = entrees();
      liste[dernier ? liste.length - 1 : 0]?.focus();
    });
  };
  const fermer = () => {
    setOuvert(false);
    bouton.current?.focus();
  };
  const naviguer = (e: KeyboardEvent) => {
    const liste = entrees();
    const index = liste.indexOf(document.activeElement as HTMLElement);
    const cibles: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: liste.length - 1,
    };
    if (e.key === "Escape") {
      // Without preventDefault the <dialog> of a sheet still gets its
      // cancel and closes with the menu.
      e.preventDefault();
      e.stopPropagation();
      fermer();
    } else if (e.key === "Tab") {
      setOuvert(false);
    } else if (e.key in cibles) {
      e.preventDefault();
      liste[(cibles[e.key] + liste.length) % liste.length]?.focus();
    }
  };

  return (
    <div
      ref={racine}
      className={cx(
        "relative inline-flex",
        pleineLargeur ? "w-full" : "shrink-0",
      )}
    >
      <button
        ref={bouton}
        type="button"
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-controls={ouvert ? id : undefined}
        aria-label={icone ? titre : undefined}
        onClick={() => (ouvert ? setOuvert(false) : ouvrir())}
        onKeyDown={(e) => {
          // The focus reaches the list a frame after it opens: until then
          // the button is the one that hears Escape.
          if (ouvert && e.key === "Escape") naviguer(e);
          else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            ouvrir(e.key === "ArrowUp");
          }
        }}
        className={cx(
          "focus-contour mouvement-doux inline-flex h-controle cursor-pointer items-center whitespace-nowrap rounded-controle border text-corps font-medium transition-colors hover:border-arete-survol hover:bg-surface-survol",
          icone
            ? "w-controle justify-center border-transparent text-encre-second"
            : "gap-petit border-arete-controle bg-surface-taillee pr-petit pl-moyen text-encre-corps",
          pleineLargeur && "w-full",
        )}
      >
        {icone ?? (
          <>
            {declencheur ?? titre}
            <Icone
              symbole="chevron.down"
              cote={16}
              className="text-encre-second"
            />
          </>
        )}
      </button>
      {ouvert && (
        <div
          ref={cadre}
          id={id}
          role="menu"
          aria-label={titre}
          onKeyDown={naviguer}
          className={cx(
            "surface-taillee absolute z-menu flex min-w-45 animate-flottant flex-col overflow-y-auto rounded-ligne p-serre shadow-flottant",
            pose.versLeHaut
              ? "bottom-[calc(100%+var(--spacing-serre))]"
              : "top-[calc(100%+var(--spacing-serre))]",
            pleineLargeur
              ? "inset-x-0"
              : alignement === "droite"
                ? "right-0 w-max"
                : "left-0 w-max",
            ORIGINES[pose.versLeHaut ? "haut" : "bas"][alignement],
          )}
          style={{
            maxHeight: pose.hauteur,
            maxWidth: pleineLargeur ? undefined : pose.largeur,
          }}
        >
          {elements.map((element, rang) => (
            // By rank: two modes or people may share a name (audit FE6).
            <Fragment key={rang}>
              {element.separe && rang > 0 && (
                <div
                  role="separator"
                  className="mx-petit my-serre h-px shrink-0 bg-arete-filet"
                />
              )}
              <button
                type="button"
                role="menuitem"
                disabled={element.desactive}
                // The help line is part of the name (what it does to what) and
                // also its description, read after a pause.
                aria-describedby={
                  element.aide ? `${id}-aide-${rang}` : undefined
                }
                onClick={() => {
                  fermer();
                  element.action();
                }}
                className="flex min-h-controle cursor-pointer items-center gap-petit rounded-controle px-petit py-serre text-left text-corps text-encre-corps focus-contour shrink-0 hover:bg-surface-survol hover:text-encre-titre focus-visible:bg-surface-survol focus-visible:text-encre-titre disabled:pointer-events-none disabled:opacity-desactive"
              >
                {element.icone}
                {element.aide ? (
                  <span className="flex flex-col py-serre">
                    {element.libelle}
                    <span
                      id={`${id}-aide-${rang}`}
                      className="text-encre-second"
                    >
                      {element.aide}
                    </span>
                  </span>
                ) : (
                  element.libelle
                )}
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
};
