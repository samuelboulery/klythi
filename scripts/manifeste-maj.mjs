// Écrit latest.json, le manifeste que l'app macOS lit pour savoir quelle
// version existe, où est son archive et sa signature. La CI l'appelait en
// `node -e` sans rien vérifier : un champ vide partait en ligne et l'app
// refusait la mise à jour sans qu'on le sache.
//
//   node scripts/manifeste-maj.mjs <version> <fichier .sig> <url> <numéro> [fichier des notes]
//
// Les notes sont celles de la version (notes-version.mjs --github) ; sans
// elles, ou vides, « Bêta N. ».
//
// Sort le JSON sur stdout, ou échoue avec la raison.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const VERSION = /^\d+\.\d+\.\d+-beta\.(\d+)$/;

/** Le manifeste, ou une erreur qui dit quel champ ne va pas. */
export function manifeste({ version, signature, url, numero, date, notes }) {
  const v = VERSION.exec(version ?? "");
  if (!v) {
    throw new Error(`version « ${version} » : attendu x.y.z-beta.N`);
  }
  if (String(numero) !== v[1]) {
    throw new Error(
      `numéro ${numero} différent de celui de la version ${version}`,
    );
  }
  const sig = (signature ?? "").trim();
  if (!sig) throw new Error("signature vide");
  // minisign, encodé en base64 par Tauri : la signature décodée commence
  // par son commentaire.
  const decodee = Buffer.from(sig, "base64").toString("utf8");
  if (!decodee.startsWith("untrusted comment:")) {
    throw new Error(
      "signature illisible : pas une signature minisign en base64",
    );
  }
  let adresse;
  try {
    adresse = new URL(url);
  } catch {
    throw new Error(`url « ${url} » invalide`);
  }
  if (adresse.protocol !== "https:" || adresse.hostname !== "github.com") {
    throw new Error(`url « ${url} » : attendu https://github.com/…`);
  }
  if (!adresse.pathname.endsWith(`/v${version}/Klythi-macOS.app.tar.gz`)) {
    throw new Error(
      `url « ${url} » : ne pointe pas sur l'archive de v${version}`,
    );
  }
  return {
    version,
    notes: (notes ?? "").trim() || `Bêta ${numero}.`,
    pub_date: (date ?? new Date()).toISOString(),
    platforms: { "darwin-aarch64": { signature: sig, url } },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [version, fichierSig, url, numero, fichierNotes] =
    process.argv.slice(2);
  try {
    if (!fichierSig)
      throw new Error(
        "usage : manifeste-maj.mjs <version> <fichier .sig> <url> <numéro> [fichier des notes]",
      );
    const signature = readFileSync(fichierSig, "utf8");
    const notes = fichierNotes ? readFileSync(fichierNotes, "utf8") : "";
    console.log(
      JSON.stringify(
        manifeste({ version, signature, url, numero, notes }),
        null,
        2,
      ),
    );
  } catch (e) {
    console.error(`latest.json : ${e.message}`);
    process.exit(1);
  }
}
