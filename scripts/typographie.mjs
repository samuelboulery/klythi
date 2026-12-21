// La typographie des pages de klythi.app (audit L10) : apostrophe courbe
// entre deux lettres, et en français une espace insécable devant : ; ? ! et
// à l'intérieur des guillemets ; en anglais, des guillemets courbes comme
// les apostrophes (audit CT14). Seul le texte entre les balises change :
// ni les attributs, ni <script>, <style>, <pre>, <code> et <kbd>.
//
// node scripts/typographie.mjs           vérifie, échoue sur une page à corriger
// node scripts/typographie.mjs --ecrire  corrige les pages écrites à la main
// Les pages générées (site/nouveautes/) passent par scripts/notes-version.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const INSECABLE = "\u00a0";
const BRUT = /^<(script|style|pre|code|kbd)\b/i;

// Ferme une balise de texte (</strong>, </a>...) : l'espace qui suit est
// celle d'avant la ponctuation, « <strong>Mot</strong> : » (audit CT14).
const FIN_EN_LIGNE = /^<\/(strong|em|b|i|a|span|code|kbd)>$/i;

/** One run of text, no tags: also checks the French JSON (check:translations). */
export const texte = (t, langue, apresBalise = false) => {
  let s = t.replace(/(?<=\p{L})'(?=\p{L})/gu, "’");
  if (langue === "en") s = s.replace(/"([^"\n]+)"/g, "“$1”");
  if (langue === "fr")
    s = s
      .replace(/&nbsp;/g, INSECABLE)
      .replace(apresBalise ? /^[ \t]+(?=[:;?!](?:\s|$))/ : /(?!)/, INSECABLE)
      .replace(/(?<=\S)[ \t]+(?=[:;?!](?:\s|$|»|\)))/g, INSECABLE)
      // Le point-virgule d'une entité (&amp;) n'est pas une ponctuation.
      .replace(/(?<!&#?\w+)(?<=\p{L}|»|\)|\d)(?=[;?!](?:\s|$))/gu, INSECABLE)
      .replace(/«[ \t\u00a0]*/g, `«${INSECABLE}`)
      .replace(/[ \t\u00a0]*»/g, `${INSECABLE}»`);
  return s;
};

/** The page with its text set right; `langue` is the page's own. */
export const typographier = (html, langue) => {
  let sortie = "";
  let brut = null;
  let precedent = "";
  for (const morceau of html.split(/(<[^>]*>)/)) {
    const apresBalise = FIN_EN_LIGNE.test(precedent);
    if (morceau) precedent = morceau;
    if (morceau.startsWith("<")) {
      const ouvre = BRUT.exec(morceau);
      if (!brut && ouvre && !morceau.endsWith("/>"))
        brut = ouvre[1].toLowerCase();
      else if (brut && new RegExp(`^</${brut}\\b`, "i").test(morceau))
        brut = null;
      sortie += morceau;
    } else sortie += brut ? morceau : texte(morceau, langue, apresBalise);
  }
  return sortie;
};

export const PAGES = [
  ["site/index.html", "fr"],
  ["site/en/index.html", "en"],
  ["site/beta-windows/index.html", "fr"],
  ["site/beta-windows/en/index.html", "en"],
  ["site/404.html", "fr"],
  ["site/confidentialite/index.html", "fr"],
  ["site/confidentialite/en/index.html", "en"],
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const racine = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
  );
  const ecrire = process.argv.includes("--ecrire");
  const fautives = [];
  for (const [page, langue] of PAGES) {
    const fichier = path.join(racine, page);
    const avant = fs.readFileSync(fichier, "utf8");
    const apres = typographier(avant, langue);
    if (apres === avant) continue;
    if (ecrire) fs.writeFileSync(fichier, apres);
    else fautives.push(page);
  }
  if (fautives.length) {
    console.error(
      `Typographie à corriger (node scripts/typographie.mjs --ecrire) :\n  ${fautives.join("\n  ")}`,
    );
    process.exit(1);
  }
  console.log(ecrire ? "typographie : pages corrigées" : "typographie ok");
}
