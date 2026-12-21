# Notes de version

Une version, un dossier `notes-version/<date>/` (date de la publication
prévue, `AAAA-MM-JJ`). C'est la seule source : `pnpm notes` en tire les
nouveautés de l'app (`src/app/notesVersion.gen.ts`), la page
klythi.app/nouveautes (`site/nouveautes/`, français et anglais), et la
publication GitHub y prend le texte de la release.

```
notes-version/2026-12-17/
  note.json          titres et résumés fr/en, images et leur texte alternatif
  fr.md              le petit article, en français
  en.md              le même en anglais
  langue-themes.webp une ou deux images
  langue-themes-800.webp  la même en 800 px de large, pour les petits écrans
```

`note.json` :

```json
{
  "version": "1.0.0-beta.20",
  "systemes": ["macos"],
  "images": [
    {
      "fichier": "x.webp",
      "fr": "Ce que montre l'image.",
      "en": "What it shows."
    }
  ],
  "fr": {
    "titre": "Six mots au plus",
    "resume": "Deux phrases au plus, lues dans le bandeau de l'app."
  },
  "en": { "titre": "…", "resume": "…" }
}
```

`systemes` est facultatif : sans lui, la note vaut pour Windows et macOS.
`version` aussi : le tag de la release qui livre la note, sans le `v`,
affiché à côté de la date sur klythi.app/nouveautes. Sans release qui lui
corresponde, la note n'en a pas.

- **Article** : quelques paragraphes, des listes `- `, `**gras**` et `` `code` ``.
  Une ligne seule en gras (`**Corrigé**`) devient un intertitre.
- **Images** : `.webp`, 16:9, au moins 1120 px de large (1600 × 900 idéal),
  recadrées sur ce qui change plutôt que la fenêtre entière, fond du thème
  Obsidienne. Chacune a sa copie de 800 px de large, `<nom>-800.webp`
  (`magick <nom>.webp -resize 800x <nom>-800.webp`) : le site la sert aux
  petits écrans, `pnpm notes` échoue sans elle. Captures depuis le simulateur (`VITE_MOCK=1 pnpm exec vite`),
  jamais avec de vraies données.
- **Ordre** : les dossiers se suivent par date ; le rang sert de repère « déjà
  lu » dans l'app. Ne jamais renommer ni insérer un dossier avant une note
  déjà publiée.
- **Publication** : une note entre dans `main` avec ce qu'elle décrit, et
  paraît avec la release qui le contient. Sur klythi.app, le worker retire
  toute note datée après la dernière release publiée (`data-note`, audit L9) :
  un visiteur ne lit pas une nouveauté absente de ce qu'il télécharge.

Après une modification : `pnpm notes`, puis committer les fichiers générés
(`pnpm check:notes` échoue sinon). La page du site part avec le prochain
déploiement de `site/` ; les images de la release GitHub pointent vers
klythi.app, déployer le site avant de publier.
