// Render both Trame social cards with local licensed fonts and artwork.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const site = fileURLToPath(new URL("../site/", import.meta.url));
const inline = (file) =>
  fs.readFileSync(path.join(site, file)).toString("base64");
const cards = [
  ["fr", "Votre voix,", "en clair.", "KLYTHI.APP", "partage.png"],
  ["en", "Your voice,", "in writing.", "KLYTHI.APP/EN", "partage-en.png"],
];

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
  });
  for (const [lang, first, second, domain, file] of cards) {
    await page.setContent(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>
    @font-face{font-family:Schibsted;src:url(data:font/woff2;base64,${inline("fonts/SchibstedGrotesk.woff2")});font-weight:400 900}
    @font-face{font-family:Mono;src:url(data:font/woff2;base64,${inline("fonts/IBM-Plex-Mono.woff2")})}
    body{margin:0;padding:62px 74px;background:#f4f7fc;color:#07142b;font-family:Schibsted}
    header{display:flex;align-items:center;font-size:42px;font-weight:650;letter-spacing:-.02em;gap:.3125em}
    svg{width:42px;height:42px;position:relative;top:2px}
    h1{position:absolute;top:215px;margin:0;font:495 86px/1.05 Schibsted;letter-spacing:-.054em}
    span{display:block;color:#0049ed}
    img{position:absolute;right:26px;top:15px;width:650px;image-rendering:pixelated}
    footer{position:absolute;bottom:62px;left:76px;font:18px Mono}
  </style><body>
    <header><svg viewBox="0 0 32 32"><path stroke="currentColor" stroke-width="5" d="M3 9v14M11 1v30M19 6v20M27 1v12m0 6v12"/></svg>Klythi</header>
    <h1>${first}<span>${second}</span></h1>
    <img alt="" src="data:image/png;base64,${inline("assets/art/trame-light.png")}">
    <footer>${domain}</footer></body></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(site, "assets", file) });
  }
} finally {
  await browser.close();
}
