import { useEffect, useRef, type ReactNode } from "react";
import { useTitreFenetre } from "@/lib/titreFenetre";
import { cx } from "./cx";
import { Icone } from "./icones/Icone";

export interface EntetePageProps {
  titre: string;
  sousTitre?: string;
  /**
   * Controls at the window's right edge, on the title's first line: the
   * same place on every screen. At most one `Bouton variante="plein"`: the
   * main action of the page.
   */
  actions?: ReactNode;
  /**
   * Name of the list this screen was opened from, shown above the title. A
   * screen with one is a detail: its title takes the focus when it appears,
   * so a screen reader says where the user landed (WCAG 2.4.3).
   */
  retour?: { libelle: string; action: () => void };
}

/**
 * Screen header: large title in the content. It spans the window whatever
 * the content's width, and names the window (`document.title`).
 */
export const EntetePage = ({
  titre,
  sousTitre,
  actions,
  retour,
}: EntetePageProps) => {
  const refTitre = useRef<HTMLHeadingElement>(null);
  const detail = retour !== undefined;
  useTitreFenetre(titre);
  useEffect(() => {
    if (detail) refTitre.current?.focus({ preventScroll: true });
  }, [detail]);
  return (
    <header
      data-entete-page
      className="@container mx-auto w-full max-w-[calc(var(--spacing-colonne)+2*var(--spacing-gouttiere))] shrink-0 px-gouttiere pt-bloc pb-page max-ample:pb-large [@media(max-height:500px)]:pb-petit"
    >
      {/* Compact window: the actions go under the title instead of
          squeezing it into a column of single words. */}
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-serre @max-[680px]:grid-cols-1 @max-[680px]:gap-y-petit">
        <div className="contents">
          {retour && (
            <button
              type="button"
              onClick={retour.action}
              className="focus-contour absolute -top-6 left-0 flex h-6 cursor-pointer items-center gap-fin rounded-controle text-corps text-encre-second hover:text-encre-titre"
            >
              <Icone symbole="chevron.left" cote={12} />
              {retour.libelle}
            </button>
          )}
          <h1
            ref={refTitre}
            tabIndex={detail ? -1 : undefined}
            // A detail's title is the user's: two lines at most, whole on
            // hover (UI audit ET21).
            title={detail ? titre : undefined}
            className={cx(
              "text-titre-page text-encre-titre outline-none",
              detail && "line-clamp-2",
              !actions &&
                !detail &&
                "@[680px]:flex @[680px]:min-h-controle @[680px]:items-center",
            )}
          >
            {titre}
          </h1>
          {sousTitre && (
            <p
              className={cx(
                "col-span-full text-chapeau text-encre-second",
                !detail && "[@media(max-height:500px)]:sr-only",
              )}
            >
              {sousTitre}
            </p>
          )}
        </div>
        {actions && (
          <div className="col-start-2 row-start-1 ml-moyen flex items-center gap-petit @max-[680px]:col-auto @max-[680px]:row-auto @max-[680px]:ml-0 @max-[680px]:flex-wrap">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
};
