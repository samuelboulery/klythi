import { useEffect, useRef, type ReactNode } from "react";
import { Icone } from "./icones/Icone";

export interface EntetePageProps {
  titre: string;
  sousTitre?: string;
  /**
   * Controls on the right, their bottom on the subtitle's baseline. At most
   * one `Bouton variante="plein"`: the main action of the page.
   */
  actions?: ReactNode;
  /**
   * Name of the list this screen was opened from, shown above the title. A
   * screen with one is a detail: its title takes the focus when it appears,
   * so a screen reader says where the user landed (WCAG 2.4.3).
   */
  retour?: { libelle: string; action: () => void };
  /** Bounds the header to the page's reading width. */
  large?: boolean;
}

/** Screen header: large title in the content, the window has no title. */
export const EntetePage = ({
  titre,
  sousTitre,
  actions,
  retour,
  large = false,
}: EntetePageProps) => {
  const refTitre = useRef<HTMLHeadingElement>(null);
  const detail = retour !== undefined;
  useEffect(() => {
    if (detail) refTitre.current?.focus({ preventScroll: true });
  }, [detail]);
  return (
    <header data-entete-page className="shrink-0 px-page pt-chapitre pb-page">
      <div
        className={
          large
            ? "relative flex items-end"
            : "relative flex max-w-colonne items-end"
        }
      >
        <div className="flex min-w-0 flex-1 flex-col gap-serre">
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
            className="text-titre-page text-encre-titre outline-none"
          >
            {titre}
          </h1>
          {sousTitre && (
            <p className="max-w-150 text-corps leading-[19px] text-encre-second">
              {sousTitre}
            </p>
          )}
        </div>
        {actions && (
          <div className="ml-moyen flex shrink-0 items-center gap-petit">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
};
