// The app's two ways of writing a length of time, the same in every window
// and every section.

/**
 * A duration, abbreviated as the Mac writes it in the interface's language:
 * "45 s", "47 min", "1 h 05", "2 h" in French, "45 sec", "47 min",
 * "1 hr 5 min", "2 hr" in English. At least 1 s.
 */
export const duree = (secondes: number, langue = "fr"): string => {
  const total = Math.max(1, Math.round(secondes));
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  if (!langue.startsWith("fr")) {
    if (h > 0) return m > 0 ? `${h} hr ${m} min` : `${h} hr`;
    if (total >= 60) return `${m} min`;
    return `${total} sec`;
  }
  if (h > 0) return m > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
  if (total >= 60) return `${m} min`;
  return `${total} s`;
};

/**
 * A position or a running clock: "0:12", "12:47", then "1:33:12" past an
 * hour. A second shows once it has passed.
 */
export const horloge = (secondes: number): string => {
  const total = Math.max(0, Math.floor(secondes));
  const pad = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};
