import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { horloge } from "@/lib/duree";

export interface PlaybackTimeline {
  label: string;
  duration: number | null;
  position: number;
  seek: (seconds: number) => void;
  segments?: { start_ms: number; end_ms: number }[];
}

// Fixed grain and the 5 px lattice of the dictation HUD. Height encodes only
// transcript coverage and timestamps, never simulated sound levels.
const grain = (seed: number) => {
  const value = Math.sin(93.7 * seed + 17.1) * 43758.5453;
  return value - Math.floor(value);
};

function grid(
  width: number,
  duration: number,
  segments: PlaybackTimeline["segments"],
) {
  const count = Math.max(1, Math.round((width + 1) / 5));
  const marks = new Uint8Array(count);
  if (segments?.length && duration > 0) {
    const scale = count / (duration * 1000);
    for (const { start_ms, end_ms } of segments) {
      const start = Math.max(0, Math.floor(start_ms * scale));
      if (start >= count || end_ms <= start_ms) continue;
      const end = Math.min(count, Math.ceil(end_ms * scale));
      marks[start] = 2;
      for (let i = start + 1; i < end; i++) marks[i] ||= 1;
    }
  } else {
    marks.fill(1);
    if (duration)
      for (let i = 1; i < 10; i++) marks[Math.floor((count * i) / 10)] = 2;
  }
  const x = (n: number) => Math.round((n * (width + 1)) / count);
  return Array.from(marks, (mark, i) => {
    const radius = [0.85, 1.8, 3.2][mark];
    const rows = Array.from({ length: 9 }, (_, j) => {
      const seed = grain(i * 97 + j * 11);
      const glow = Math.exp(-(((j - 4) / radius) ** 2) * (1.12 - 0.48 * seed));
      return { base: 0.03 + seed * 0.11, light: glow * (0.74 + seed * 0.26) };
    });
    return { x: x(i), w: x(i + 1) - x(i) - 1, rows };
  });
}

export const PixelTrack = ({
  track,
  playing,
  disabled,
}: {
  track?: PlaybackTimeline;
  playing: boolean;
  disabled?: boolean;
}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const length =
    track?.duration && Number.isFinite(track.duration) && track.duration > 0
      ? track.duration
      : 0;
  const time = Math.max(0, Math.min(track?.position ?? 0, length));
  const fraction = length ? time / length : 0;
  const position = useRef(fraction);
  const refresh = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    position.current = fraction;
    refresh.current?.();
  }, [fraction]);
  const columns = useMemo(
    () => grid(width, length, track?.segments),
    [width, length, track?.segments],
  );

  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const resize = new ResizeObserver(() => setWidth(el.clientWidth));
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  // The head lights up the existing cells. It does not move the time or
  // request an audio device. The native slider remains in contrast themes.
  useLayoutEffect(() => {
    const el = canvas.current;
    const context = el?.getContext("2d");
    if (!width || !el || !context) return;
    const colors = getComputedStyle(el)
      .getPropertyValue("--hud-signal")
      .split(",");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const paint = () => {
      const head = length ? position.current * width : width / 2;
      const pulse = motion.matches
        ? 0
        : 0.12 * Math.sin(performance.now() / 210);
      for (const col of columns) {
        const distance = (col.x - head) / 24;
        const spot = playing
          ? (0.48 + pulse) * Math.exp(-distance * distance)
          : 0;
        const strength = (col.x < head && length ? 0.83 : 0.42) + spot;
        for (const [j, row] of col.rows.entries()) {
          const light = Math.min(1, row.base + strength * row.light);
          context.fillStyle = colors[Math.round(light * (colors.length - 1))];
          context.fillRect(col.x, j * 5, col.w, 4);
        }
      }
    };
    let frame = 0,
      previous = 0;
    const animate = (now: number) => {
      if (now - previous >= 80) {
        paint();
        previous = now;
      }
      frame = requestAnimationFrame(animate);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      paint();
      frame = playing && !motion.matches ? requestAnimationFrame(animate) : 0;
    };
    refresh.current = () => {
      if (!frame) paint();
    };
    sync();
    motion.addEventListener("change", sync);
    return () => {
      refresh.current = null;
      motion.removeEventListener("change", sync);
      cancelAnimationFrame(frame);
    };
  }, [columns, width, length, playing]);

  return (
    <div className="pointer-events-none relative flex h-11 min-w-0 flex-1 items-center">
      <canvas
        aria-hidden
        ref={canvas}
        width={width}
        height={44}
        className="pointer-events-none absolute h-full w-full [image-rendering:pixelated] [mask-image:linear-gradient(to_right,transparent,currentColor_10px,currentColor_calc(100%_-_22px),transparent)] forced-colors:hidden"
      />
      {track && (
        <input
          className="pixel-track-input focus-contour pointer-events-auto relative h-full w-full min-w-0 cursor-pointer rounded-controle [--color-accent-obsidienne:var(--hud-encre)] [--color-surface-taillee:var(--hud-fond)] focus-visible:-outline-offset-2! disabled:cursor-default"
          type="range"
          aria-label={track.label}
          aria-valuetext={`${horloge(time)} / ${horloge(length)}`}
          min={0}
          max={length}
          step="any"
          value={time}
          disabled={disabled || !length}
          onChange={(e) => track.seek(e.currentTarget.valueAsNumber)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowUp") {
              e.preventDefault();
              track.seek(Math.min(length, time + 1));
            } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
              e.preventDefault();
              track.seek(Math.max(0, time - 1));
            }
          }}
        />
      )}
    </div>
  );
};
