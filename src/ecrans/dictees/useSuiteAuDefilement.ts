import { useEffect, useRef } from "react";

/**
 * Asks for the next page once `cible` (the "Afficher plus" button) scrolls
 * into view, so the history loads as it is read. The button stays for the
 * keyboard and for a window without `IntersectionObserver`.
 *
 * `cle` changes with each page: observing again then tells whether the
 * button is still in view, as on a tall window where a page does not fill
 * the list.
 */
export const useSuiteAuDefilement = (
  actif: boolean,
  cle: number,
  suite: () => void,
) => {
  const cible = useRef<HTMLDivElement | null>(null);
  const suiteRef = useRef(suite);
  suiteRef.current = suite;

  useEffect(() => {
    const element = cible.current;
    if (!actif || !element || typeof IntersectionObserver === "undefined")
      return;
    const observateur = new IntersectionObserver((entrees) => {
      if (entrees.some((e) => e.isIntersecting)) suiteRef.current();
    });
    observateur.observe(element);
    return () => observateur.disconnect();
  }, [actif, cle]);

  return cible;
};
