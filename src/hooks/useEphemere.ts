import { useEffect, useState } from "react";

/** How long a click's result such as "Copié" stays (PanneauMenu.swift). */
export const DUREE_EPHEMERE_MS = 1500;

/**
 * A value that goes back to null by itself after `ms`: the row a click just
 * copied, a result shown beside its button.
 */
export const useEphemere = <T>(ms = DUREE_EPHEMERE_MS) => {
  const [valeur, setValeur] = useState<T | null>(null);
  useEffect(() => {
    if (valeur === null) return;
    const minuteur = setTimeout(() => setValeur(null), ms);
    return () => clearTimeout(minuteur);
  }, [valeur, ms]);
  return [valeur, setValeur] as const;
};
