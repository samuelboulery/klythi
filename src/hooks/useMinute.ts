import { useEffect, useState } from "react";

/**
 * `Date.now()`, read again every minute and when the window comes back to
 * the front: for "4 minutes ago" and "Today", which go stale on a screen left
 * open.
 */
export const useMinute = (): number => {
  const [, relire] = useState(0);
  useEffect(() => {
    const lire = () => relire((n) => n + 1);
    const minuteur = setInterval(lire, 60_000);
    window.addEventListener("focus", lire);
    return () => {
      clearInterval(minuteur);
      window.removeEventListener("focus", lire);
    };
  }, []);
  return Date.now();
};
