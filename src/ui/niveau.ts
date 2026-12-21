import { createContext, useContext } from "react";

/** Level of a heading a primitive draws: 2 under a page's title, 3 deeper. */
export type NiveauTitre = 2 | 3 | 4;

/**
 * The level the captions below take (`Legende`, `Groupe`, `EtatVide`), so
 * the outline follows the page (audit A11Y-08). `Dialogue` and `Feuille`,
 * titled by an h2, set 3; so does a screen around the content of its own h2
 * sections: `<NiveauTitres value={3}>`.
 */
const Niveau = createContext<NiveauTitre>(2);
export const NiveauTitres = Niveau.Provider;

/** `niveau` when given, else the one around. */
export const useBaliseTitre = (niveau?: NiveauTitre): `h${NiveauTitre}` => {
  const autour = useContext(Niveau);
  return `h${niveau ?? autour}`;
};
