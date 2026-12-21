// L'image de partage de klythi.app (audit L6) : 1200 × 630, la carte
// « summary_large_image » des réseaux et des messageries. Rendue par
// Playwright depuis les couleurs, la police et le logo du site, pour
// qu'elle suive la marque sans fichier de dessin à part.
//
// node scripts/image-partage.mjs  écrit site/assets/partage.png et partage-en.png
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = path.join(racine, "site");
const page64 = (f) => fs.readFileSync(path.join(site, f)).toString("base64");

const TEXTES = {
  fr: {
    fichier: "assets/partage.png",
    titre: "Vous parlez,<br>le texte s’écrit.",
    texte: "Dictée et comptes rendus de réunion, sur votre ordinateur.",
    pied: "Windows et macOS · klythi.app",
  },
  en: {
    fichier: "assets/partage-en.png",
    titre: "You speak,<br>the text is typed.",
    texte: "Dictation and meeting summaries, on your computer.",
    pied: "Windows and macOS · klythi.app/en",
  },
};

const html = (langue, t) => `<!doctype html>
<html lang="${langue}"><head><meta charset="utf-8"><style>
@font-face { font-family: "Bricolage"; src: url(data:font/woff2;base64,${page64("fonts/bricolage-grotesque.woff2")}) format("woff2"); font-weight: 200 800; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; overflow: hidden; background: #07080a; color: #fff;
  font-family: "Bricolage", system-ui, sans-serif; position: relative; }
.halo { position: absolute; inset: 0;
  background: radial-gradient(60% 80% at 78% 18%, rgb(46 70 130 / 0.55), transparent 70%),
              radial-gradient(40% 50% at 92% 90%, rgb(91 140 255 / 0.18), transparent 70%); }
.contenu { position: absolute; left: 88px; top: 92px; right: 88px; }
.marque { display: flex; align-items: center; gap: 20px; font-size: 44px; font-weight: 600; letter-spacing: -0.01em; }
.marque img { width: 72px; height: 72px; }
h1 { margin-top: 64px; font-size: 92px; font-weight: 700; line-height: 1.02; letter-spacing: -0.03em; color: rgb(255 255 255 / 0.96); }
p { margin-top: 32px; font-size: 32px; line-height: 1.35; color: rgb(255 255 255 / 0.7); max-width: 900px; }
.pied { position: absolute; left: 88px; bottom: 72px; font-size: 26px; color: #9db9ff; }
</style></head><body>
<div class="halo"></div>
<div class="contenu">
  <div class="marque"><img src="data:image/png;base64,${page64("assets/klythi-256.png")}" alt="">Klythi</div>
  <h1>${t.titre}</h1>
  <p>${t.texte}</p>
</div>
<div class="pied">${t.pied}</div>
</body></html>`;

const navigateur = await chromium.launch();
const onglet = await navigateur.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
});
for (const [langue, t] of Object.entries(TEXTES)) {
  await onglet.setContent(html(langue, t));
  await onglet.evaluate(() => document.fonts.ready);
  await onglet.screenshot({ path: path.join(site, t.fichier) });
  console.log(`site/${t.fichier} écrite`);
}
await navigateur.close();
