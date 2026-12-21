import { useEffect } from "react";
import { create } from "zustand";
import type { Symbole } from "@/ui";

/** The sections of the main window, in sidebar order. */
export const RUBRIQUES = [
  "dictees",
  "modes",
  "transcriptions",
  "reunions",
  "vocabulaire",
  "reglages",
  "modeles",
] as const;
export type Rubrique = (typeof RUBRIQUES)[number];

/** Drawn icon of each section, as on the Mac. */
export const SYMBOLES_RUBRIQUES: Record<Rubrique, Symbole> = {
  dictees: "waveform",
  modes: "wand.and.sparkles",
  transcriptions: "doc.text",
  reunions: "person.2",
  vocabulaire: "character.book.closed",
  reglages: "gearshape",
  modeles: "cpu",
};

interface Navigation {
  rubrique: Rubrique;
  /**
   * Id of the item open in the current section (a meeting, a transcription,
   * a settings section), or null for the section's list.
   */
  element: string | null;
  /** Shows a section, on its list or straight on one of its items. */
  aller: (rubrique: Rubrique, element?: string | null) => void;
  /** Opens an item of the current section. */
  ouvrir: (element: string) => void;
  /** Back to the list of the current section. */
  fermer: () => void;
  /**
   * Id of the item `fermer` left, until its row in the list takes the focus
   * back (`useRetourALaLigne`).
   */
  quitte: string | null;
}

export const useNavigation = create<Navigation>()((set) => ({
  rubrique: "dictees",
  element: null,
  quitte: null,
  aller: (rubrique, element = null) => set({ rubrique, element, quitte: null }),
  ouvrir: (element) => set({ element, quitte: null }),
  fermer: () => set((s) => ({ element: null, quitte: s.element })),
}));

/** Marks the control of a list that opens an item, for `useRetourALaLigne`. */
export const attributLigne = (id: string) => ({ "data-element": id });

/**
 * Back from an item to its list, gives the focus to the row that opened it
 * (WCAG 2.4.3) instead of leaving it on the page. Call it in the list with
 * `pret` true once its rows are drawn; the row's control carries
 * `attributLigne(id)`.
 */
export const useRetourALaLigne = (pret: boolean) => {
  const quitte = useNavigation((s) => s.quitte);
  useEffect(() => {
    if (!pret || quitte === null) return;
    const ligne = document.querySelector<HTMLElement>(
      `[data-element="${CSS.escape(quitte)}"]`,
    );
    ligne?.focus();
    useNavigation.setState({ quitte: null });
  }, [pret, quitte]);
};
