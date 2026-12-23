import type { ReactNode } from "react";

// The five 7 × 7 motifs in the Trame artwork. A row can keep the same
// motif across sorts and filtering by using its permanent identifier.
const patterns = [
  (x: number, y: number) =>
    Math.abs(x - 3) + Math.abs(y - 3) <= 3 && (x !== 3 || y !== 3),
  (x: number, y: number) => x !== 3 && y !== 3,
  (x: number, y: number) => (x + y) % 3 !== 0 && x > 0 && x < 6,
  (x: number, y: number) => x === 3 || y === 3 || x === y || x + y === 6,
  (x: number, y: number) => Math.abs(x - y) < 2,
].map((pixel) => {
  let path = "";
  for (let x = 0; x < 7; x++)
    for (let y = 0; y < 7; y++)
      if (pixel(x, y)) path += "M" + 3 * x + " " + 3 * y + "h2.5v2.5h-2.5z";
  return path;
});

export const PixelTile = ({
  seed,
  children,
}: {
  seed: string | number;
  children?: ReactNode;
}) => {
  const index =
    typeof seed === "number"
      ? seed
      : Array.from(seed).reduce(
          (value, c) => (value * 31 + c.charCodeAt(0)) % patterns.length,
          0,
        );
  return (
    <span
      aria-hidden="true"
      className="grid size-[42px] shrink-0 place-items-center rounded-controle bg-nav-active text-accent"
    >
      {children ?? (
        <svg width="22" height="22" viewBox="0 0 21 21" fill="currentColor">
          <path d={patterns[index % patterns.length]} />
        </svg>
      )}
    </span>
  );
};
