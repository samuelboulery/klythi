/** ModelInfo.size_mb is the whole MiB count from managers/model.rs. */
export const speechBytes = (mib: number) => mib * 1024 ** 2;

export const installedBytes = (
  models: { installed: boolean; size_bytes: number }[],
) =>
  models.reduce(
    (bytes, model) => (model.installed ? bytes + model.size_bytes : bytes),
    0,
  );

/** "1,6 Go", "575 Mo": decimal units as on the Mac's ByteCountFormatter. */
export const formatOctets = (octets: number, langue: string): string => {
  const unites = langue.startsWith("fr")
    ? ["o", "Ko", "Mo", "Go", "To"]
    : ["B", "KB", "MB", "GB", "TB"];
  let valeur = octets;
  let i = 0;
  while (valeur >= 1000 && i < unites.length - 1) {
    valeur /= 1000;
    i++;
  }
  const nombre = new Intl.NumberFormat(langue, {
    maximumFractionDigits: valeur >= 100 || i === 0 ? 0 : 1,
  }).format(valeur);
  return `${nombre} ${unites[i]}`;
};

const lireAdresse = (adresse: string): URL | null => {
  try {
    return new URL(adresse.includes("://") ? adresse : `http://${adresse}`);
  } catch {
    return null;
  }
};

/**
 * True for an address that stays on this computer: `localhost`,
 * `127.0.0.0/8` and `::1`. A `*.local` name is another machine of the
 * network (mDNS), not this one.
 */
export const adresseLocale = (adresse: string): boolean => {
  const url = lireAdresse(adresse);
  if (!url) return false;
  const hote = url.hostname.toLowerCase();
  return (
    hote === "localhost" ||
    hote === "[::1]" ||
    hote === "::1" ||
    /^127(\.\d{1,3}){3}$/.test(hote)
  );
};

/** True for an address of another machine reached in plain HTTP. */
export const adresseEnClair = (adresse: string): boolean =>
  !adresseLocale(adresse) && lireAdresse(adresse)?.protocol === "http:";
