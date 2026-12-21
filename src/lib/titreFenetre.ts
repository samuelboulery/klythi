import { useEffect } from "react";

/**
 * Names the window after what it shows ("Réunions, Klythi"): a screen reader
 * reads the document's title when the window takes the focus (WCAG 2.4.2).
 */
export const useTitreFenetre = (titre: string) => {
  useEffect(() => {
    document.title = `${titre}, Klythi`;
  }, [titre]);
};
