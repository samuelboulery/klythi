import { useEffect, useRef } from "react";
import { createSign, smooth } from "./sign";

export function WelcomeSign({
  start,
  still,
}: {
  start: number | null;
  still: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const animate = useRef<((start: number | null) => void) | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !context) return;
    const intro = performance.now();
    let example: number | null = null;
    let x = 0,
      y = 0,
      targetX = 0,
      targetY = 0;
    let frame = 0,
      previous = -Infinity;
    let draw: ReturnType<typeof createSign> | undefined;
    function request() {
      if (!frame) frame = requestAnimationFrame(paint);
    }
    const paint = (now: number) => {
      frame = 0;
      if (now - previous < 32) return request();
      // Resizing clears the bitmap. Rebuild and draw in the same frame.
      draw ??= createSign(canvas, context);
      previous = now;
      const t = still ? 5 : Math.max(0, (now - (example ?? intro)) / 1000);
      const activity =
        example === null
          ? 0.44 * (1 - smooth(t / 3.9))
          : (1 - smooth((t - 2.2) / 0.8)) * (0.7 + 0.3 * Math.sin(t * 8));
      x += (targetX - x) * 0.24;
      y += (targetY - y) * 0.24;
      draw(t, x, y, activity);
      if (activity > 0 || Math.abs(targetX - x) + Math.abs(targetY - y) > 0.004)
        request();
    };
    animate.current = (start) => {
      example = start;
      request();
    };
    const rebuild = () => {
      draw = undefined;
      request();
    };
    const resize = new ResizeObserver(rebuild);
    resize.observe(canvas);
    const theme = new MutationObserver(rebuild);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    const move = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      targetX = (2 * (e.clientX - rect.left)) / rect.width - 1;
      targetY = (2 * (e.clientY - rect.top)) / rect.height - 1;
      request();
    };
    const reset = () => {
      targetX = targetY = 0;
      request();
    };
    if (!still) {
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerleave", reset);
    }
    return () => {
      animate.current = null;
      resize.disconnect();
      theme.disconnect();
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", reset);
    };
  }, [still]);
  useEffect(() => animate.current?.(start), [start, still]);

  return (
    <canvas
      aria-hidden="true"
      ref={ref}
      className="block size-full [image-rendering:pixelated]"
    />
  );
}
