# Writing a screen

Klythi looks and behaves like murmur, the macOS Swift app (another
repository, read only). Its art direction, "Obsidienne organique", lives in
that app's `Theme.swift`; this repo mirrors it in `src/styles/tokens.css` (tokens) and `src/ui/` (primitives).
Twelve color themes (Settings, Appearance), Obsidienne by default: each one
only re-sets the color tokens under `[data-theme]` at the end of
`tokens.css`. One accent per theme (blue in most). No red. A screen never
names a theme: it uses tokens, and stays right in all of them.

## Where things go

| Path                                        | What                                                                                                              |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/app/`                                  | Shell: `Shell`, `BarreLaterale`, `BarreTitre`, `navigation.ts`                                                    |
| `src/app/ecrans.tsx`                        | Section to screen map. Replace your section's entry with your screen                                              |
| `src/ecrans/<rubrique>/`                    | Your screen, one of seven: `dictees`, `modes`, `transcriptions`, `reunions`, `vocabulaire`, `reglages`, `modeles` |
| `src/fenetres/<fenetre>/`                   | The four other windows: `hud` (dictation, entry in `src/overlay/`), `pastille`, `carnet`, `panneau`               |
| `src/i18n/locales/{fr,en}/<namespace>.json` | Your texts, in your section's namespace                                                                           |
| `src/dev/fixtures/`                         | Simulated backend answers                                                                                         |

Navigation: `useNavigation()` gives `rubrique`, `element` (the open item, or
null for the list), `aller(rubrique, element?)`, `ouvrir(element)`, `fermer()`.

## Primitives (`import { ... } from "@/ui"`)

Mac names, one file each, no business logic. Every control has a visible
focus ring, works with the keyboard and respects reduced motion.

| Primitive                  | Props                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Page`                     | `titre, sousTitre?, actions?, retour?, large?, fixe?, pied?, children`. Header + content scrolling at the 720px reading width (`large`: full width; `fixe`: content does not scroll, for a screen whose own list scrolls)                                                                                                                                                                                                               |
| `EntetePage`               | `titre, sousTitre?, actions?, retour?: { libelle, action }, large?`. `actions` holds at most one `Bouton variante="plein"`                                                                                                                                                                                                                                                                                                              |
| `Carte`                    | `marge? = true, className?, children`. Carved surface, radius 16                                                                                                                                                                                                                                                                                                                                                                        |
| `Groupe`                   | `titre?, intro?, note?, actions?, children`. One carved surface for a list of `Rangee`, hairline between rows; `intro` under the title, `note` under the group, `actions` at the end of the title's line                                                                                                                                                                                                                                |
| `Rangee`                   | `libelle, aide?, desactive?, libre?, children` (the control, on the right). A `<label>` around a switch, list or field (a click on the text sets it); around a single button the button is named by the row then its words, and a click on the text does nothing. `libre` stacks content under the label. A label with help keeps `--spacing-libelle` (160 px); narrower, the control moves under it, on the right                      |
| `LigneListe`               | `uneLigne?, compacte?, actions?, actionsVisibles?, children`, plus `<button>` props. A row of a list that opens something (a dictation, a project, a meeting, a note): the whole row is one button, two lines on the first one's baseline (`uneLigne`: one, centred; `compacte`: tighter, for text rows in a `Groupe`). `actions` sit over its end, shown on hover and focus. What it shows names it, in reading order: no `aria-label` |
| `Legende`                  | `children, id?`. Section caption, spaced capitals                                                                                                                                                                                                                                                                                                                                                                                       |
| `Bouton`                   | `variante?: "doux" \| "plein" \| "fantome" \| "icone"`, `icone?`, plus `<button>` props. `icone` variant needs `aria-label`                                                                                                                                                                                                                                                                                                             |
| `ChampRecherche`           | `valeur, onChange, invite?, largeur? = 260`. Escape clears                                                                                                                                                                                                                                                                                                                                                                              |
| `ChampTexte` / `ZoneTexte` | `<input>` / `<textarea>` props + `invalide?`. Give `ChampTexte` a width                                                                                                                                                                                                                                                                                                                                                                 |
| `Interrupteur`             | `actif, onChange, ...<button>` props. `role="switch"`, 34x18                                                                                                                                                                                                                                                                                                                                                                            |
| `Selecteur`                | `options: { valeur, libelle }[], valeur, onChange, largeur? = 200`. Native `<select>`                                                                                                                                                                                                                                                                                                                                                   |
| `Onglets`                  | `options, valeur, onChange, aria-label, encadre?`. Arrow keys move; the active tab is lighter, never blue; `encadre` draws one bordered control, for a filter among pickers                                                                                                                                                                                                                                                             |
| `Menu`                     | `titre, elements: { libelle, action, icone?, desactive?, aide?, separe? }[], icone?, alignement?: "gauche" \| "droite"`. `aide`: one line under the entry, what it does to what; `separe`: a hairline above, between a group of view toggles and one of operations. Arrows, Home, End, Escape                                                                                                                                           |
| `Dialogue`                 | `ouvert, titre, texte?, confirmer: { libelle, action, desactive? }, annuler, onFermer, children?`. Native `<dialog>`                                                                                                                                                                                                                                                                                                                    |
| `Feuille`                  | `idTitre, onFermer, large?, children`. A sheet on the native `<dialog>`, mounted while open: the detail of a dictation, the news. Its "Fermer" is a soft button                                                                                                                                                                                                                                                                         |
| `EtatVide`                 | `titre, icone, texte?, actions?`. Centred empty state                                                                                                                                                                                                                                                                                                                                                                                   |
| `Bandeau`                  | `message, ton? = "alerte", icone?, actions?`. `alerte`: `role="alert"` and the triangle, a failed command is shown here, never swallowed; `info`: `role="status"`, no triangle, for an invitation or a proposal                                                                                                                                                                                                                         |
| `Etiquette`                | `children, compacte?, className?`. The one drawing of a small category next to a name: a tag, a word type, "Conseillé", "Utilisé", a count, the HUD's mode. Key radius, resting fill, body ink; never a pill, a border or the accent. `compacte` (small windows) takes the window's text role from `className`                                                                                                                          |
| `Touche` / `Touches`       | `libelle, compacte?`. One drawn key / a shortcut split into keys (`compacte`: 11px, small windows only) (`"Ctrl+Maj+Espace"`, `"⇧⌘Espace"`)                                                                                                                                                                                                                                                                                             |
| `Roue`                     | `cote? = 14, libelle?`. Waiting, unknown duration. Under reduced motion it stops turning and fades slowly in and out                                                                                                                                                                                                                                                                                                                    |
| `BarreDouce`               | `libelle, valeur?` (0 to 1; without it, a `Roue`), `detail?`                                                                                                                                                                                                                                                                                                                                                                            |
| `Icone`                    | `symbole: Symbole, cote? = 16, epaisseur? = 1.6, plein?, comete?, className?`. One drawn icon per meaning (`SYMBOLES` lists them); takes the text color. `lucide-react` is for the Windows title bar only (ESLint enforces it)                                                                                                                                                                                                          |
| `cx`                       | `cx("a", cond && "b")`: joins class names                                                                                                                                                                                                                                                                                                                                                                                               |

