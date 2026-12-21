import { useId, useMemo } from "react";
import { horloge } from "@/lib/duree";

type Interval = { start_ms: number; end_ms: number };
type PixelTrackProps = {
  label: string;
  duration: number | null;
  position: number;
  seek: (seconds: number) => void;
  segments?: Interval[];
  disabled?: boolean;
};

// Use timestamps, never simulated sound levels. A wide band marks transcribed
// time, a tall tick the start of a segment. Bound the SVG size on long files.
const columns = 200;
const timeline = (segments: Interval[] | undefined, duration: number) => {
  const cells = new Uint8Array(columns);
  if (segments?.length && duration > 0) {
    const scale = columns / (duration * 1000);
    for (const { start_ms, end_ms } of segments) {
      const start = Math.max(0, Math.floor(start_ms * scale));
      if (start >= columns || end_ms <= start_ms) continue;
      const end = Math.min(columns, Math.ceil(end_ms * scale));
      cells[start] = 2;
      for (let i = start + 1; i < end; i++) cells[i] ||= 1;
    }
  } else {
    // A track with no transcript gets a ruler divided into ten equal parts.
    cells.fill(1);
    for (let i = 0; i < columns; i += columns / 10) cells[i] = 2;
  }
  let path = "";
  for (let i = 0; i < columns;) {
    const start = i;
    const level = cells[i++];
    while (cells[i] === level) i++;
    const top = 15 - level * 5;
    path += `M${start} ${top}H${i}V${35 - top}H${start}Z`;
  }
  return path;
};

export const PixelTrack = ({
  label,
  duration,
  position,
  segments,
  seek,
  disabled,
}: PixelTrackProps) => {
  const id = useId();
  const length =
    duration && Number.isFinite(duration) && duration > 0 ? duration : 0;
  const time = Math.max(0, Math.min(position, length));
  const progress = length ? time / length : 0;
  const path = useMemo(() => timeline(segments, length), [segments, length]);

  return (
    <div className="relative flex h-11 min-w-0 flex-1 items-center text-accent">
      <svg
        aria-hidden="true"
        width="100%"
        height="35"
        className="pointer-events-none absolute forced-colors:hidden"
      >
        <defs>
          <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse">
            <rect width="4" height="4" className="fill-blanc" />
          </pattern>
          <mask id={id + "grid"}>
            <rect width="100%" height="100%" fill={`url(#${id})`} />
          </mask>
          <linearGradient id={id + "played"}>
            <stop offset={progress} stopColor="currentColor" />
            <stop offset={progress} stopColor="currentColor" stopOpacity=".4" />
          </linearGradient>
        </defs>
        <g mask={`url(#${id}grid)`}>
          <rect
            width="100%"
            height="100%"
            fill="currentColor"
            fillOpacity=".11"
          />
          <svg
            width="100%"
            height="35"
            viewBox={`0 0 ${columns} 35`}
            preserveAspectRatio="none"
          >
            <path d={path} fill={`url(#${id}played)`} />
          </svg>
        </g>
      </svg>
      <input
        className="pixel-track-input focus-contour relative h-full w-full min-w-0 cursor-pointer rounded-controle disabled:cursor-default"
        type="range"
        aria-label={label}
        aria-valuetext={`${horloge(time)} / ${horloge(length)}`}
        min={0}
        max={length}
        step="any"
        value={time}
        disabled={disabled || !length}
        onChange={(e) => seek(e.currentTarget.valueAsNumber)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            seek(Math.min(length, time + 1));
          } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            seek(Math.max(0, time - 1));
          }
        }}
      />
    </div>
  );
};
