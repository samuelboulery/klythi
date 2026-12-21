import { phraseLocale } from "@/lib/erreurs";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MeetingTrackFile } from "@/bindings";
import { vitesseSuivante } from "../logique";

/**
 * Plays the project's tracks together (a meeting has "Moi" and "Autres"; a
 * file has one). The first track keeps the time. Mac: the player of
 * VueFichiers, `lire(depuis:)`.
 */
export const useLecteur = (tracks: MeetingTrackFile[]) => {
  const sons = useRef<HTMLAudioElement[]>([]);
  const [lecture, setLecture] = useState(false);
  const [tempsMs, setTempsMs] = useState(0);
  const [dureeSecs, setDureeSecs] = useState<number | null>(null);
  const [vitesse, setVitesse] = useState(1);
  const [erreur, setErreur] = useState<string | null>(null);
  const vitesseRef = useRef(vitesse);
  vitesseRef.current = vitesse;
  const cle = tracks.map((t) => t.path).join("\n");

  const arreter = useCallback(() => {
    for (const s of sons.current) {
      s.pause();
      s.removeAttribute("src");
      s.load();
    }
    sons.current = [];
    setLecture(false);
    setTempsMs(0);
    setDureeSecs(null);
  }, []);

  useEffect(() => arreter, [cle, arreter]);

  const preparer = useCallback(() => {
    if (sons.current.length === 0 && tracks.length > 0) {
      sons.current = tracks.map((t) => {
        const a = new Audio(convertFileSrc(t.path));
        a.preload = "auto";
        a.defaultPlaybackRate = vitesseRef.current;
        a.addEventListener("error", () => {
          setErreur(t.path);
          setLecture(false);
        });
        return a;
      });
      const clock = sons.current[0];
      clock.addEventListener("loadedmetadata", () => {
        if (clock === sons.current[0] && Number.isFinite(clock.duration))
          setDureeSecs(clock.duration);
      });
      clock.addEventListener("ended", () => {
        if (clock !== sons.current[0]) return;
        setTempsMs(Math.round(clock.currentTime * 1000));
        setLecture(false);
      });
    }
    return sons.current;
  }, [tracks]);

  // Position, 10 times a second while playing.
  useEffect(() => {
    if (!lecture) return;
    const id = setInterval(() => {
      const t = sons.current[0]?.currentTime;
      if (t !== undefined && Number.isFinite(t))
        setTempsMs(Math.round(t * 1000));
    }, 100);
    return () => clearInterval(id);
  }, [lecture]);

  // Moving the playhead before the first play only stores the requested
  // position. Once loaded, seeking moves every track without changing pause.
  const seek = useCallback((seconds: number) => {
    for (const track of sons.current) track.currentTime = seconds;
    setTempsMs(Math.round(seconds * 1000));
  }, []);

  const jouer = useCallback(
    async (depuisMs?: number) => {
      const liste = preparer();
      if (liste.length === 0) return;
      setErreur(null);
      for (const s of liste) {
        if (depuisMs !== undefined) s.currentTime = depuisMs / 1000;
        s.playbackRate = vitesseRef.current;
      }
      if (depuisMs !== undefined) setTempsMs(depuisMs);
      try {
        await Promise.all(liste.map((s) => s.play()));
        setLecture(true);
      } catch (e) {
        console.error("playback failed:", e);
        setErreur(phraseLocale("lecture"));
        setLecture(false);
      }
    },
    [preparer],
  );

  const pause = useCallback(() => {
    for (const s of sons.current) s.pause();
    setLecture(false);
  }, []);

  const changerVitesse = (plus: boolean) => {
    const v = vitesseSuivante(vitesse, plus);
    setVitesse(v);
    for (const s of sons.current) {
      s.defaultPlaybackRate = v;
      s.playbackRate = v;
    }
  };

  return {
    possible: tracks.length > 0,
    lecture,
    tempsMs,
    dureeSecs,
    seek,
    vitesse,
    erreur,
    basculer: () => {
      if (lecture) pause();
      else
        void jouer(!sons.current.length && tempsMs > 0 ? tempsMs : undefined);
    },
    lireDepuis: (ms: number) => void jouer(ms),
    changerVitesse,
  };
};
