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
export const useLecteur = (
  tracks: MeetingTrackFile[],
  projectDuration?: number | null,
) => {
  const sons = useRef<HTMLAudioElement[]>([]);
  const request = useRef(0);
  const [lecture, setLecture] = useState(false);
  const [tempsMs, setTempsMs] = useState(0);
  const [dureeSecs, setDureeSecs] = useState<number | null>(null);
  const [vitesse, setVitesse] = useState(1);
  const [erreur, setErreur] = useState<string | null>(null);
  const vitesseRef = useRef(vitesse);
  vitesseRef.current = vitesse;
  const cle = tracks.map((t) => t.path).join("\n");

  // Invalidate pending play() promises before stopping the media. A pause,
  // navigation or error must not be undone by a late resolution.
  const pause = useCallback(() => {
    request.current++;
    for (const s of sons.current) s.pause();
    setLecture(false);
  }, []);

  const arreter = useCallback(() => {
    pause();
    const previous = sons.current;
    sons.current = [];
    for (const s of previous) {
      s.removeAttribute("src");
      s.load();
    }
    setTempsMs(0);
    setDureeSecs(null);
    setErreur(null);
  }, [pause]);

  useEffect(() => arreter, [cle, arreter]);

  const preparer = useCallback(() => {
    if (sons.current.length === 0 && tracks.length > 0) {
      sons.current = tracks.map((t) => {
        const a = new Audio(convertFileSrc(t.path));
        a.preload = "auto";
        a.defaultPlaybackRate = vitesseRef.current;
        a.addEventListener("error", () => {
          if (!sons.current.includes(a)) return;
          pause();
          setErreur(t.path);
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
        pause();
        setTempsMs(Math.round(clock.currentTime * 1000));
      });
    }
    return sons.current;
  }, [tracks, pause]);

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
  const seek = useCallback(
    (seconds: number) => {
      for (const track of sons.current) track.currentTime = seconds;
      setTempsMs(Math.round(seconds * 1000));
      if (dureeSecs !== null && seconds >= dureeSecs) pause();
    },
    [dureeSecs, pause],
  );

  const jouer = useCallback(
    async (depuisMs?: number) => {
      const liste = preparer();
      if (liste.length === 0) return;
      const id = ++request.current;
      setErreur(null);
      setLecture(true);
      try {
        for (const s of liste) {
          if (s.error) s.load();
          if (depuisMs !== undefined) s.currentTime = depuisMs / 1000;
          s.playbackRate = vitesseRef.current;
        }
        if (depuisMs !== undefined) setTempsMs(depuisMs);
        await Promise.all(liste.map((s) => s.play()));
      } catch {
        if (id !== request.current) return;
        pause();
        setErreur(phraseLocale("lecture"));
      }
    },
    [preparer, pause],
  );

  const changerVitesse = (plus: boolean) => {
    const v = vitesseSuivante(vitesse, plus);
    setVitesse(v);
    for (const s of sons.current) {
      s.defaultPlaybackRate = v;
      s.playbackRate = v;
    }
  };

  const duration = dureeSecs ?? projectDuration ?? null;
  return {
    possible: tracks.length > 0,
    lecture,
    tempsMs,
    duration,
    seek,
    vitesse,
    erreur,
    basculer: () => {
      if (lecture) return pause();
      const ended =
        sons.current[0]?.ended ||
        (duration != null && tempsMs >= Math.round(duration * 1000));
      if (ended) void jouer(0);
      else
        void jouer(!sons.current.length && tempsMs > 0 ? tempsMs : undefined);
    },
    lireDepuis: (ms: number) => void jouer(ms),
    changerVitesse,
  };
};
