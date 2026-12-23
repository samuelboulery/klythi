function stamp(id) {
  let s = "";
  for (let i = 0; i < 23; i++)
    for (let j = 0; j < 20; j++) {
      const z =
        Math.sin((i + id * 8) * 0.35) + Math.cos(j * 0.46 + id) - 0.3 * Math.sin(j / 3 + i);
      const v = z * 0.28 + 0.52 + (((i * 73 + j * 97 + i * j * 5) % 29) - 14) / 53;
      if (v > 0.12)
        s +=
          '<rect x="' +
          i * 3 +
          '" y="' +
          j * 3 +
          '" width="2.55" height="2.55" opacity="' +
          (v > 0.68 ? 1 : v > 0.35 ? 0.52 : 0.22) +
          '"/>';
    }
  return (
    '<svg class="mk-art" viewBox="0 0 69 60" fill="currentColor" aria-hidden="true">' +
    s +
    "</svg>"
  );
}
const stamps = Array.from({ length: 6 }, (_, i) => stamp(i));

export { stamps };
