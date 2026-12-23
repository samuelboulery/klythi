# Fenêtre de l’image disque macOS

`fond.tiff` sert de fond à la fenêtre de `Klythi.dmg`. Ce TIFF contient
deux images, 560 × 400 à 72 ppp et 1120 × 800 à 144 ppp (Retina).
La taille de la fenêtre et la position des icônes de 128 px viennent de
`tauri.conf.json`, dans `bundle.macOS.dmg`. Leurs centres sont en (150, 200)
et (410, 200).

Le fond utilise les polices Schibsted Grotesk et Geist et le grain du thème
Trame Nuit, fournis par `src/styles/`. Finder écrit lui-même les noms des
icônes, en noir ou en blanc selon l’apparence de macOS. Le bandeau sous
chaque icône mélange l’encre secondaire et la surface Nuit pour que les deux
couleurs de texte atteignent un contraste d’au moins 4,5:1.

## Régénérer les icônes et le fond

Depuis la racine du dépôt, après l’installation des dépendances avec pnpm,
régénérer les icônes si leur source `src-tauri/icons/logo.png` a changé.
Conserver leurs noms, utilisés aussi par les installeurs Windows.

```bash
pnpm tauri icon src-tauri/icons/logo.png
python3 scripts/klythi-tray-icons.py
```

Ouvrir `fond.html?apercu=blanc` et `fond.html?apercu=noir` dans un navigateur
pour vérifier la position des icônes et le contraste des noms. Rendre ensuite
`fond.html` sans paramètre pour que Finder puisse superposer les vrais éléments.

```bash
export FOND_DIR="$(mktemp -d)"
node -e '
const { chromium } = require("@playwright/test");
const { pathToFileURL } = require("node:url");
(async () => {
  const b = await chromium.launch({ args: ["--disable-lcd-text"] });
  try {
    for (const s of [1, 2]) {
      const p = await b.newPage({ viewport: { width: 560, height: 400 }, deviceScaleFactor: s });
      await p.goto(pathToFileURL("src-tauri/dmg/fond.html").href);
      await p.evaluate(async () => {
        await document.fonts.ready;
        if ([...document.fonts].some(font => font.status !== "loaded")) {
          throw new Error("Missing Trame fonts");
        }
      });
      await p.screenshot({ path: `${process.env.FOND_DIR}/fond-${s}x.png` });
    }
  } finally {
    await b.close();
  }
})();'

# Sur macOS, fixer d’abord la densité de chaque image. Sans cette étape,
# tiffutil conserve 72 ppp pour les deux captures de Chromium.
sips -s dpiWidth 72 -s dpiHeight 72 "$FOND_DIR/fond-1x.png" --out "$FOND_DIR/fond.png"
sips -s dpiWidth 144 -s dpiHeight 144 "$FOND_DIR/fond-2x.png" --out "$FOND_DIR/fond@2x.png"
tiffutil -cathidpicheck "$FOND_DIR/fond.png" "$FOND_DIR/fond@2x.png" -out src-tauri/dmg/fond.tiff
tiffutil -info src-tauri/dmg/fond.tiff
```

En dehors de macOS, remplacer les commandes `sips` et `tiffutil` par ImageMagick.

```bash
magick \( "$FOND_DIR/fond-1x.png" -units PixelsPerInch -set density 72 \) \
       \( "$FOND_DIR/fond-2x.png" -units PixelsPerInch -set density 144 \) \
       -compress zip src-tauri/dmg/fond.tiff
```
