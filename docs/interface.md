# Writing a screen

Trame is the visual reference for Klythi. Use the same components in
all twelve palettes. System dark and light resolve to the original IDs
`obsidienne` and `porcelaine` for Trame Nuit and Jour. The other palettes
carry indigo, mint, violet, cyan, sage, lilac, linen and mist accents, plus
dark and light high contrast. Stored theme IDs and mode tints are stable.

Schibsted Grotesk (`font-display`) sets titles and the signature. Geist
(`font-sans`) sets text and controls. IBM Plex Mono (`font-mono`) sets
timestamps, counters and captions. All three are local with OFL notices
in `src/styles/fonts/` and in the bundled third-party notices.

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

| Primitive                  | Props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Page`                     | `titre, sousTitre?, actions?, retour?, large?, fixe?, pied?, children`. Header + content scrolling at the 1070px reading width (`large`: full width; `fixe`: content does not scroll, for a screen whose own list scrolls)                                                                                                                                                                                                                                                                                                                                                                               |
| `EntetePage`               | `titre, sousTitre?, actions?, retour?: { libelle, action }`. Spans the window whatever the content's width, `actions` at its right edge on the title's first line: the same place on every screen. `actions` holds at most one `Bouton variante="plein"`. Names the window (`document.title`)                                                                                                                                                                                                                                                                                                            |
| `Carte`                    | `marge? = true, className?, children`. Paper surface, radius 16                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `Groupe`                   | `titre?, intro?, note?, actions?, niveau?, liste?, children`. One paper surface for a list of `Rangee`, hairline between rows; `intro` under the title, `note` under the group, `actions` at the end of the title's line. `niveau` as `Legende`                                                                                                                                                                                                                                                                                                                                                          |
| `Rangee`                   | `libelle, aide?, desactive?, libre?, children` (the control, on the right). A `<label>` around a switch, list or field (a click on the text sets it), named by the label alone and described by the help; around a single button the button is named by the row then its words, and a click on the text does nothing. `libre` stacks content under the label. A label with help keeps `--spacing-libelle` (160 px); narrower, the control moves under it, on the right                                                                                                                                   |
| `LigneListe`               | `uneLigne?, compacte?, actions?, actionsVisibles?, children`, plus `<button>` props. A row of a list that opens something (a dictation, a project, a meeting, a note): the whole row is one button, two lines on the first one's baseline (`uneLigne`: one, centred; `compacte`: tighter, for text rows in a `Groupe`). `actions` sit over its end, shown on hover and focus. What it shows names it, in reading order: no `aria-label`                                                                                                                                                                  |
| `Legende`                  | `children, id?, niveau?`. Section caption, spaced capitals. A heading: its level is the one around, h2 on a page, h3 in a `Dialogue`, a `Feuille` or a screen's own h2 section, wrapped in `<NiveauTitres value={3}>`; `niveau` sets it by hand                                                                                                                                                                                                                                                                                                                                                          |
| `Bouton`                   | `variante?: "doux" \| "plein" \| "fantome" \| "icone"`, `icone?`, plus `<button>` props. `icone` variant needs `aria-label`                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `ChampRecherche`           | `valeur, onChange, invite?, largeur? = available width`. Escape clears                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ChampTexte` / `ZoneTexte` | `<input>` / `<textarea>` props + `invalide?`. Give `ChampTexte` a width. `compacte` (small windows) takes the window's text role from `className`                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `Interrupteur`             | `actif, onChange, ...<button>` props. `role="switch"`, 38x22                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `Selecteur`                | `options: { valeur, libelle }[], valeur, onChange, largeur? = 200`. Native `<select>`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Onglets`                  | `options, valeur, onChange, aria-label, underline?, segmente?`, and `id` or `filtre`. With `id`: tabs, arrow keys move, each view in a `PanneauOnglet`. `filtre`: buttons that narrow a list, in one bordered control among pickers; no panel, so not tabs. The active tab is underlined. `segmente` gives the notebook inset tabs with the same keyboard handling                                                                                                                                                                                                                                       |
| `PanneauOnglet`            | `id, valeur, className?, children`. The view of the active tab, tied to its `Onglets` by the same `id` (`useId()`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `Menu`                     | `titre, elements: { libelle, action, icone?, desactive?, aide?, separe? }[], icone?, alignement?: "gauche" \| "droite", declencheur?, pleineLargeur?, versLeHaut?`. Arrows, Home, End, Escape. `aide`: one line under the entry, what it does to what; `separe`: a hairline above, between a group of view toggles and one of operations. `declencheur` replaces the title in the button (before its chevron), `pleineLargeur` takes the parent's width, `versLeHaut` opens above (the foot of a window)                                                                                                 |
| `Choix`                    | `options: { valeur, contenu, libelle?, groupe?, desactive? }[], valeur, onChange, forme?: "carte" \| "ligne" \| "tuile" \| "icone", compacte?, className?, aria-label`. Every exclusive choice: a `radiogroup`, arrows move and choose, Home and End, Space. One chosen look in every shape: `accent-obsidienne` edge on `surface-choisie`. `carte` draws its radio (`compacte`: radius 12, padding 12); `ligne` a short list's row; `tuile` a framed preview, ticked, `libelle` under it; `icone` a glyph named by `libelle`. `groupe` sets a `Legende` over each run; `className` lays the options out |
| `Dialogue`                 | `ouvert, titre, texte?, confirmer: { libelle, action, desactive? }, annuler, onFermer, children?`. Native `<dialog>`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `useConfirmation`          | `() => { demander(question), dialogue }`. One confirmation per screen: `demander({ titre, texte, libelle, annuler, action })` before what cannot be undone; put `dialogue` once in the screen's tree                                                                                                                                                                                                                                                                                                                                                                                                     |
| `Feuille`                  | `idTitre, onFermer, large?, trame?, children`. A sheet on the native `<dialog>`, mounted while open: the detail of a dictation, the news. Its "Fermer" is a soft button                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `EtatVide`                 | `titre, icone, texte?, actions?, niveau?`. Centred empty state                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `Bandeau`                  | `message, ton? = "alerte", icone?, actions?`. `alerte`: `role="alert"` and the triangle, a failed command is shown here, never swallowed; `info`: `role="status"`, no triangle, for an invitation or a proposal                                                                                                                                                                                                                                                                                                                                                                                          |
| `Etiquette`                | `children, compacte?, className?`. The one drawing of a small category next to a name: a tag, a word type, "Conseillé", "Utilisé", a count, the HUD's mode. Key radius, resting fill, body ink; never a pill, a border or the accent. `compacte` (small windows) takes the window's text role from `className`                                                                                                                                                                                                                                                                                           |
| `Touche` / `Touches`       | `libelle, compacte?`. One drawn key / a shortcut split into keys (`compacte`: 11px, small windows only) (`"Ctrl+Maj+Espace"`, `"⇧⌘Espace"`)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `Roue`                     | `cote? = 14, libelle?`. Waiting, unknown duration. Under reduced motion it stops turning and fades slowly in and out                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `BarreDouce`               | `libelle, valeur?` (0 to 1; without it, a `Roue`), `detail?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `Icone`                    | `symbole: Symbole, cote? = 16, epaisseur? = 1.6, plein?, comete?, className?`. One drawn icon per meaning (`SYMBOLES` lists them); takes the text color. `lucide-react` is for the Windows title bar only (ESLint enforces it)                                                                                                                                                                                                                                                                                                                                                                           |
| `cx`                       | `cx("a", cond && "b")`: joins class names                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## Tokens

Tailwind 4 utilities generated from `tokens.css`. Tailwind's own palette is
removed: only these exist. Every token of `tokens.css` is listed here, with
its role (`pnpm check:da` fails on one that is not); a new one gets a line
here and a comment there.

### Colors

Example: `text-encre-second bg-surface-repos`. Themes re-set them all.

| Token                                                                                                          | Role                                                                                            |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `fond-obsidienne`                                                                                              | the window's ground                                                                             |
| `surface-taillee`                                                                                              | a card's fill (the `surface-taillee` utility adds its hairline)                                 |
| `halo-voile`                                                                                                   | the slow halo behind the ground (FondOrganique)                                                 |
| `accent-obsidienne`                                                                                            | the accent: selection, progress, the chosen option's frame, the focus ring, what acts in a text |
| `accent-plein`                                                                                                 | the filled button, a switch that is on, a ticked radio or box                                   |
| `accent-plein-survol`                                                                                          | the filled button under the pointer (darker, so white stays above 4.5:1)                        |
| `ambre-repli`                                                                                                  | listening and recording, and nothing else                                                       |
| `eclat-comete`, `trait-comete`                                                                                 | the comet over a sidebar icon: its glow, its stroke                                             |
| `encoche`                                                                                                      | the black of the Mac's notch, which the docked pastille wraps                                   |
| `blanc`                                                                                                        | text and glyphs on `accent-plein`                                                               |
| `transparent`                                                                                                  | an edge kept for layout, not drawn                                                              |
| `encre-titre`                                                                                                  | ink of titles, names, a chosen option                                                           |
| `encre-corps`                                                                                                  | ink of body text                                                                                |
| `encre-second`                                                                                                 | ink of metadata, help, placeholders                                                             |
| `encre-eteinte`                                                                                                | ink of what is disabled, only                                                                   |
| `surface-effleuree`                                                                                            | a list row under the pointer; an option at rest                                                 |
| `surface-onglet`                                                                                               | an idle tab                                                                                     |
| `surface-repos`                                                                                                | a control at rest (field, picker)                                                               |
| `surface-bouton`                                                                                               | an idle soft button                                                                             |
| `surface-choisie`                                                                                              | what is chosen: a selected row, a chosen option                                                 |
| `surface-survol`                                                                                               | a bare control under the pointer (a glyph button, an icon option)                               |
| `surface-selection`                                                                                            | a soft button under the pointer, the active tab, a text selection                               |
| `surface-piste`                                                                                                | a switch's track, off; an empty gauge                                                           |
| `surface-contour`                                                                                              | the accent veil: the edge of a field that has focus or listens                                  |
| `pouce-eteint`                                                                                                 | a switch's thumb, off                                                                           |
| `voile`                                                                                                        | behind a dialog or a sheet                                                                      |
| `arete-filet`                                                                                                  | a hairline between rows                                                                         |
| `arete-controle`                                                                                               | the edge of a control or an option at rest                                                      |
| `arete-bandeau`                                                                                                | the edge of a banner, a floating list                                                           |
| `arete-survol`                                                                                                 | the edge of a control or an option under the pointer                                            |
| `arete-champ`                                                                                                  | the 3:1 edge of what is typed in or ticked (WCAG 1.4.11)                                        |
| `voix-1` to `voix-6`                                                                                           | speaker dots, away from amber and the accent                                                    |
| `teinte-gray`, `teinte-blue`, `teinte-indigo`, `teinte-orange`, `teinte-green`, `teinte-purple`, `teinte-teal` | the tint of a mode's square icon                                                                |

Fills go lightest first: `surface-effleuree`, `surface-onglet`,
`surface-repos`, `surface-bouton`, `surface-choisie`, `surface-survol`,
`surface-selection`, `surface-piste`. Each theme keeps the order, no two alike.

Three aliases say a role where the Swift name says a theme or a value. New
code writes the alias; `src/ui` does already.

| Alias             | Token               |
| ----------------- | ------------------- |
| `fond`            | `fond-obsidienne`   |
| `accent`          | `accent-obsidienne` |
| `encre-sur-plein` | `blanc`             |

The `teinte-*` names stay English: they are the keys a mode is saved with
(`tint`, the Swift app's format), not a palette to pick from.

`pnpm check:contrastes` measures every theme: 4.5:1 for text (7:1 in the two
high-contrast themes), 3:1 for a field's edge, the focus ring, a voice's dot,
a switch's thumb and the glyph on a `teinte-*` (4.5:1 in high contrast), and
the order of the fills. Obsidienne's block in `tokens.css` is a copy of
`@theme`: change `@theme`, then `node scripts/check-contrastes.mjs --ecrire`.

`succes` marks a successful operation, `erreur` an error or destructive
action. Both must pass the text contrast check. `plein` aliases `accent-plein`.
The active navigation row uses `nav-active`.
The fixed navy HUD uses `--hud-fond`, `--hud-encre`, `--hud-mode` and the
seven stops of `--hud-signal`. Its status is also conveyed in text.

### Spacing, sizes, radii

- Steps: `fin` 2, `serre` 4, `demi` 6, `petit` 8, `moyen` 12, `large` 16,
  `page` 24, `bloc` 32, `chapitre` 48. Numeric utilities walk the same 4px
  grid (`p-2` = 8px).
- Named sizes: `controle` 44 (`controle-fenetre` 28 in small windows and their previews), `recherche` 46, `gouttiere` 22–82 in the main window;
  `fil` 2, an accent stroke (the active row, the waiting arc); `barre` 222–265,
  the sidebar's width; `titre` 28, the title strip; `rangee-rubrique` 44, a
  sidebar row; `colonne` 1070, a page's reading width; `libelle` 160, the
  narrowest label of a `Rangee`.
- Radii: `rounded-touche` 5 (a drawn key), `rounded-icone` 8,
  `rounded-controle` 8, `rounded-ligne` 12, `rounded-carte` 16.
- A value in brackets (`px-[10px]`) is for what the grid has no step for,
  never for one it has.

### Depth, dimming

- Depth, lowest first: `z-colle` (a bar stuck in a page), `z-titre` (the
  title strip), `z-menu`, `z-depot` (the drop target over a screen),
  `z-notice`. A `<dialog>` is above them all.
- `opacity-desactive` (a disabled control), `opacity-appui` (a control being
  pressed), `opacity-attente` (what is quiet or waits). `pnpm check:da`
  refuses a `z-*` or an `opacity-*` in figures, but `opacity-0` and
  `opacity-100`.

### Text roles

Never a bare size, never a line height of its own (`leading-[...]`,
`text-[...]`: `pnpm check:da` refuses them). The main window uses a shared scale across platforms. The compact windows retain 13px body text.

| Role                 | Size / line    | For                                                                                                |
| -------------------- | -------------- | -------------------------------------------------------------------------------------------------- |
| `text-titre-page`    | 28–37 semibold | a page's title                                                                                     |
| `text-titre-section` | 17/22 semibold | a section's or a sheet's title                                                                     |
| `text-nom`           | 16/22          | a row's name: meeting, transcription, mode, model, vocabulary term; never `text-corps font-medium` |
| `text-corps`         | 14/20          | body and metadata, told apart by ink                                                               |
| `text-chapeau`       | 14/21          | the sentence under a page's or a step's title                                                      |
| `text-lecture`       | 14/23          | long text read as such: a dictation, a transcript's segment                                        |
| `text-legende`       | 12/18 mono     | section captions, spaced, capitals only                                                            |
| `text-second`        | 12/16          | small windows only (HUD, pastille, carnet, panneau)                                                |
| `text-mention`       | 12/16          | small windows only                                                                                 |

Nothing useful under 12px; `pnpm check:da` refuses `text-second` and
`text-mention` outside `src/fenetres`.

The full-window welcome uses `text-welcome-title` for the promise,
`text-welcome-example` for the simulated dictation and `text-welcome-copy`
for both supporting lines. The five strokes of the Klythi sign use
`--sign-inks` on Obsidienne and Porcelaine and the active theme elsewhere.
The sample shares the listening HUD and never opens an audio device.

`text-marque` is the 23px signature, `text-meta` is 13/18 Geist for row metadata, `text-titre-accueil` the 34–52px
welcome heading, `text-extrait` the 17–21px latest dictation.

### Surfaces, focus

`surface-taillee` (paper + 1px hairline), `shadow-flottant` (a
menu, a dialog lifting off the page), `focus-contour` (the one focus ring:
2px of `accent-obsidienne`, offset 1).

### Motion

A named curve and duration, never a hand-set one: `pnpm check:da` refuses
`duration-*`, `ease-*` but the tokens, `delay-*`, `animate-[...]`, a
`transition-*` without its `mouvement-*` on the same line, and any
`@keyframes`, `transition` or `animation` in a CSS file but `tokens.css`.
Reduced motion stops them all (`tokens.css`).

| Utility              | Curve, duration              | For                                      |
| -------------------- | ---------------------------- | ---------------------------------------- |
| `mouvement-vif`      | `ease-vif`, 160ms            | a press, a toggle                        |
| `mouvement-doux`     | `ease-doux`, 160ms           | hover, appear, a choice                  |
| `mouvement-ample`    | `ease-ample`, 220ms          | a screen change                          |
| `mouvement-jauge`    | `ease-jauge`, 620ms (bouncy) | a level that lives (the pastille's ring) |
| `mouvement-lineaire` | `ease-lineaire`, 200ms       | a gauge fed by a stream (a download)     |

Animations, each a token: `animate-roue` (the waiting arc turns),
`animate-derive` (the halo drifts), `animate-ecran` (a screen fades in),
`animate-comete` (the comet runs along a sidebar icon), `animate-flottant`
(a menu or dialog appears), `animate-barre` (an indeterminate bar sweeps).
`ease-balance` is the curve of what loops at its own pace.

## Art direction rules

- Page titles and actions share a 44px row. Below 680px of usable header
  width, actions move below the title and description. Keep the primary
  action aligned with the right edge on wider screens.
- In the setup flow, the navigation names the current step. Begin the
  content with its heading and keep the heading at the same top position
  on every step. Only separate consecutive rows, with no trailing rule.
  Model cards reserve 16px on each side including the progress indicator.
  The meeting illustration shares the actual pill layout and stays inert.

- Use `Stamp` for the six stable library textures and `Marque` for the signature, `symboleSeul` for its decorative mark.
- Distinguish the primary action by its accent and `shadow-action`.
  Use error ink only for alerts, invalid fields or destructive actions, always with a label or glyph. The search occupies its own row above transcript filters.
  List searches retain their text in memory until the window closes. Ctrl+F
  (⌘F on macOS) selects the current field. Arrows select a suggestion,
  Enter confirms or focuses a matching result, Escape clears the text.
  In Meetings one field handles both filtering and questions (HV-06).
  The adjacent Ask action and Enter submit a question, with clickable sources.
  Clearing a query preserves the open-actions filter. The sort picker aligns with the right edge of the list.
- Live sound has one drawing, `PixelMeter` (`src/fenetres/hud`), on
  `--hud-fond` in every theme: `wide` in the dictation bubble,
  `short` for a meeting's track (pastille, panneau), faded on both sides. The
  pastille's button keeps its sign, in a ring that brightens with the sound.
  Its corners (12) and the rail's share a centre: rail = 12 + the gap.
- Use `grain-trame` for the pixel corner and `carte-trame` for the tinted
  background of featured cards. The corner uses the luminance of `--grain`
  as a mask for the active accent ink, including after a theme change.
  Only the fade scales. Each square stays 3px wide on a 4px grid.
- Search, picker and filter controls share the soft button edge and 8px
  radius. The magnifier, chevron and filter labels identify these controls.
  Use a 4px inner radius for the inset segment. Keep the 3:1 themed
  edge on plain fields and radio indicators, and allow 4px inside scroll
  views for the full focus outline.
- `PreferenceList` gives `Groupe` and `Rangee` a flat layout in Settings and
  Models. Group titles use `text-titre-section`. The settings rail keeps
  its accessible section names alongside the matching glyphs.
- `Onglets` supports an `icon` per option and `underline` for a full-width rule.
  Model tabs keep their download subscriptions and form edits alive. The
  `storage-trame` bar estimates local sizes using complete downloads only.
  `PixelTile` aligns with the top of the model name. The selected model has
  a check mark, category tags keep the `Etiquette` background.
- Terms and replacements share the text-only `WordGrid`. Rows are 60px for
  two lines and taller if they wrap. At 672px of available width, show two
  320px or wider columns in keyboard order. A single result spans both columns.
  Installed and available packs keep full-width rows. As with models, align
  the motif with the top of the name and center the actions vertically.
  Vocabulary uses the 510px `trame` variant of `Feuille` for tests and transfers.
- `AudioCapsule` and `PixelTrack` share the HUD inks, play button and 5px grid
  for the transcript, meeting tracks, voice samples and sound previews.
  Show time and seeking only for a transport with a real clock.
- Keep list rows flat with hairline dividers. Project and meeting menus stay
  visible. The star on a project indicates one or more favorite segments.
- Meeting tracks stay above the summary, transcription, people and notes tabs.
  Timestamps focus the last segment started, or the first passage for an earlier note.
  Without a transcript, notes stay readable as plain text.
  Leaving People pauses a voice sample and preserves unfinished names.
- `actions-ligne` reveals controls over 160 ms on hover or keyboard focus,
  always visible for coarse pointers. Keep the space reserved.
- Use only tokens in `tokens.css`. Every control has a 24px minimum target.
- Every text through i18next: `useTranslation("reunions")`, keys in both
  `fr` and `en`. French is the default.

## Shortcuts and editing

The sidebar opens quick access with Ctrl+K (⌘K on macOS). Its commands
use the same routes as the sections. Starting a recording always requires
confirmation in the recording dialog. Dictation uses the configured system
shortcut. Keyboard capture, open dialogs and menus own their keystrokes.

Keep a mode or vocabulary draft in memory when switching sections. Explicit
save and discard belong to the editor. Do not send drafts to storage.
A reader shows segments where they exist and time divisions elsewhere.
Moving the playhead before playback must not start audio.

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
pnpm check:da            # no hard-coded color, motion or line height; every token documented
pnpm check:contrastes    # contrast of the twelve themes, order of the fills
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
`scripts/references.sh` (Docker needed), with Trame’s three bundled faces and
the date and zone fixed: a Mac or another Chromium moves 2% of the pixels. A
wanted change: `sh scripts/references.sh --ecrire`, look at the new images in
the diff, commit them.
Captures land in `test-results/captures/` at 1040 by 700: `windows-<rubrique>.png`,
`macos-<rubrique>.png`, `galerie*.png`. Compare them to the Trame reference.
Never launch the Tauri app on the Mac.
