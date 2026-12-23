import { useLayoutEffect, useRef, useState } from "react";
import { CLOCHE, barresAllumees, hauteurBarre } from "../regles";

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
) => {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width } = canvas;
  const colors = getComputedStyle(canvas)
    .getPropertyValue("--hud-signal")
    .split(",");
  const cols = Math.max(1, Math.round((width + 1) / 5));
  const rows = 9;
  for (let col = 0; col < cols; col++) {
    const x = Math.round((col * (width + 1)) / cols);
    const w = Math.round(((col + 1) * (width + 1)) / cols) - x - 1;
    const u = col / cols;
    // Leave room for the right-edge fade: the newest sample should be
    // visible even before another level arrives.
    const index = Math.min(1, u / 0.88) * (samples.length - 1);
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
 * the accessible, stationary gauge in reduced motion. */
export const PixelMeter = ({
  samples,
  level,
  still,
  label,
}: {
  samples: number[];
  level: number;
  still: boolean;
  label: string;
}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const lit = barresAllumees(level);

  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const resize = new ResizeObserver(() => setWidth(el.clientWidth));
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (canvas.current && width) paint(canvas.current, samples, still, level);
  }, [samples, still, level, width]);

  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(level * 100)}
      className="flex h-11 min-w-0 flex-1 items-center justify-center gap-fin"
      data-hud="jauge"
      data-jauge
    >
      <canvas
        aria-hidden
        ref={canvas}
        width={width}
        height={44}
        className="h-full w-full [image-rendering:pixelated] mask-r-from-[calc(100%-40px)] mask-r-to-[calc(100%-4px)] forced-colors:hidden"
      />
      {CLOCHE.map((ceiling, index) => (
        <span
          key={index}
          data-eteinte={
            (still ? index >= lit : samples[index] === 0) || undefined
          }
          className="hidden w-fin forced-colors:block"
          style={{
            height: still ? ceiling : hauteurBarre(ceiling, samples[index]),
          }}
        />
      ))}
    </div>
  );
};
