// The six Trame textures. Group equal inks into paths once, instead of
// adding 460 separate rectangles to every row of a large library.
function stamp(seed: number) {
  const paths = ["", "", ""];
  for (let x = 0; x < 23; x++) {
    for (let y = 0; y < 20; y++) {
      const z =
        Math.sin((x + seed * 8) * 0.35) +
        Math.cos(y * 0.46 + seed) -
        0.3 * Math.sin(y / 3 + x);
      const ink =
        z * 0.28 + 0.52 + (((x * 73 + y * 97 + x * y * 5) % 29) - 14) / 53;
      if (ink > 0.12)
        paths[ink > 0.68 ? 0 : ink > 0.35 ? 1 : 2] +=
          "M" + x * 3 + " " + y * 3 + "h2.55v2.55h-2.55Z";
    }
  }
  return paths;
}
const stamps = Array.from({ length: 6 }, (_, i) => stamp(i));
export function Stamp({ id }: { id: string }) {
  let index = 0;
  for (const char of id)
    index = (index * 31 + char.charCodeAt(0)) % stamps.length;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 69 60"
      preserveAspectRatio="xMidYMid slice"
      fill="currentColor"
      className="size-11 shrink-0 self-center rounded-icone bg-nav-active text-accent max-ample:hidden"
    >
      {stamps[index].map((path, i) => (
        <path key={i} d={path} opacity={[1, 0.52, 0.22][i]} />
      ))}
    </svg>
  );
}
