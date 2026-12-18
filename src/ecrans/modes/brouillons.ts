import { create } from "zustand";
import type { Mode } from "@/bindings";

/**
 * The modes edited and not yet saved, by id. Kept outside the editor, which
 * is unmounted when another mode or another section is opened: the edits are
 * still there on the way back, and the list marks the mode.
 */
export const useBrouillons = create<{
  brouillons: Record<string, Mode>;
  garder: (mode: Mode) => void;
  oublier: (id: string) => void;
}>((set) => ({
  brouillons: {},
  garder: (mode) =>
    set((s) => ({ brouillons: { ...s.brouillons, [mode.id]: mode } })),
  oublier: (id) =>
    set((s) => {
      if (!(id in s.brouillons)) return s;
      const { [id]: _oublie, ...reste } = s.brouillons;
      return { brouillons: reste };
    }),
}));
