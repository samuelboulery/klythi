import { useLayoutEffect, useRef, useState } from "react";
import { cx } from "@/ui";
import { CLOCHE, barresAllumees, hauteurBarre } from "../regles";

/**
 * `wide`: the dictation bubble. `square`: the pastille's button, as high.
 * `short`: one track of a meeting, in the pastille and the panneau.
 */
type MeterFormat = "wide" | "square" | "short";

/** Rows of 5 px. */
const rowsOf = (format: MeterFormat) => (format === "short" ? 5 : 9);

// Trame's grain is fixed. Each column gets its light from the last 22
// levels sent by the recorder. No timer, random peaks or second audio feed.
const grain = (seed: number) => {
  const value = Math.sin(93.7 * seed + 17.1) * 43758.5453;
  return value - Math.floor(value);
};

const paint = (
  canvas: HTMLCanvasElement,
  samples: number[],
  still: boolean,
  level: number,
  format: MeterFormat,
) => {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width } = canvas;
  const colors = getComputedStyle(canvas)
    .getPropertyValue("--hud-signal")
    .split(",");
  const cols = Math.max(1, Math.round((width + 1) / 5));
  const rows = rowsOf(format);
  for (let col = 0; col < cols; col++) {
    const x = Math.round((col * (width + 1)) / cols);
    const w = Math.round(((col + 1) * (width + 1)) / cols) - x - 1;
    const u = col / cols;
    // Leave room for the right-edge fade: the newest sample should be
    // visible even before another level arrives. The narrow formats do not
    // fade: their last column is the newest sample.
    const along =
      format === "wide" ? Math.min(1, u / 0.88) : col / Math.max(1, cols - 1);
    const index = along * (samples.length - 1);
    const left = Math.floor(index);
    const energy = still
      ? Number(u < level)
      : samples[left] +
        (index - left) * (samples[Math.ceil(index)] - samples[left]);
    const axis = (grain(col) - 0.5) * 0.083;
    const radius = 0.114 + energy * 0.69 + (grain(col) - 0.5) * 0.09;
    for (let row = 0; row < rows; row++) {
      const seed = grain(col * 97 + row * 11);
      const offset = (((row + 0.5) / rows) * 2 - 1 - axis) / radius;
      const glow = Math.exp(-offset * offset * (1.12 - 0.48 * seed));
      const light =
        0.03 +
        seed * 0.11 +
        glow * (0.18 + energy * 0.78) * (0.73 + seed * 0.36);
      context.fillStyle =
        colors[Math.round(Math.min(1, light) * (colors.length - 1))];
      context.fillRect(x, row * 5, w, 4);
    }
  }
};

/** System colours need real DOM fills. Use the same sample history and
 * the accessible, stationary gauge in reduced motion. Without a `label`, the
 * meter only decorates what already has a name. */
export const PixelMeter = ({
  samples,
  level,
  still,
  label,
  valueText,
  format = "wide",
}: {
  samples: number[];
  level: number;
  still: boolean;
  label?: string;
  valueText?: string;
  format?: MeterFormat;
}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const lit = barresAllumees(level);
  const height = rowsOf(format) * 5 - 1;

  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const resize = new ResizeObserver(() => setWidth(el.clientWidth));
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (canvas.current && width)
      paint(canvas.current, samples, still, level, format);
  }, [samples, still, level, width, format]);

  return (
    <div
      role={label ? "meter" : undefined}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      aria-valuenow={label ? Math.round(level * 100) : undefined}
      aria-valuetext={label ? valueText : undefined}
      className="flex min-w-0 flex-1 items-center justify-center gap-fin"
      style={{ height }}
      data-hud="jauge"
      data-jauge
    >
      <canvas
        aria-hidden
        ref={canvas}
        width={width}
        height={height}
        className={cx(
          "h-full w-full [image-rendering:pixelated] forced-colors:hidden",
          format === "wide" &&
            "mask-r-from-[calc(100%-40px)] mask-r-to-[calc(100%-4px)]",
        )}
      />
      {CLOCHE.map((ceiling, index) => (
        <span
          key={index}
          data-eteinte={
            (still ? index >= lit : samples[index] === 0) || undefined
          }
          className={cx(
            "hidden w-fin",
            // 44 px hold one bar in three.
            (format === "wide" || index % 3 === 0) && "forced-colors:block",
          )}
          style={{
            height: still ? ceiling : hauteurBarre(ceiling, samples[index]),
          }}
        />
      ))}
    </div>
  );
};