## Tokens

Tailwind 4 utilities generated from `tokens.css`. Tailwind's own palette is
removed: only these exist.

- Colors: `fond-obsidienne`, `surface-taillee`, `accent-obsidienne` (selection,
  progress), `accent-plein` (filled button), `ambre-repli` (listening and
  recording only), `voix-1` to `voix-6` (speaker dots). Ink, three for text:
  `encre-titre` (titles, names), `encre-corps` (body), `encre-second`
  (metadata, help, placeholders); `encre-eteinte` is for disabled only.
  Fills, lightest first: `surface-effleuree` (a list row under the pointer),
  `surface-onglet` (idle tab), `surface-repos` (a control at rest),
  `surface-bouton` (idle soft button), `surface-choisie` (selected row),
  `surface-survol` (a control under the pointer), `surface-selection`,
  `surface-piste` (switch track, off). Edges: `arete-filet`,
  `arete-controle`, `arete-bandeau`, `arete-survol`, and `arete-champ`, the
  3:1 edge of what is typed in or ticked. Example:
  `text-encre-second bg-surface-repos`.
- Spacing: `fin` 2, `serre` 4, `demi` 6, `petit` 8, `moyen` 12, `large` 16,
  `page` 24, `bloc` 32, `chapitre` 48; `controle` 28 is the height of every
  control. Numeric utilities walk the same 4px grid (`p-2` = 8px).
- Radii: `rounded-touche` 5 (a drawn key), `rounded-icone` 7,
  `rounded-controle` 8, `rounded-ligne` 12, `rounded-carte` 16. A value in
  brackets (`px-[10px]`) is for what the grid has no step for, never for one
  it has.
- Text roles, never a bare size: `text-titre-page` (26 light),
  `text-titre-section` (17 semibold), `text-nom` (15, a row's name: meeting,
  transcription, mode, model, vocabulary term; never `text-corps font-medium`), `text-corps` (13, body and metadata, told
  apart by ink), `text-legende` (11 medium, spaced, capitals only). Nothing
  useful under 12px. `text-second` (12) and `text-mention` (11) belong to the
  small windows (HUD, pastille, carnet, panneau); `pnpm check:da` refuses
  them elsewhere. On Windows the main window reads larger, as Windows' own
  apps: `text-corps` 14, `text-nom` 16, controls 32 high (tokens scoped by
  `data-platform`); the Mac keeps 13, 15 and 28.
- Surfaces and motion: `surface-taillee` (carved fill + 1px gradient edge),
  `shadow-flottant`, `mouvement-vif` (press, toggle), `mouvement-doux` (hover,
  appear), `mouvement-ample` (screen change), `focus-contour` (focus ring).

