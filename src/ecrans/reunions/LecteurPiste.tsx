import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import type { UnnamedVoice } from "@/bindings";
import { nomVoix } from "@/lib/nomsLivres";
import { AudioCapsule } from "@/ui/AudioCapsule";
import { urlFichier } from "./appel";

type ActiveSample = RefObject<HTMLAudioElement | null>;

/** One track or a bounded excerpt. The controls use seconds relative to
 * the excerpt. Only the media element knows about the offset. */
const FilePlayer = ({
  path,
  start = 0,
  duration,
  current,
  onError,
  playLabel,
  pauseLabel,
  seekLabel,
}: {
  path?: string;
  start?: number;
  duration: number | null;
  current?: ActiveSample;
  onError?: () => void;
  playLabel: string;
  pauseLabel: string;
  seekLabel: string;
}) => {
  const { t } = useTranslation("reunions");
  const audio = useRef<HTMLAudioElement>(null);
  const request = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [position, setPosition] = useState(0);
  const [length, setLength] = useState(duration);

  useEffect(() => {
    const el = audio.current;
    return () => {
      request.current = 0;
      el?.pause();
      if (current && current.current === el) current.current = null;
    };
  }, [current]);

  const pause = useCallback(() => {
    request.current++;
    audio.current?.pause();
    setPlaying(false);
  }, []);
  const seek = (seconds: number) => {
    // Do not touch the media before the first explicit request to play.
    if (audio.current && playing) audio.current.currentTime = start + seconds;
    setPosition(seconds);
    if (length !== null && seconds >= length) pause();
  };
  const fail = () => {
    pause();
    if (onError) onError();
    else setError(true);
  };
  const toggle = () => {
    const el = audio.current;
    if (!el || !path || length === 0) return fail();
    if (playing) return pause();
    setError(false);
    if (current) {
      if (current.current !== el) current.current?.pause();
      current.current = el;
    }
    const id = ++request.current;
    if (el.error) el.load();
    const from = length !== null && position >= length ? 0 : position;
    el.currentTime = start + from;
    setPosition(from);
    setPlaying(true);
    void el.play().catch(() => {
      if (request.current === id && (!current || current.current === el))
        fail();
    });
  };

  // timeupdate is too coarse for short excerpts. Read the actual media
  // clock until the end, even if playback stalls or the user seeks.
  const sync = useCallback(() => {
    const el = audio.current;
    if (!el || el.paused) return;
    const time = Math.max(0, el.currentTime - start);
    if (length !== null && time >= length) {
      pause();
      setPosition(length);
    } else setPosition(time);
  }, [start, length, pause]);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(sync, 50);
    return () => window.clearInterval(id);
  }, [playing, sync]);

  return (
    <>
      <AudioCapsule
        label={playing ? pauseLabel : playLabel}
        playing={playing}
        toggle={toggle}
        track={{ label: seekLabel, duration: length, position, seek }}
      />
      <audio
        ref={audio}
        preload="none"
        src={path ? urlFichier(path) || undefined : undefined}
        onLoadedMetadata={({ currentTarget: el }) => {
          if (!Number.isFinite(el.duration)) return;
          const available = el.duration - start;
          if (available <= 0) return fail();
          setLength(
            current && duration != null
              ? Math.min(duration, available)
              : available,
          );
        }}
        onTimeUpdate={sync}
        onPause={({ currentTarget: el }) => {
          if (el.paused) setPlaying(false);
        }}
        onEnded={({ currentTarget: el }) => {
          pause();
          setPosition(length ?? Math.max(0, el.currentTime - start));
        }}
        onError={({ currentTarget: el }) => {
          if (!current || current.current === el) fail();
        }}
      />
      {error && (
        <span role="alert" className="text-corps text-encre-titre">
          {t("audio.erreur")}
        </span>
      )}
    </>
  );
};

export const LecteurPiste = ({
  piste,
  chemin,
  dureeSecs,
}: {
  piste: string;
  chemin: string;
  dureeSecs: number | null;
}) => {
  const { t } = useTranslation("reunions");
  return (
    <div className="flex items-center gap-moyen px-petit max-ample:flex-wrap max-ample:px-0">
      <span className="w-16 shrink-0 text-corps font-medium text-encre-corps">
        {piste}
      </span>
      <FilePlayer
        path={chemin}
        duration={dureeSecs}
        playLabel={t("audio.lire", { piste })}
        pauseLabel={t("audio.pause", { piste })}
        seekLabel={t("audio.position", { piste })}
      />
    </div>
  );
};

/** The most representative passage on the others' track. Only one sample
 * can be playing at a time, independently of the full track controls. */
export const VoiceSample = ({
  voice,
  path,
  current,
  onError,
}: {
  voice: UnnamedVoice;
  path?: string;
  current: ActiveSample;
  onError: (message: string) => void;
}) => {
  const { t } = useTranslation("reunions");
  const voix = nomVoix(voice.label);
  return (
    <FilePlayer
      path={path}
      start={voice.sample_start_ms / 1000}
      duration={(voice.sample_end_ms - voice.sample_start_ms) / 1000}
      current={current}
      playLabel={t("voix.ecouter", { voix })}
      pauseLabel={t("voix.pauseExtrait", { voix })}
      seekLabel={t("voix.positionExtrait", { voix })}
      onError={() =>
        onError(t(path ? "voix.lectureImpossible" : "voix.sansPiste"))
      }
    />
  );
};
