import { useEffect } from "react";
import { create } from "zustand";
import { commands, events, type UpdateState } from "@/bindings";

interface Etat {
  /** Null until the first read. */
  etat: UpdateState | null;
  charger: () => Promise<void>;
}

let ecoute = false;

export const useMiseAJourStore = create<Etat>()((set) => ({
  etat: null,
  charger: async () => {
    try {
      set({ etat: await commands.getUpdateState() });
    } catch (e) {
      console.error("get_update_state failed:", e);
    }
  },
}));

/**
 * Where Klythi's own update stands (macOS and Windows outside the Store;
 * `supported` is false elsewhere),
 * read once and kept in step with the backend (`UpdateState`). Shared by the
 * sidebar and Settings, About.
 */
export const useMiseAJour = () => {
  const etat = useMiseAJourStore((s) => s.etat);
  useEffect(() => {
    if (ecoute) return;
    ecoute = true;
    void useMiseAJourStore.getState().charger();
    events.updateState
      .listen((e) => useMiseAJourStore.setState({ etat: e.payload }))
      .catch((err) => {
        ecoute = false;
        console.error("update-state listener failed:", err);
      });
  }, []);
  return etat;
};
