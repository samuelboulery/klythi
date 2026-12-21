// Écrit latest.json, le manifeste que l'app lit pour savoir quelle version
// existe, et pour chaque plateforme où est son fichier et sa signature :
// l'archive de l'app sur macOS, l'installeur NSIS sur Windows (le paquet du
// Store ne le lit jamais). La CI l'appelait en `node -e` sans rien vérifier :
// un champ vide partait en ligne et l'app refusait la mise à jour sans qu'on
// le sache.
//
//   node scripts/manifeste-maj.mjs <version> <numéro> <url de la release> <dossier des .sig> [fichier des notes]
//
// <url de la release> : https://github.com/<dépôt>/releases/download/v<version>.
// <dossier des .sig> : une signature par fichier publié, nommée comme lui
// suivi de .sig (Klythi-macOS.app.tar.gz.sig, Klythi-Windows-x64.exe.sig…).
// Les notes sont celles de la version (notes-version.mjs --github) ; sans
// elles, ou vides, « Bêta N. ».
//
// Sort le JSON sur stdout, ou échoue avec la raison.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = /^\d+\.\d+\.\d+-beta\.(\d+)$/;

/** Le fichier publié de chaque plateforme, toutes obligatoires. */
export const FICHIERS = {
  "darwin-aarch64": "Klythi-macOS.app.tar.gz",
  "windows-x86_64": "Klythi-Windows-x64.exe",
  "windows-aarch64": "Klythi-Windows-ARM64.exe",
};

function verifierSignature(plateforme, signature) {
  const sig = (signature ?? "").trim();
  if (!sig) throw new Error(`${plateforme} : signature vide`);
  // minisign, encodé en base64 par Tauri : la signature décodée commence
  // par son commentaire.
  const decodee = Buffer.from(sig, "base64").toString("utf8");
  if (!decodee.startsWith("untrusted comment:")) {
    throw new Error(
      `${plateforme} : signature illisible, pas une signature minisign en base64`,
    );
  }
  return sig;
}

function verifierUrl(plateforme, url, version) {
  let adresse;
  try {
    adresse = new URL(url);
  } catch {
    throw new Error(`${plateforme} : url « ${url} » invalide`);
  }
  if (adresse.protocol !== "https:" || adresse.hostname !== "github.com") {
    throw new Error(
      `${plateforme} : url « ${url} » : attendu https://github.com/…`,
    );
  }
  const fichier = FICHIERS[plateforme];
  if (!adresse.pathname.endsWith(`/v${version}/${fichier}`)) {
    throw new Error(
      `${plateforme} : url « ${url} » : ne pointe pas sur ${fichier} de v${version}`,
    );
  }
  return url;
}

/**
 * Le manifeste, ou une erreur qui dit quel champ ne va pas.
 * `plateformes` : { "darwin-aarch64": { signature, url }, … }, les trois de
 * FICHIERS, aucune autre.
 */
export function manifeste({ version, numero, date, notes, plateformes }) {
  const v = VERSION.exec(version ?? "");
  if (!v) {
    throw new Error(`version « ${version} » : attendu x.y.z-beta.N`);
  }
  if (String(numero) !== v[1]) {
    throw new Error(
      `numéro ${numero} différent de celui de la version ${version}`,
    );
  }
  const donnees = plateformes ?? {};
  for (const nom of Object.keys(donnees)) {
    if (!(nom in FICHIERS)) throw new Error(`plateforme inconnue : ${nom}`);
  }
  const platforms = {};
  for (const nom of Object.keys(FICHIERS)) {
    const p = donnees[nom];
    if (!p) throw new Error(`${nom} : plateforme absente`);
    platforms[nom] = {
      signature: verifierSignature(nom, p.signature),
      url: verifierUrl(nom, p.url, version),
    };
  }
  return {
    version,
    notes: (notes ?? "").trim() || `Bêta ${numero}.`,
    pub_date: (date ?? new Date()).toISOString(),
    platforms,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [version, numero, release, dossier, fichierNotes] =
    process.argv.slice(2);
  try {
    if (!dossier)
      throw new Error(
        "usage : manifeste-maj.mjs <version> <numéro> <url de la release> <dossier des .sig> [fichier des notes]",
      );
    const plateformes = {};
    for (const [nom, fichier] of Object.entries(FICHIERS)) {
      plateformes[nom] = {
        signature: readFileSync(join(dossier, `${fichier}.sig`), "utf8"),
        url: `${release.replace(/\/$/, "")}/${fichier}`,
      };
    }
    const notes = fichierNotes ? readFileSync(fichierNotes, "utf8") : "";
    console.log(
      JSON.stringify(
        manifeste({ version, numero, notes, plateformes }),
        null,
        2,
      ),
    );
  } catch (e) {
    console.error(`latest.json : ${e.message}`);
    process.exit(1);
  }
}
