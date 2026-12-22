// A static phrase in the square grid of the HUD. Ink comes from the theme.
const peaks = [
  0, 0, 1, 0, 1, 2, 4, 3, 5, 8, 6, 2, 3, 1, 2, 0, 1, 2, 1, 2, 4, 7, 9, 6, 4, 5,
  3, 1, 1, 0, 2, 1, 3, 4, 3, 2, 0, 1, 0, 0,
];
const paths = ["", "", "", ""];
peaks.forEach((peak, x) => {
  for (let y = -9; y <= 9; y++) {
    const distance = Math.abs(y) - peak;
    const level = distance < 0 ? 3 : distance === 0 ? 2 : distance < 3 ? 1 : 0;
    if (level === 0 && (x + 2 * y) % 3 !== 0) continue;
    paths[level] += "M" + x * 5 + " " + (y + 9) * 5 + "h4v4h-4z";
  }
});

export const WelcomeWave = () => (
  <svg
    viewBox="0 0 199 94"
    aria-hidden="true"
    fill="currentColor"
    className="w-1/3 max-w-48 shrink-0 text-accent max-ample:hidden"
  >
    {paths.map((d, index) => (
      <path key={index} d={d} opacity={[0.09, 0.18, 0.58, 1][index]} />
    ))}
  </svg>
);