## Art direction rules

- One filled blue button per page header, at most. Everything else is `doux`.
- Tabs are grey, never blue. No red anywhere: an alert reads by its glyph
  (`exclamationmark.triangle`) and its contrast.
- No color outside `tokens.css`: no hex, no `rgb(`, no `bg-white`. Need a new
  one? Add a token named after the Swift.
- Figures stay in the app's font (`tabular-nums`, no monospace).
- Targets are at least 24 by 24 px; controls are 28 high.
- Every text through i18next: `useTranslation("reunions")`, keys in both
  `fr` and `en`. French is the default.

## Glossary

One name per thing, in both languages. A screen, a notice and a release note
use these words; the code's own names (`projet`, `bibliothèque`, `overlay`)
never show.

| French                                    | English                                    | Not                                         |
| ----------------------------------------- | ------------------------------------------ | ------------------------------------------- |
| bulle de dictée (Bulle, Aucune)           | dictation bubble                           | fenêtre, pilule (the pill is the meeting's) |
| pastille de réunion                       | meeting pill                               |                                             |
| panneau de l’icône                        | icon panel                                 |                                             |
| mode actif                                | active mode                                | par défaut                                  |
| déclenchement (Maintenir, Deux appuis)    | trigger                                    | mode                                        |
| Sans mise en forme (a mode’s processing)  | No formatting                              | Texte brut                                  |
| modèle de transcription                   | transcription model                        |                                             |
| modèle de texte                           | text model                                 | modèle local, moteur de texte               |
| modèle embarqué (in Modèles only)         | bundled model                              |                                             |
| Intégré à macOS                           | Built into macOS                           |                                             |
| le son de l’ordinateur (the Autres track) | the computer’s sound                       | son du système, son des autres apps         |
| distinguer les voix                       | identify speakers                          | séparer                                     |
| Intervenant N, then the person’s name     | Speaker N                                  | participant                                 |
| compte rendu                              | summary                                    |                                             |
| Décisions et actions, Mes instructions    | Decisions and actions, My own instructions |                                             |
| transcription                             | transcript (the document)                  | projet                                      |
| fichier                                   | file                                       | média                                       |
| Nettoyer le texte                         | Clean up the text                          | Fusionner les segments répétés              |
| repère, poser un repère                   | marker, add a marker                       |                                             |
| Écarter (an alert)                        | Dismiss                                    | Fermer, Ignorer                             |

French texts: typographic apostrophe (’), a no-break space (`\u00a0`) before
`: ; ? !`, inside `« »`, between a number and its unit (`10\u00a0s`) and in
thousands; `pnpm check:translations` checks them. A failure reads
`X impossible : detail` when the detail is a raw message and `X impossible.
Detail.` when it is already a sentence; a success `Exporté dans {{chemin}}`. A
button that opens a dialog ends with `…`; a row's help ends with a period, a
tooltip doesn't. To catch a shortcut: « Appuyez sur le raccourci… ».

## Simulated backend

`pnpm dev:mock` (port 1477) runs the UI in a browser with `src/dev/mock.ts`
answering Tauri. `?plateforme=macos` simulates the Mac (Windows otherwise),
`?galerie` shows every primitive in every state. A command without a fixture
fails with an error naming it, and `window.klythiMock.missing()` lists them.

To add one, in `src/dev/fixtures/index.ts` (data in the section's file,
invented and neutral, never a real name or a real meeting):

```ts
listMeetings: () => meetings, // typed on @/bindings: the Rust return value
getMeeting: () => { throw "introuvable"; }, // a thrown string is a Rust Err
```

Events: `await window.klythiMock.emit("meetings-state", state)`. Plugin
commands go in `pluginFixtures` by full name (`"plugin:window|close"`).

## Checks

```sh
pnpm check:da            # no hard-coded color, no raw Tailwind color in new code
pnpm check:translations  # same keys in fr and en, per namespace; French typography
pnpm test:unit           # logic tests, Node only (src/**/*.test.ts)
pnpm test:ui             # headless Playwright: DA rules and captures
pnpm test:ui:references  # the reference images, in Playwright's pinned Docker image
sh scripts/references.sh --ecrire  # rewrites them after a wanted change
```

`pnpm test:ui` starts the mock server itself (`KLYTHI_PORT`, default 1478, apart from
`pnpm dev:mock` on 1477).
Each section, on Windows and macOS, is compared with its image in
`tests/references/`. They render only in Playwright's Docker image, pinned in
`scripts/references.sh` (Docker needed), with Inter shipped with the tests and
the date and zone fixed: a Mac or another Chromium moves 2% of the pixels. A
wanted change: `sh scripts/references.sh --ecrire`, look at the new images in
the diff, commit them.
Captures land in `test-results/captures/` at 1040 by 700: `windows-<rubrique>.png`,
`macos-<rubrique>.png`, `galerie*.png`. Look at them next to the Mac app.
Never launch the Tauri app on the Mac.
