import { useEffect, useRef, type ReactNode } from "react";
import { useTitreFenetre } from "@/lib/titreFenetre";
import { cx } from "./cx";
import { Icone } from "./icones/Icone";

export interface EntetePageProps {
  titre: string;
  sousTitre?: string;
  /**
   * Controls at the window's right edge, on the subtitle's first line: the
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
      className="shrink-0 px-page pt-chapitre pb-page max-ample:pt-bloc max-ample:pb-large"
    >
      {/* Compact window: the actions go under the title instead of
          squeezing it into a column of single words. */}
      <div className="relative flex items-start max-ample:flex-wrap max-ample:gap-y-moyen">
        <div className="flex min-w-0 flex-1 flex-col gap-serre max-ample:basis-full">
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
            )}
          >
            {titre}
          </h1>
          {sousTitre && (
            <p className="max-w-150 text-chapeau text-encre-second">
              {sousTitre}
            </p>
          )}
        </div>
        {actions && (
          <div
            className={cx(
              "ml-moyen flex shrink-0 items-center gap-petit max-ample:mt-0 max-ample:ml-0 max-ample:shrink max-ample:flex-wrap",
              // The title's own line high: a longer subtitle moves nothing.
              sousTitre && "mt-bloc",
            )}
          >
            {actions}
          </div>
        )}
      </div>
    </header>
  );
};
