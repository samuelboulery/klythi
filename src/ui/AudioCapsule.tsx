import { horloge } from "@/lib/duree";
import { cx } from "./cx";
import { Icone } from "./icones/Icone";
import { PixelTrack, type PlaybackTimeline } from "./PixelTrack";
import { Roue } from "./Roue";

interface AudioCapsuleProps {
  label: string;
  playing: boolean;
  toggle: () => void;
  disabled?: boolean;
  // A pair of native feedback sounds has no seek or pause commands.
  track?: PlaybackTimeline;
  timerLabel?: string;
  elapsed?: string;
}

/** One transport for recordings, voice samples and sound previews. */
export const AudioCapsule = ({
  label,
  playing,
  toggle,
  disabled,
  track,
  timerLabel,
  elapsed,
}: AudioCapsuleProps) => {
  const busy = playing && !track;
  return (
    <div
      data-audio-capsule
      data-playing={playing}
      className={cx(
        "relative flex h-11 min-w-0 items-center overflow-hidden rounded-carte bg-(--hud-fond) text-corps text-(--hud-encre) forced-colors:border",
        track ? "flex-1" : "w-32",
        disabled && "opacity-desactive",
      )}
    >
      <button
        type="button"
        className={cx(
          "focus-contour group flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-carte [--color-accent-obsidienne:var(--hud-encre)] focus-visible:-outline-offset-2! disabled:cursor-default",
          !track && "after:absolute after:inset-0",
        )}
        aria-label={label}
        title={label}
        aria-busy={track ? undefined : busy}
        aria-disabled={busy || undefined}
        disabled={disabled}
        onClick={busy ? undefined : toggle}
      >
        <span className="mouvement-doux flex size-8 items-center justify-center rounded-controle bg-(--hud-mode) transition-colors group-hover:bg-(--hud-encre) group-hover:text-(--hud-fond)">
          {busy ? (
            <Roue cote={16} />
          ) : (
            <Icone
              symbole={playing ? "pause" : "play"}
              plein={!playing}
              epaisseur={playing ? 3 : 1.5}
              cote={16}
            />
          )}
        </span>
      </button>
      <PixelTrack track={track} playing={playing} disabled={disabled} />
      {track && (
        <span className="shrink-0 pr-large pl-moyen font-mono tabular-nums">
          <span role="timer" aria-label={timerLabel}>
            {elapsed ?? horloge(track.position)}
          </span>
          {track.duration != null && ` / ${horloge(track.duration)}`}
        </span>
      )}
    </div>
  );
};
