// The two tracks' levels of the meeting under way, as the waves the pastille
// and the panneau draw with the dictation's meter.
import { useEffect, useState } from "react";
import { events, type PastilleState } from "@/bindings";
import { useEvenement } from "./commun";
import { CLOCHE, pousser } from "./regles";

export interface NiveauPiste {
  /** The last level, 0 to 1. */
  niveau: number;
  onde: number[];
}

interface NiveauxReunion {
  /** Null without a microphone track. */
  moi: NiveauPiste | null;
  autres: NiveauPiste;
  /** The louder of the two, for the folded pastille. */
  ensemble: NiveauPiste;
}

const plat = (niveau: number): NiveauPiste => ({
  niveau,
  onde: CLOCHE.map(() => niveau),
});

const depuis = (moi: number | null, autres: number): NiveauxReunion => ({
  moi: moi === null ? null : plat(moi),
  autres: plat(autres),
  ensemble: plat(Math.max(moi ?? 0, autres)),
});

const suite = (piste: NiveauPiste | null, niveau: number): NiveauPiste => ({
  niveau,
  onde: pousser(piste?.onde ?? plat(0).onde, niveau),
});

/** `etat` gives the first levels, `MeetingLevels` every one after. */
export const useNiveauxReunion = (
  etat: Pick<PastilleState, "mic_level" | "others_level"> | null,
): NiveauxReunion => {
  const [niveaux, setNiveaux] = useState<NiveauxReunion | null>(null);
  useEvenement(events.meetingLevels, ({ mic, others }) =>
    setNiveaux((avant) => ({
      moi: mic === null ? null : suite(avant?.moi ?? null, mic),
      autres: suite(avant?.autres ?? null, others),
      ensemble: suite(avant?.ensemble ?? null, Math.max(mic ?? 0, others)),
    })),
  );
  return niveaux ?? depuis(etat?.mic_level ?? null, etat?.others_level ?? 0);
};

const REDUIT = "(prefers-reduced-motion: reduce)";

/** Follows the system's reduced motion: the meters then stand still. */
export const useMouvementReduit = (): boolean => {
  const [reduit, setReduit] = useState(() => window.matchMedia(REDUIT).matches);
  useEffect(() => {
    const media = window.matchMedia(REDUIT);
    const suivre = () => setReduit(media.matches);
    media.addEventListener("change", suivre);
    return () => media.removeEventListener("change", suivre);
  }, []);
  return reduit;
};
