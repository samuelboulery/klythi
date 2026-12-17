import { create } from "zustand";

/**
 * Where the getting-started stands on this machine, kept in the window's
 * storage like the welcome before it: `vue` once it was finished or left,
 * `invitation` once the strip offered to existing users was answered.
 */
const CLES = {
  vue: "klythi.priseEnMain.vue",
  invitation: "klythi.priseEnMain.invitation",
} as const;

const lire = (cle: keyof typeof CLES): boolean => {
  try {
    return localStorage.getItem(CLES[cle]) === "1";
  } catch (e) {
    console.warn("the getting-started note could not be read:", e);
    return true;
  }
};

const noter = (cle: keyof typeof CLES) => {
  try {
    localStorage.setItem(CLES[cle], "1");
  } catch (e) {
    console.warn("the getting-started note could not be kept:", e);
  }
};

const parametre = (nom: string) =>
  new URLSearchParams(location.search).has(nom);

/**
 * True when the getting-started opens at launch: never finished here, and
 * something is missing for a first dictation (a model, or a macOS
 * permission). Under the simulated backend only when asked for
 * (`?priseenmain`), so that every other test opens on the app.
 */
export const priseEnMainAuLancement = (manque: boolean): boolean =>
  import.meta.env.VITE_MOCK ? parametre("priseenmain") : !lire("vue") && manque;

/**
 * True when the app offers the getting-started to someone who already uses
 * Klythi: never finished, never answered. Under the simulated backend only
 * with `?invitation`.
 */
export const invitationAMontrer = (): boolean =>
  (import.meta.env.VITE_MOCK ? parametre("invitation") : !lire("vue")) &&
  !lire("invitation");

export const noterPriseEnMainVue = () => noter("vue");
export const noterInvitation = () => noter("invitation");

/** The getting-started from the start, or from the shortcut on (already set up). */
export type Depart = "debut" | "raccourci";

interface PriseEnMain {
  /** Open over the app, from where; null when closed. */
  ouverte: Depart | null;
  ouvrir: (depart: Depart) => void;
  fermer: () => void;
}

/** Opens the getting-started over the app: the invitation, Settings. */
export const usePriseEnMain = create<PriseEnMain>()((set) => ({
  ouverte: null,
  ouvrir: (depart) => set({ ouverte: depart }),
  fermer: () => set({ ouverte: null }),
}));
