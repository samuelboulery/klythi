# Fenêtre de l'image disque macOS

`fond.tiff` est le fond de la fenêtre qui s'ouvre avec `Klythi.dmg` : deux
images dans un seul TIFF, 560×400 à 72 ppp et 1120×800 à 144 ppp (écrans
Retina). La taille de la fenêtre et la place des deux icônes sont dans
`tauri.conf.json`, `bundle.macOS.dmg` : icônes de 128 px centrées en
(150, 200) et (410, 200), qui tombent au milieu des deux socles du fond.

Le fond reprend le FondOrganique de l'app (`src/app/Shell.tsx`), figé :
obsidienne et halo froid. Finder écrit le nom des icônes en blanc en mode
sombre et en noir en mode clair : en mode clair, les noms se lisent mal sur ce
fond.

## Régénérer le fond

`fond.html` est la source (560×400). `?apercu=blanc` ou `?apercu=noir` y
ajoute les icônes et leurs noms, pour vérifier. Depuis la racine du dépôt :

```bash
# 1x et 2x avec Playwright (Chromium), sans les icônes
node -e '
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  for (const s of [1, 2]) {
    const p = await b.newPage({ viewport: { width: 560, height: 400 }, deviceScaleFactor: s });
    await p.goto("file://" + process.cwd() + "/src-tauri/dmg/fond.html");
    await p.waitForTimeout(300);
    await p.screenshot({ path: `/tmp/fond-${s}x.png` });
  }
  await b.close();
})();'

# Sur macOS
tiffutil -cathidpicheck /tmp/fond-1x.png /tmp/fond-2x.png -out src-tauri/dmg/fond.tiff
# Ailleurs, avec ImageMagick
convert \( /tmp/fond-1x.png -units PixelsPerInch -set density 72 \) \
        \( /tmp/fond-2x.png -units PixelsPerInch -set density 144 \) \
        -compress zip src-tauri/dmg/fond.tiff
```
