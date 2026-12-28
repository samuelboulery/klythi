# Klythi contract

Every command, type and event the screens need, in `src-tauri/src/api/`
(one file per domain) and `src-tauri/src/klythi_settings.rs`, registered in
`specta_builder()` (`lib.rs`) and exported to `src/bindings.ts`. Every
command is implemented; the Rust doc comments are the reference, this page is
the map, and [Registered commands](#registered-commands) at the end lists all
of them, generated from `lib.rs`.

Rules for whoever changes a command: keep the signature where you can (add
`AppHandle` or `State<...>` parameters freely, they do not reach the bindings;
turning a command `async` does not change them either), return `ApiError`,
and change this page and `bindings.ts` in the same commit as any change of
shape. Then run `node scripts/check-contrat.mjs --ecrire`.

## Owners

| Owner        | Files                                                                                                       | Scope                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| T            | `text_model.rs`, `aux_models.rs`                                                                            | llama-server, catalog, Ollama, downloads                           |
| R            | `recording.rs`, `windows.rs` (pastille, carnet), `platform/`                                                | recording, pause, markers, notebook, call detection, window styles |
| D            | `dictation.rs`, `modes.rs`, `history.rs`, HUD in `windows.rs`                                               | dictation, modes, history, HUD                                     |
| P            | `voices.rs`                                                                                                 | voice separation and memory, `klythi-voix`, titles, questions      |
| L            | `library.rs`, `files.rs`, `export.rs`                                                                       | library, editor, file queue, exports                               |
| orchestrator | `settings.rs`, `lib.rs`, `klythi_settings.rs`, `Cargo.toml`, capabilities, main and panneau in `windows.rs` | wiring                                                             |

Screens and windows: Dictations, Modes, Transcriptions, Meetings, Models,
Settings (main window), HUD (`recording_overlay`), pastille, carnet, panneau.

## Errors

One type for every new command:

```ts
type ApiError = { code: ApiErrorCode; message: string };
```

`code` is stable and is what the interface branches on and translates:
`not_implemented`, `not_found`, `invalid_input`, `busy`, `no_text_model`,
`no_transcription_model`, `missing_model`, `missing_tool`,
`text_engine_failed`, `permission_denied`, `unsupported`, `cancelled`, `io`, `network`, `internal`.
`message` is English, for the log and a detail line. Commands already in the
fork return `Result<_, string>` and keep it until they are retired.

## Decisions

1. **Library folder.** The Tauri app data folder of `app.klythi.desktop` on
   both systems: `%APPDATA%\app.klythi.desktop\bibliotheque` on Windows (with
   `enregistrements`, `modeles`, `voix.empreintes` next to it),
   `~/Library/Application Support/app.klythi.desktop/` on macOS. No migration
   from `fr.murmur.windows`: only test data ever lived there.
   Never `~/Library/Application Support/murmur` (the Swift app, in daily
   use), and never the Swift app's variables `MURMUR_BIBLIOTHEQUE`,
   `MURMUR_REGLAGES`, `MURMUR_LLAMA`. Why: two apps writing one library would
   corrupt the one in daily use.
2. **Undo stack.** In the process's memory, one per open project
   (`open_project` creates it, `close_project` drops it), at most 100
   snapshots of segments, summary and actions; consecutive `set_text` on one
   segment are one step; each edit is saved at once; nothing survives a
   restart; no redo. Why: the Mac does the same, and a stack on disk would need
   a format for no user benefit.
3. **Long work.** One typed progress event per family, the whole state each
   time: `MeetingsState` (already emitted by `meetings/`: the recording's clock
   and levels, then each job of a library project: transcription, voices,
   summary, re-summary), `FileJobsChanged` (the file queue), `ModelDownload`
   (text and voice models). Handy's transcription models keep their
   `model-download-*` events. Why: the interface keeps one store per family and
   never merges partial updates.
4. **No online text service.** The text model is the bundled engine,
   Ollama, or Apple Intelligence on the Mac (on the device). Handy's providers (OpenAI and the others) are not a source:
   nothing dictated or recorded leaves the machine unless the user points
   Ollama at another one. A store that says `remote` reads as `local`, and
   Handy's post-processing never turns on. Why: the app promises that nothing
   leaves the computer, and its Store listing says so.
5. **One error type** (`ApiError`), because the fork's commands return bare
   strings the interface cannot branch on.
6. **Paths come from a dialog.** A command that reads or writes a file the
   webview names (`export_project`, `export_dictations`, `export_vocabulary`,
   `import_vocabulary`, `import_replacements`, `export_replacements`,
   `import_pack`, `export_vocabulary_pack`, `change_meeting_notes_dir_setting`,
   and a new `files.auto_export_dir` or absolute `text_model.local_model` in
   `set_klythi_settings`) refuses it with `invalid_input` unless the person
   picked it, or the folder holding it, in a dialog of the plugin since the
   app started (`api/picked.rs`: the dialog adds it to the file system
   plugin's scope, which no window may use otherwise).
   `export_project_beside` writes only in the folder of the project's media.
   Why: a script injected in the window could otherwise write over any file.
7. **Library keys Klythi does not know** (a newer Mac app's) are kept as read
   on a project, its meeting and its segments, and written back after the
   known ones (`Extra` in `klythi_core::library`). What Klythi writes itself
   carries none.

## Settings (`settings.rs`, orchestrator)

| Command                                           | Does                                 | Errors                                | Emits                                   | Called from                       |
| ------------------------------------------------- | ------------------------------------ | ------------------------------------- | --------------------------------------- | --------------------------------- |
| `get_klythi_settings() -> KlythiSettings`         | reads                                |                                       |                                         | every screen                      |
| `set_klythi_settings(settings) -> KlythiSettings` | checks, saves whole, returns as kept | `invalid_input` (first field refused) | `KlythiSettingsChanged`, `ModesChanged` | Settings, Modes, Models, Meetings |

Event `KlythiSettingsChanged { settings }`: after any write, including the
ones commands make (modes, detection rules, pastille dock).

`KlythiSettings` (field `klythi` of `AppSettings`, `#[serde(default)]` on
every struct, defaults from the Mac):

| Field                                                         | Default                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modes: Mode[]`                                               | the six shipped modes (below)                                                                                                                                                                                                                                                                           |
| `active_mode_id: string \| null`                              | null (first of the list)                                                                                                                                                                                                                                                                                |
| `dictation.next_mode_shortcut`                                | null                                                                                                                                                                                                                                                                                                    |
| `dictation.keep_history`                                      | true                                                                                                                                                                                                                                                                                                    |
| `dictation.history_days`                                      | 0 (never to trash), max 3650                                                                                                                                                                                                                                                                            |
| `dictation.trash_days`                                        | 30, 1 to 365                                                                                                                                                                                                                                                                                            |
| `meeting.detect_calls`                                        | false                                                                                                                                                                                                                                                                                                   |
| `meeting.process_after_stop`                                  | true                                                                                                                                                                                                                                                                                                    |
| `meeting.live_transcript`                                     | null: on only with a model that keeps up on this machine (`get_live_transcript_default`; a catalog speed of 4× or more, on the processor or on the graphics card in use), true or false once chosen (the carnet's "En direct" tab; the Mac's `enregistrementDirect`, there off and for the others only) |
| `meeting.pastille_dock`                                       | `{ edge: right, position: 0.3 }` (`left`, `right`, `top`; position 0 to 1 along the edge)                                                                                                                                                                                                               |
| `meeting.recognize_voices`                                    | true                                                                                                                                                                                                                                                                                                    |
| `meeting.summary_instructions`                                | "" (max 1000, template `perso`)                                                                                                                                                                                                                                                                         |
| `meeting.always_record_apps`, `never_record_apps`             | []                                                                                                                                                                                                                                                                                                      |
| `meeting.app_names`                                           | {} (displayed name by app id, for the two lists above; a rule from the pastille brings it)                                                                                                                                                                                                              |
| `close_explained`                                             | false (the first close of the main window said Klythi keeps running; written by `close_main_window` only)                                                                                                                                                                                               |
| `command_line_control`                                        | false (macOS only: `--toggle-transcription` and SIGUSR2 start a dictation only when on; elsewhere always allowed, `--cancel` everywhere)                                                                                                                                                                |
| `meeting.marker_shortcut`, `notebook_shortcut`                | `ctrl+alt+m`, `ctrl+alt+n` (`option` on macOS)                                                                                                                                                                                                                                                          |
| `text_model.source`                                           | `local` (the Mac app defaults to `apple`; klythi to the source every platform has)                                                                                                                                                                                                                      |
| `text_model.local_model`                                      | `gemma-4-E2B-it-Q4_0.gguf`, or an absolute `.gguf` path                                                                                                                                                                                                                                                 |
| `text_model.ollama_url`                                       | `http://127.0.0.1:11434`                                                                                                                                                                                                                                                                                |
| `text_model.ollama_model`                                     | ""                                                                                                                                                                                                                                                                                                      |
| `files.language`                                              | null (the dictation's)                                                                                                                                                                                                                                                                                  |
| `files.auto_cleanup`                                          | false                                                                                                                                                                                                                                                                                                   |
| `files.auto_export`, `auto_export_formats`, `auto_export_dir` | false, `["txt"]`, null (next to the media)                                                                                                                                                                                                                                                              |
| `files.export_options`                                        | `ExportOptions` defaults                                                                                                                                                                                                                                                                                |
| `theme: ColorTheme`                                           | `obsidienne`; also `systeme` (Obsidienne or Porcelaine by the OS), `nuit`, `ardoise`, `aubergine`, `lagune`, `porcelaine`, `sauge`, `glycine`, `lin`, `brume`, `contraste-sombre`, `contraste-clair`. Every window sets `data-theme` from it (`src/lib/theme.ts`)                                       |
| `zoom`                                                        | 100: zoom of the main window in percent, 80 to 200 (brought within on save). Applied by `src/lib/zoom.ts` (`setZoom`), changed in Settings, Appearance or by Cmd/Ctrl + − 0                                                                                                                             |
| `notifications.updates`, `meetings`, `files`                  | true, true, true (system notifications, sent while the main window is not in front; `updates` is macOS only)                                                                                                                                                                                            |

Kept in `AppSettings` with their commands: language, shortcut and
hold-or-toggle, paste, sounds, microphone, filler words, replacements
(`text_replacements`), vocabulary, HUD style and position, history limit,
audio retention, `meeting_template` and `meeting_notes_dir`. Event
`settings-changed { setting }` (untyped, kept from Handy): after a change of
`app_language`, `selected_language`, `spoken_languages`, `bindings`,
`shortcut_activation`, `overlay_position`, `overlay_style` and a few others;
the HUD and the panneau read `get_app_settings` again, the settings store too
(`settings::announce_changed`). A meeting's summary follows
`MeetingSettings::process_after_stop`, whenever a text model is ready.

## Dictation and HUD (`dictation.rs`, D)

| Command                             | Does                                      | Called from              |
| ----------------------------------- | ----------------------------------------- | ------------------------ |
| `get_hud_state() -> HudState`       | the HUD now, for a window that opens late | HUD, panneau, Dictations |
| `get_engine_state() -> EngineState` | the transcription engine now              | panneau, Dictations      |

Events:

- `HudState { phase, mode_name, mode_id, preview, mode_list, listening_since_ms, audio_ms }`
  on every change, to every window. `phase`: `hidden`, `listening { locked }`,
  `transcribing`, `formatting`, `copied` (the text waits on the clipboard,
  macOS without the automatic paste), `error { message, notice }` (3 s, split at the
  first ". " into title and detail; `notice`, the `Notice` it words: the HUD
  shows its translated title and explanation instead). `mode_name` is null for a raw mode (no chip, no
  tint, as on the Mac); `mode_id` is the dictation's mode, raw ones included,
  and marks it in the list. `mode_list`: show the list of modes for 2 s after
  `next_mode` during a dictation.
- `HudLevel { level }` 0 to 1, at most 30 a second, to `recording_overlay`
  only; 22 bars.
- `EngineState { status, model_name }` when it changes, to every window
  (the Mac's `EtatApp.Moteur`). `status` (`state` tag): `missing` (no model
  selected or not on disk), `loading`, `ready` (loaded, or loads at the first
  press), `busy` (transcribing a dictation or a history retry),
  `failed { message }` (the last load, Handy's English reason). Followed from
  Handy's `model-state-changed`, `model-download-complete`, `model-deleted`,
  `models-updated` and the HUD.

Kept from Handy: `change_binding`,
`change_shortcut_activation_setting`, `update_text_replacements` (max 200,
whole words, case and accents ignored, applied before the mode),
`update_custom_words`, `change_overlay_position_setting`,
`change_overlay_style_setting`. To retire once `HudState` is emitted: the
untyped `show-overlay`, `hide-overlay`, `mic-level`, `recording-ready`
(`overlay-notice` is gone: the notice rides in `HudState`).

## Modes (`modes.rs`, D)

`Mode { id, name, icon, tint, processing, instructions, apps, context, shortcut }`;
`processing`: `raw`, `cleanup`, `message`, `email`, `note`, `custom`,
`instruction` (the Mac's `brut`, `nettoyage`, `message`, `courriel`, `note`,
`personnalise`, `consigne`). Shipped, in this order: `00000001...` "Voix
brute" (raw), `00000005...` "Nettoyage" (cleanup), `00000002...` "Message",
`00000003...` "Courriel", `00000004...` "Note", `00000006...` "Consigne"
(instruction), ids `0000000N-0000-4000-8000-000000000000` (1 to 4 as on the
Mac). Settings saved before schema 4 get Nettoyage (after the first mode) and
Consigne (at the end) once, unless a mode of the same processing is there. Limits: 50 modes,
2000 characters of instructions, 2000 per context piece, 20 s for the text
model (then the raw text is pasted). Resolution at key press: the mode of the
pressed mode shortcut, then the first mode whose `apps` holds
`platform::foreground_app()`, then the active mode, then the first.

| Command                                 | Does                                                   | Errors                       | Emits                        | Called from         |
| --------------------------------------- | ------------------------------------------------------ | ---------------------------- | ---------------------------- | ------------------- |
| `list_modes() -> ModesChanged`          | modes and active id                                    |                              |                              | Modes, panneau, HUD |
| `create_mode(draft: ModeDraft) -> Mode` | appends                                                | `invalid_input`              | `ModesChanged`               | Modes               |
| `update_mode(mode) -> Mode`             | replaces by id                                         | `not_found`, `invalid_input` | `ModesChanged`               | Modes               |
| `delete_mode(id)`                       | removes, never the last                                | `not_found`, `invalid_input` | `ModesChanged`               | Modes               |
| `reorder_modes(ids)`                    | new order, every id once                               | `invalid_input`              | `ModesChanged`               | Modes               |
| `set_active_mode(id)`                   | mode used when no app claims one                       | `not_found`                  | `ModesChanged`               | Modes, panneau      |
| `next_mode() -> Mode`                   | next, wrapping; during a dictation only that dictation |                              | `ModesChanged` or `HudState` | shortcut            |
| `list_running_apps() -> AppRef[]`       | apps with a window, for the app picker                 | `unsupported` (macOS)        |                              | Modes, Settings     |

Event `ModesChanged { modes, active_id }`. `AppRef { id, name }`: `id` is the
lowercase executable on Windows (`outlook.exe`), the bundle id on macOS.

A mode's `shortcut` is a global shortcut (binding id `mode:<id>`, in
`shortcut/klythi.rs`), set at startup and after every change of the modes or
the settings, lifted by `suspend_all_bindings`. As on the Mac
(`Coordinateur.basculer`): a press opens a dictation in that mode, the next
press pastes it, whatever hold-or-toggle says; ignored while the text is
finished. A shortcut already taken (dictation, next mode, another mode,
marker, notebook; `option` and `alt` are one) or that the keyboard backend
cannot register is refused with `invalid_input`.

Handy's prompts and online post-processing are gone (audit C15): modes
replace them, and the settings forget their providers and API keys at the
first launch after the update.

## History (`history.rs`, D)

`Dictation { id, text, raw_text, timestamp, app_name, app_id, mode_name, language, audio_ms, audio_file, deleted_at }`.
Needs `app_name`, `app_id`, `mode_name`, `raw_text`, `deleted_at` columns in
Handy's SQLite table (a migration of D).

| Command                                                   | Does                                                                                                                            | Errors                                        | Emits                | Called from                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------- | -------------------------------- |
| `list_dictations(query: DictationQuery) -> DictationPage` | page, latest first; `search` in text and app, case and accents ignored; `trashed`; `cursor`, `limit` (50, max 200); read in SQL |                                               |                      | Dictations, panneau (`limit: 1`) |
| `get_dictation(id) -> Dictation`                          | one                                                                                                                             | `not_found`                                   |                      | Dictations                       |
| `trash_dictations(ids)`                                   | sets `deleted_at`                                                                                                               |                                               | `Updated` or `Reset` | Dictations                       |
| `trash_all_dictations()`                                  | whole history to trash                                                                                                          |                                               | `Reset`              | Dictations                       |
| `restore_dictation(id) -> Dictation`                      | out of trash                                                                                                                    | `not_found`                                   | `Updated`            | Dictations                       |
| `purge_dictation(id)`                                     | for good, with audio                                                                                                            | `not_found`, `invalid_input`                  | `Purged`             | Dictations                       |
| `empty_dictation_trash()`                                 |                                                                                                                                 |                                               | `Reset`              | Dictations                       |
| `copy_dictation(id, raw)`                                 | to clipboard; `raw`: the recognized text                                                                                        | `not_found`, `invalid_input`                  |                      | Dictations, panneau              |
| `reprocess_dictation(id, mode_id) -> string`              | runs a mode again, keeps nothing                                                                                                | `not_found`, `invalid_input`, `no_text_model` |                      | Dictations                       |
| `set_dictation_text(id, text) -> Dictation`               | replaces, old text to `raw_text`                                                                                                | `not_found`, `invalid_input`                  | `Updated`            | Dictations                       |
| `export_dictations(query, format: "txt" \| "json", path)` | all matching entries                                                                                                            | `io`                                          |                      | Dictations                       |

The cursor is the id of a page's last entry; its date (of deletion in the
trash) places the next page, so an entry trashed meanwhile still does. The
screen asks for the next page when the end of the list scrolls into view, and
keeps its button for the keyboard.

Event `DictationHistoryChanged`: `added { entry }`, `updated { entry }`,
`purged { id }`, `reset`.

Kept: `update_history_limit` (default 200: the newest unsaved dictations
kept, whatever the audio), `update_recording_retention_period { period:
RecordingRetentionPeriod }`: how long a dictation's audio is kept, `never`
(the text alone is saved), `preserve_limit` (as long as its dictation),
`days_3`, `weeks_2`, `months_3`. A duration removes the audio only, never the
text (`audio_file` turns `null`).

## Recording, pastille, carnet, detection (`recording.rs`, R)

Constants: poll 5 s, proposal 30 s, end countdown 60 s, marker flash 2.5 s,
consent reminder 8 s, silent track 20 s, announce 10 s (`ready` stays until
clicked). `CALL_APPS` and `BROWSERS`: Windows executables.

| Command                                      | Does                                                                                                                                                                                                                             | Errors                                                      | Emits                                    | Called from                |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------- | -------------------------- |
| `start_meeting(request: MeetingStart)`       | `{ title, app, microphone }`; `app`: that app's sound only (process loopback), null: whole system; no microphone: saved as a transcription. Refused before anything is recorded without a transcription model chosen and on disk | `busy`, `permission_denied`, `io`, `no_transcription_model` | `MeetingsState`, `PastilleState`         | Meetings, panneau          |
| `pause_meeting_recording()`                  | stops writing, clock stops                                                                                                                                                                                                       | `invalid_input`                                             | `MeetingsState`, `PastilleState`         | pastille, Meetings         |
| `resume_meeting_recording()`                 |                                                                                                                                                                                                                                  | `invalid_input`                                             | same                                     | pastille, Meetings         |
| `add_meeting_marker() -> NotebookLine`       | favorite at that point                                                                                                                                                                                                           | `invalid_input` (none, or paused)                           | `NotebookChanged`, `PastilleState`       | pastille, carnet, shortcut |
| `get_meeting_notebook() -> NotebookLine[]`   |                                                                                                                                                                                                                                  |                                                             |                                          | carnet                     |
| `get_meeting_transcript() -> LiveTranscript` | the live transcript, empty and not running without a recording or with `meeting.live_transcript` off                                                                                                                             |                                                             |                                          | carnet                     |
| `get_live_transcript_default() -> boolean`   | whether a meeting has a live transcript with `meeting.live_transcript` null: only with a transcription model that keeps up here; may list the compute devices once                                                               |                                                             |                                          | settings, Meetings         |
| `add_meeting_note(text) -> NotebookLine`     | at Enter, pauses left out; allowed while paused                                                                                                                                                                                  | `invalid_input`                                             | `NotebookChanged`                        | carnet                     |
| `get_pastille_state() -> PastilleState`      |                                                                                                                                                                                                                                  |                                                             |                                          | pastille                   |
| `set_pastille_collapsed(collapsed)`          | recording, paused, marker only                                                                                                                                                                                                   |                                                             | `PastilleState`                          | pastille                   |
| `dismiss_pastille()`                         | puts away `ready`, `failed`, `to_transcribe`                                                                                                                                                                                     |                                                             | `PastilleState`                          | pastille                   |
| `answer_meeting_proposal(answer)`            | `record`, `ignore`, `always_for_app`, `never_for_app`                                                                                                                                                                            | `invalid_input`                                             | `PastilleState`, `KlythiSettingsChanged` | pastille                   |
| `continue_meeting_recording()`               | cancels the proposed end                                                                                                                                                                                                         | `invalid_input`                                             | `PastilleState`                          | pastille                   |
| `process_meeting_job(id)`                    | queues a `pending` job, transcription only                                                                                                                                                                                       | `not_found`                                                 | `MeetingsState`                          | pastille, Meetings         |

Events:

- `PastilleState { shape, elapsed_secs, mic_level, others_level, notebook_open, collapsed }`,
  on each change and 4 a second while recording. `shape` (`shape` tag):
  `hidden`, `proposed { app }`, `recording`, `starting`,
  `ending { app_name, seconds_left }`, `paused`, `marker { position }`,
  `silent { track }`, `preparing { step: MeetingStep }`,
  `ready { meeting_id, title }`, `to_transcribe { job_id }`,
  `failed { message, openable, code }` (`code`: an `ApiErrorCode` or null;
  `no_transcription_model` is said in the app's words and leads to Models).
  Precedence while recording: ending, paused,
  marker, silent, starting, recording.
- `MeetingLevels { mic, others }`, 20 a second while recording (0 when paused),
  to `pastille` and `panneau` only; `mic` null without a microphone track. Their
  meters are the dictation's.
- `NotebookChanged { lines: { id, position_ms, text | null }[] }`, null text is
  a marker.
- `LiveTranscript { first, lines: { id, track, start_ms, end_ms, text }[],
pending, behind, running, failed }`, on each change while a meeting records
  with `meeting.live_transcript` on, and once empty at the stop. An event
  carries only the lines added since the one before: `first` is the `id` of
  its first line, the earlier ones are unchanged (0: start over, as at a new
  recording); `get_meeting_transcript` answers them all (`first` 0). `track` is
  `Moi` or `Autres`; `pending` the tracks where a voice was heard that is not
  written yet; `behind`: the machine skipped audio to catch up. A preview:
  the meeting is transcribed again from its files after the stop, and none
  of it is saved. Each track is cut by the voice detector at the pauses (a
  turn longer than 15 s at its quietest moment) and decoded by the chosen
  model, dictation first. Without headphones, what the speakers play is taken
  out of `Moi` (`meetings::echo`), here once the echo is found, after a few
  seconds, and from the first word in the final transcript. The cleaned track
  is kept as `<stamp>/moi-sans-echo/<stamp>.wav`: the `Moi` file of a
  meeting's `tracks` when it exists. The recorded one never changes.

`meeting.marker_shortcut` and `notebook_shortcut` are set while a meeting
records only (`add_meeting_marker`, `toggle_notebook`), and removed when it
stops however it stops, so the keys stay free for other apps otherwise.

Kept (`meetings::commands`): `get_meetings_state`, `stop_meeting_recording`,
`retry_meeting_job`, `dismiss_meeting_job`, `open_meeting_recordings_folder`,
and `MeetingsState { recording, jobs, revision }`. The contract adds
`RecordingStatus.paused` and `MeetingStep` `pending`,
`separating_voices { percent }` (already in `meetings/mod.rs`, unused), and
`code` on `MeetingStep` `failed { message, code }`: an `ApiErrorCode`, `io` or
`internal` when no other fits (always set since the UX audit; the type keeps null).
`no_transcription_model` when the recording was to be transcribed with no
model: its audio is kept, `retry_meeting_job` goes on once one is downloaded.
`text_engine_failed` (or another code of the text model) when the summary
failed: the transcript is saved, `retry_meeting_job` asks for the summary
again.
`dismiss_meeting_job` drops the job and its recovery note. Its audio is kept 30
days, then erased by a launch (`klythi_core::leftovers`), unless a project of
the library or its trash points at it.

Seams (`platform/`, not commands): `mic_users()`, `foreground_app()`,
`running_apps()`, `process_name(pid)`, `style_window(window, style)`.
Windows: stubs; macOS and Linux: `unsupported`.

## Voices, titles, questions (`voices.rs`, P)

| Command                                         | Does                                                                                      | Errors                                                     | Emits                                 | Called from                                |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------- | ------------------------------------------ |
| `get_voices_status() -> VoicesStatus`           | `{ enabled, tool_found, models_ready }`                                                   |                                                            |                                       | Meetings, Transcriptions, Models           |
| `separate_voices(id)`                           | queues separation (files: "Distinguer les voix"; meetings do it after the stop), undoable | `not_found`, `missing_tool`, `missing_model`, `busy`, `io` | `MeetingsState` (`separating_voices`) | Transcriptions                             |
| `list_unnamed_voices(id) -> UnnamedVoice[]`     | numbered voices, most talkative first; screen shows 4                                     | `not_found`                                                |                                       | Meetings, Transcriptions ("Qui parlait ?") |
| `list_known_people() -> KnownPerson[]`          |                                                                                           |                                                            |                                       | "Déjà connu" menu, Models                  |
| `rename_known_person(from, to)`                 | onto an existing name: merged                                                             | `not_found`, `invalid_input`                               | `KnownPeopleChanged`                  | Models                                     |
| `forget_known_person(name)`                     |                                                                                           | `not_found`                                                | `KnownPeopleChanged`                  | Models                                     |
| `list_summary_templates() -> SummaryTemplate[]` | `general`, `decisions`, `equipe`, `entretien`, `cours`, `perso`                           |                                                            |                                       | Meetings, Settings                         |
| `title_meeting(id) -> string`                   | asks the text model, renames                                                              | `not_found`, `no_text_model`, `busy`                       | revision                              | Meetings                                   |
| `ask_meeting(id, question) -> string`           | free question on one project                                                              | `not_found`, `invalid_input`, `no_text_model`, `busy`      |                                       | Meetings, Transcriptions                   |
| `ask_meetings(question) -> MeetingsAnswer`      | across all meetings, cited passages                                                       | `invalid_input`, `no_text_model`, `busy`                   |                                       | Meetings                                   |

Event `KnownPeopleChanged { people }`. Naming a voice and merging two voices
of a meeting stay `rename_meeting_speaker(id, from, to)` (kept; `busy` while
the meeting's report is being written); the report
stays `summarize_meeting(id, template)` and the template settings
`change_meeting_template_setting` and `change_meeting_notes_dir_setting`
(kept). Seam:
`learn_from_project(app, project)`, called by L after every save.

## Text model (`text_model.rs`, T)

Sources: `local` (bundled `llama-server`, `127.0.0.1` on a free port drawn at each start, start timeout
180 s, stop after 300 s idle, request timeout 300 s; it asks every request
for the key of the run, `LLAMA_API_KEY`), `ollama`, and `apple`: Apple
Intelligence (FoundationModels, macOS 26, Apple Silicon) through the Swift
bridge, 8 000 characters at once, offered on macOS only. `problem` for
`apple`: `apple_needs_newer_macos`, `apple_not_eligible`, `apple_turned_off`,
`apple_not_ready`. Catalog (as on the Mac): Gemma 4 E2B (default), Qwen3
1,7B, Gemma 4 E4B, with sizes and sha256.

| Command                                        | Does                                                                                                   | Errors                                                | Emits                         | Called from             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | ----------------------------- | ----------------------- |
| `get_text_model_status() -> TextModelStatus`   | `{ source, model, problem, server }`                                                                   |                                                       |                               | Models, Settings, Modes |
| `list_local_text_models() -> LocalTextModel[]` | catalog and disk                                                                                       |                                                       |                               | Models                  |
| `download_text_model(id)`                      | returns at once                                                                                        | `not_found`, `busy`                                   | `ModelDownload`               | Models                  |
| `cancel_text_model_download(id)`               | removes the partial file                                                                               | `not_found`                                           | `ModelDownload` (`cancelled`) | Models                  |
| `delete_text_model(id)`                        | stops the server first if needed                                                                       | `not_found`                                           |                               | Models                  |
| `list_ollama_models(base_url) -> string[]`     |                                                                                                        | `invalid_input`, `network`                            |                               | Models                  |
| `start_text_server()`                          | returns once it answers                                                                                | `missing_tool`, `no_text_model`, `text_engine_failed` | `TextServerState`             | Models                  |
| `stop_text_server()`                           |                                                                                                        |                                                       | `TextServerState`             | Models                  |
| `text_engine_log() -> string`                  | last 40 lines of `llama-server.log`, read by the app (the Store redirects its folder), empty when none | `io`                                                  |                               | Meetings                |
| `test_text_model() -> TextModelTest`           | one short request, `{ answer, elapsed_ms }`                                                            | `no_text_model`, `network`, `busy`                    |                               | Models                  |

Events: `TextServerState` (`stopped`, `starting { model }`, `running { model }`,
`failed { message }`); `ModelDownload { family: "text" | "voice", model_id, status }`,
`status`: `downloading { downloaded_bytes, total_bytes }`, `verifying`,
`done`, `cancelled`, `failed { message }`, at most 10 a second per model.
Seam: `ask(app, instructions, text) -> string`, blocking, for D, P and L.

The speech recognition of macOS (SpeechAnalyzer on macOS 26,
SFSpeechRecognizer on the device before) is a transcription model of Handy's
registry: id `apple-speech`, `source: "System"`, always `is_downloaded`, no
size, never downloaded or deleted, never auto-selected. Its path
`klythi-native://apple-speech` tells the transcription worker to run the
bridge instead of transcribe.cpp. No live preview; the older recognizer
asks for the speech recognition permission at its first load.

## Voice models (`aux_models.rs`, T)

Segmentation (pyannote 3.0, `model.onnx`, 5.99 MB) and voiceprint (CAM++,
29.6 MB), in `modeles/`.

| Command                           | Does             | Errors | Emits                     | Called from             |
| --------------------------------- | ---------------- | ------ | ------------------------- | ----------------------- |
| `list_aux_models() -> AuxModel[]` |                  |        |                           | Models                  |
| `download_aux_models()`           | the missing ones |        | `ModelDownload` (`voice`) | Models, "Qui parlait ?" |
| `cancel_aux_models_download()`    |                  |        | `ModelDownload`           | Models                  |
| `delete_aux_models()`             |                  | `busy` |                           | Models                  |

## Library and editor (`library.rs`, L)

Writes go through `MeetingManager::library()` then `touch_library()`, which
grows `MeetingsState.revision`: lists read again when it changes.

| Command                                              | Does                                                                                                                                       | Errors                                     | Called from              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | ------------------------ |
| `list_library(query: LibraryQuery) -> LibraryItem[]` | `search` (title, name, tags, text; case, accents, width ignored), `kind`, `tag`, `favorites_only`, `sort` (`modified`, `created`, `title`) |                                            | Transcriptions, Meetings |
| `open_project(id) -> ProjectDetail`                  | opens with an undo stack                                                                                                                   | `not_found`, `busy`                        | Transcriptions, Meetings |
| `close_project(id)`                                  | drops the stack                                                                                                                            |                                            | Transcriptions, Meetings |
| `edit_project(id, op: EditOp) -> ProjectDetail`      | applies, saves                                                                                                                             | `not_found`, `invalid_input`, `busy`, `io` | editor                   |
| `undo_project(id) -> ProjectDetail`                  |                                                                                                                                            | `not_found`, `invalid_input`               | editor (Ctrl+Z)          |
| `redo_project(id) -> ProjectDetail`                  | takes the last undo back, until the next edit                                                                                              | `not_found`, `invalid_input`               | editor (Ctrl+Y)          |
| `set_project_tags(id, tags) -> string[]`             | trimmed, deduped, known spelling kept                                                                                                      | `not_found`                                | Transcriptions, Meetings |
| `list_library_tags() -> string[]`                    |                                                                                                                                            |                                            | Transcriptions, Meetings |
| `list_trashed_projects() -> TrashedItem[]`           | the `corbeille` folder; `TrashedItem { file, item: LibraryItem \| null }`, `null` for a damaged file, which can only be purged             | `io`                                       | Transcriptions, Meetings |
| `restore_project(file) -> string`                    | back in the library, returns the id; `file` is a `TrashedItem`'s                                                                           | `not_found`, `invalid_input`, `io`         | Transcriptions, Meetings |
| `purge_project(file)`                                | erased for good, with a meeting's recording in `enregistrements` unless another project points at it; a user's media is never touched      | `not_found`, `io`                          | Transcriptions, Meetings |
| `reveal_project_source(id)`                          | media in the file manager                                                                                                                  | `not_found`, `io`                          | Transcriptions, Meetings |
| `open_library_folder()`                              | the library's folder in the file manager, where a `LibraryUnreadable` notice's files lie                                                   | `io`                                       | notices                  |

`EditOp` (tag `op`): `set_text { index, text }`, `merge_with_next { index }`,
`split { index, at_char }` (time pro rata of characters, speaker and favorite
copied), `set_speaker { index, speaker }`, `rename_speaker { from, to }`
(merges onto an existing name), `delete_segment { index }`,
`delete_matching { index }`, `set_favorite { index, favorite }`,
`insert_after { index }`, `set_bounds { index, start_ms, end_ms }`,
`shift_all { delta_ms }`, `replace_all { find, replace }`,
`merge_into_sentences`, `clean`.

Kept (`meetings::commands`, any project): `rename_meeting`, `delete_meeting`
(to the library's `corbeille`), `list_meetings`, `set_meeting_action_done`
and `rename_meeting_speaker`, which answer a `MeetingDetail`. Seam for P:
`replace_segments(app, id, segments)`.

## Files (`files.rs`, L)

| Command                                      | Does                                                                                        | Errors                                                 | Emits             | Called from                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------- | -------------------------------------- |
| `queue_files(paths, as_tracks) -> FileJob[]` | one job per file, or one multi-track job                                                    | `invalid_input`, `no_transcription_model`              | `FileJobsChanged` | Transcriptions (button, drag and drop) |
| `list_file_jobs() -> FileJob[]`              |                                                                                             |                                                        |                   | Transcriptions                         |
| `cancel_file_job(id)`                        | waiting or running                                                                          | `not_found`                                            | `FileJobsChanged` | Transcriptions                         |
| `dismiss_file_job(id)`                       | finished ones                                                                               | `not_found`, `busy`                                    | `FileJobsChanged` | Transcriptions                         |
| `retry_file_job(id, language?)`              | failed or cancelled ones, same files; with a language, a finished one too (another project) | `not_found`, `invalid_input`, `no_transcription_model` | `FileJobsChanged` | Transcriptions                         |

Event `FileJobsChanged { jobs: { id, names, state }[] }`, `state`: `waiting`,
`transcribing { percent }`, `done { project_id, heard_language }`
(`heard_language`: the language the file seems to be spoken in, only when it
is surely not the one it was transcribed in), `cancelled`,
`failed { message, reason }` (`reason`: `unreadable`, `empty`,
`transcription`, `not_saved`, `other`, worded by the interface; `message`
is English, a folded detail). Accepted: `FILE_EXTENSIONS`. A failure while the
main window is not in front also raises the notice `FileTranscriptionFailed`,
cleared once the queue holds no failed job.

## Export (`export.rs`, L)

Formats: `txt`, `md`, `srt`, `vtt`, `docx`, `json`, `csv`, `html`, `perso`.
`ExportOptions { timestamps, end_time, milliseconds, chars_per_line, multiple_lines, template, favorites_only, with_words }`
(defaults: all false, 0, `multiple_lines` true, template `[{debut}] {texte}`;
the template also reads the English names `{number}`, `{start}`, `{end}`,
`{duration}`, `{text}`, `{speaker}`).
The csv is separated by semicolons, with a byte order mark: what Excel opens as
columns on a French system.
Speakers always prefix their segments, as on the Mac. What an export adds
around the text (headings and labels of the Markdown report and the docx,
csv header, html title, "Moi", "Autres" and "Intervenant N", a default
title, the suggested file name) follows `app_language`, read by Rust:
French for `fr`, English otherwise. The library itself stays in French.

| Command                                                      | Does                                                                                                    | Errors                             | Called from         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------- |
| `export_project_text(id, format, options) -> string`         | for copy and preview, not docx                                                                          | `not_found`, `invalid_input`       | editor              |
| `export_project(id, format, path, options) -> string`        | writes to the picked path                                                                               | `not_found`, `invalid_input`, `io` | editor, auto export |
| `export_project_beside(id, format, path, options) -> string` | "write next to the media": never replaces a file (`name-2.ext`, `name-3.ext`), returns the path written | `not_found`, `invalid_input`, `io` | editor              |
| `export_file_name(id, format, with_words) -> string`         | save dialog default                                                                                     | `not_found`                        | editor              |

## Replacements file (`replacements.rs`, K1)

| Command                                           | Does                                                                                                                             | Errors                                                                                                          | Called from    |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------- |
| `import_replacements(path) -> { added, ignored }` | adds the rules of a JSON or CSV file to `text_replacements` and saves; `ignored` counts duplicates and lines that are not a rule | `invalid_input` (relative path, folder, over 1 MiB, not UTF-8, bad JSON, past 200 rules: nothing changes), `io` | settings, Text |
| `export_replacements(path) -> number`             | writes the list as the Mac's JSON, returns the count                                                                             | `invalid_input`, `io`                                                                                           | settings, Text |

## Vocabulary (`vocabulary.rs`)

The forms, in priority order, stay `AppSettings.custom_words`; the
pronunciations (`aliases`) and the kind of the terms that have any are in
`KlythiSettings.vocabulary`. Only `set_vocabulary` writes them, and
`set_klythi_settings` keeps the stored `vocabulary` whatever it is sent.

| Command                                                        | Does                                                                                                                                          | Errors                                                                           | Called from |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------- |
| `get_vocabulary() -> VocabularyTerm[]`                         | the terms, `{ form, aliases, kind }`, kind one of `other`, `proper-name`, `acronym`, `place`, `jargon`                                        | none                                                                             | Vocabulary  |
| `set_vocabulary(terms) -> VocabularyTerm[]`                    | replaces the list, trimmed, duplicates (case) dropped, a pronunciation equal to its form dropped; returns it as kept; `KlythiSettingsChanged` | `invalid_input` (past 200 terms, 8 pronunciations, 80 characters: nothing saved) | Vocabulary  |
| `add_vocabulary_term(term) -> VocabularyTerm[]`                | adds one term first, or its pronunciations to the term of the same form; returns the list as kept (picked in a dictation)                     | `invalid_input` (no form, or as `set_vocabulary`)                                | Dictations  |
| `try_vocabulary(text) -> { text, corrected }`                  | `text` as Klythi writes it after a model that never heard the list, and the forms it put in. Nothing saved or logged                          | none                                                                             | Vocabulary  |
| `get_vocabulary_status() -> { hearing, model_id, model_name }` | `hearing`: `while-listening` (the selected model takes the list: Whisper, Qwen3-ASR, FunASR, MOSS, Granite Speech), `after-only`, `no-model`  | none                                                                             | Vocabulary  |

## Vocabulary packs (`packs.rs`)

A `.klythipack` is JSON (`klythi_core::packs`, French keys, `format: 1`).
Eight packs come with the app (`crates/klythi-core/packs/`), off by default;
imported ones are copied to `<data>/packs/`, downloaded ones to
`<data>/packs/telecharges/`. The catalogue is static on klythi.app:
`https://klythi.app/packs/catalogue.json` (`{ format, packs: [{ id, version,
nom, description, termes, fichier, sha256, taille }] }`) with the files next
to it, written by `pnpm packs` into `site/packs/` from the included packs and
`crates/klythi-core/packs/en-ligne/` (`pnpm check:packs` in CI). A download
newer than an included pack replaces it; removing the download gives the
included version back. The active ids are
`KlythiSettings.vocabulary_packs`, written by these commands only. Pack
terms follow the person's own in the correction, the Whisper list and the
modes, matched by their spellings only.

| Command                                            | Does                                                                                                                                                                 | Errors                                                                                         | Called from |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------- |
| `list_packs() -> PackInfo[]`                       | every pack, included first: `{ id, version, name, description, term_count, sample, source, active }`, `source` `included`, `imported` or `downloaded`                | none                                                                                           | Vocabulary  |
| `set_pack_active(id, active) -> PackInfo[]`        | turns a pack on or off; `KlythiSettingsChanged`                                                                                                                      | `not_found`                                                                                    | Vocabulary  |
| `import_pack(path) -> PackInfo`                    | checks the file, copies it (same id: replaced), turns it on                                                                                                          | `invalid_input` (not a pack, an included pack's id, past 40 added), `io`                       | Vocabulary  |
| `remove_pack(id) -> PackInfo[]`                    | deletes an imported or downloaded pack and its file                                                                                                                  | `invalid_input` (included), `not_found`, `io`                                                  | Vocabulary  |
| `list_pack_catalogue() -> CataloguePack[]` (async) | the packs on klythi.app: `{ id, version, name, description, term_count, size, state }`, `state` `available`, `installed` or `update`; asked when the Packs tab opens | `network`                                                                                      | Vocabulary  |
| `download_pack(id) -> PackInfo` (async)            | downloads a catalogue pack, checks size, SHA-256, id and version, stores it; a new pack is turned on, an update keeps its state                                      | `not_found`, `network` (also a file failing its checks), `invalid_input` (past 40 added), `io` | Vocabulary  |
| `export_vocabulary_pack(path, name) -> number`     | writes the person's own terms as a pack, returns their count                                                                                                         | `invalid_input` (no term, relative path), `io`                                                 | Vocabulary  |

## Vocabulary file (`vocabulary_file.rs`)

The whole personal vocabulary in one `.klythivocab` file, to keep it when
changing computer (`klythi_core::vocabulary_file`: JSON, French keys,
`format: 1`, `type: "klythi-vocabulaire"`): the terms with their
pronunciations and kind (`termes`, as in a pack), the replacement rules
(`remplacements`), the ids of the packs on (`packsActifs`, included ones
too) and every imported or downloaded pack in full (`packs`, each
`{ origine: "importe" | "telecharge", pack }`). Nothing dictated goes in it.
The import adds and never removes: a known term (case aside) only gains its
missing pronunciations, and its kind if it had none; a rule whose spoken
word is here is left out; a pack is stored unless the same or a newer
version is here (an included pack is replaced only by a newer download);
the file's active packs are turned on as well.

| Command                                           | Does                                                                                                                                                         | Errors                                                                                                     | Called from |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ----------- |
| `export_vocabulary(path) -> VocabularyFileReport` | writes the file; `{ terms, replacements, packs, ignored }` counts what it holds (`ignored` 0)                                                                | `invalid_input` (relative path, folder), `io`                                                              | Vocabulary  |
| `import_vocabulary(path) -> VocabularyFileReport` | adds the file to what is here: new terms, new rules, packs added or updated; `ignored` counts rules already here and packs left out; `KlythiSettingsChanged` | `invalid_input` (relative path, not a vocabulary file, past 200 terms or 200 rules: nothing changes), `io` | Vocabulary  |

## macOS permissions (`permissions.rs`)

The first-launch screen (`src/app/Autorisations.tsx`) on macOS, shown at any
launch while the microphone is missing. Off macOS the reads
answer `supported: false` with everything `granted`, and the two others
`unsupported`; Windows keeps `get_windows_microphone_permission_status`.

| Command                                               | Does                                                                                                                      | Errors                    | Called from                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------ |
| `get_macos_permissions() -> MacPermissions`           | reads the three answers, prompts nothing                                                                                  |                           | App (startup), permissions screen (every second while shown) |
| `request_macos_permission(permission: MacPermission)` | the system prompt: microphone while `not_asked`, Accessibility while missing; otherwise opens System Settings at its pane | `unsupported`, `internal` | permissions screen                                           |
| `open_macos_privacy_settings(permission)`             | opens System Settings, Privacy & Security, at the pane                                                                    | `unsupported`, `internal` | app picker guide, or Accessibility after the first request   |

`MacPermissions { supported, microphone, accessibility, system_audio }`, each
an `Access`: `granted`, `denied` (or restricted), `not_asked`, `unknown`.
`MacPermission`: `microphone`, `accessibility`, `system_audio` (the meeting's
"Autres" track, `NSAudioCaptureUsageDescription`, read with the TCC preflight
since there is no public call; macOS asks for it at the first recording, so
the screen offers no prompt for it, only System Settings once refused).
Accessibility has no "never asked" on macOS: missing reads `not_asked`.
On macOS 27.3 and later, setup and Settings show the same optional guide
before opening System Settings with `open_macos_privacy_settings`. The user
can choose individual apps in System & App Protection Override. Pasting
requires neither Full Disk Access nor a global override. Opening the pane
does not grant access. A positive read does not identify the allowed apps.
Only older systems use the Accessibility prompt on explicit request.
Without control,
the shortcuts go through Carbon (`KeyboardImplementation::Tauri`, no `fn` nor
modifier alone) and a dictation is copied: `HudState` phase `copied`,
`TranscriptionCompleteEvent` outcome `copied`. With "Choose Apps", Klythi
checks the front app and uses its Paste command. If the check or paste
receipt fails, the text is copied for manual paste.

## Updates (`updates.rs`, orchestrator)

macOS, and Windows installed by the NSIS installer of the releases, update
themselves from the GitHub releases (`latest.json` of the latest release,
signed with the key whose public half is in `tauri.conf.json`; on Windows the
new installer runs in passive mode and starts Klythi again). The Store's
package updates through the Microsoft Store: the state reads
`supported: false`, `store_package: true`, and the two actions answer
`unsupported`; so does every other system. A check runs 30 s after launch, then every
6 hours, while `KlythiSettings.updates.auto_check` is on; an automatic check
that fails leaves the state as it was.

| Command                             | Does                                                                                                    | Errors                                                                                                 | Emits                                     | Called from               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------- | ------------------------- |
| `get_update_state() -> UpdateState` | the state, no check                                                                                     |                                                                                                        |                                           | settings (About), sidebar |
| `check_for_update() -> UpdateState` | asks GitHub; the state ends `up_to_date`, `available` or `failed`                                       | `busy` (a check or download runs), `unsupported`                                                       | `UpdateState`                             | settings (About), tray    |
| `install_update()`                  | checks again, downloads, installs, restarts through the event loop (a meeting is closed as on any quit) | `busy` (recording, or a download runs), `unsupported`; a failed download or install also sets `failed` | `UpdateState` (progress by whole percent) | settings (About)          |

Event `UpdateState { supported, store_package, current_version, phase }`,
`phase` tagged:
`idle`, `checking`, `up_to_date`, `available { version }`,
`downloading { version, progress: number \| null }` (0 to 1),
`restarting { version }`, `failed { code, message }`.
`store_package` is true on Windows when Klythi runs from its Store package
(MSIX: `GetCurrentPackageFullName` answers a length, not
`APPMODEL_ERROR_NO_PACKAGE`), false for the NSIS installer of the GitHub
releases and off Windows.
The tray's "Rechercher des mises à jour" opens Settings at About and checks
on macOS; on Windows, from the Store package, it opens the Store's
"Downloads and updates" (`ms-windows-store://downloadsandupdates`, also
Settings, About's "Ouvrir le Store"), whose button checks. The NSIS install
never updates itself: the tray drops the item, and Settings, About says to
download the installer again from klythi.app. The sidebar shows a found version with
"Mettre à jour", which calls `install_update`, then its progress. The
automatic check that finds a version sends a system notification, once per
version (below).

## Notifications (`notifications.rs`)

`system_notifications.rs` sends them in the system's centre (macOS:
`UNUserNotificationCenter`, authorization asked at the first one; Windows: a
toast under the package's AppUserModelID, the identifier outside the Store).
Each is sent only while the main window is not shown in front, and only when
its switch in `KlythiSettings.notifications` is on: a version found by the
automatic check (`updates`, macOS), a meeting job ended, ready or failed
(`meetings`), a file job done or failed (`files`). Texts are the `tray`
strings of `translation.json`, in the interface's language. A click opens
the main window at the news (`NavigateTo`): the meeting, the transcription,
or Settings, About.

| Command                    | Does                                                         | Errors | Emits | Called from              |
| -------------------------- | ------------------------------------------------------------ | ------ | ----- | ------------------------ |
| `send_test_notification()` | sends one at once, window in front or not (macOS asks first) |        |       | settings (Notifications) |

## Windows (`windows.rs`)

Labels: `main`, `recording_overlay` (HUD), `pastille`, `carnet`, `panneau`.
Small windows are created hidden at startup and styled by
`platform::style_window` (no taskbar button, no focus except the carnet,
hidden from capture). The HUD lets every click through
(`set_ignore_cursor_events`), as the Mac's does: it has no button.

Pastille: docked on the left or right edge of the work area (default right,
30 % down) or on top. On top, a Mac with a notch centers it over the notch,
above the menu bar, and the interface leaves the notch's width empty; any
other screen keeps the x where it was dropped. The window is sized to its
content (`set_pastille_size`), so nothing transparent catches clicks. A drop
docks on the nearest edge, or on top within 48 px of the top. Pulled from
anywhere, buttons included, by 4 px or more: below that it is a click. Rust
moves it (`drag_pastille`), not the system's window drag. Carnet: 372 x 480,
fixed, opened against the pastille on its inner side (below it on top).

On a Mac the pastille and the carnet are panels that never activate Klythi: a
click, a drag or a note typed leaves the user in the full screen app or on the
desktop where they are. Only "Ouvrir" and "Modèles", which show the main
window, go to it.

| Command                                      | Does                                                                                                                         | Errors                                     | Called from                          |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------ |
| `open_main_window(route: MainRoute \| null)` | shows main, emits `NavigateTo`                                                                                               |                                            | pastille ("Ouvrir"), panneau, carnet |
| `open_window(window: AppWindow)`             | carnet while recording; HUD and pastille refused                                                                             | `invalid_input`                            | pastille, panneau                    |
| `close_window(window)`                       | hides                                                                                                                        | `invalid_input` (pastille while recording) | carnet, panneau                      |
| `drag_pastille(glide: boolean)`              | follows the cursor until the release, then docks on the nearest edge and saves the dock; `glide`: false under reduced motion |                                            | pastille                             |
| `set_pastille_size(width, height)`           | fits the window to the content (logical px)                                                                                  | `invalid_input`                            | pastille                             |
| `get_pastille_layout() -> PastilleLayout`    | edge and notch width, also as an event                                                                                       |                                            | pastille                             |
| `quit_app()`                                 | stops and keeps a recording, quits                                                                                           |                                            | panneau                              |
| `close_main_window()`                        | marks `close_explained`, closes main as its close button does                                                                |                                            | main (`CloseExplanation`)            |

Event `NavigateTo { route: { screen, project_id } }`, `screen`: `dictations`,
`modes`, `transcriptions`, `meetings`, `models`, `settings`.
Event `PastilleLayout { edge, notch_width: number | null }`: after the
pastille is placed on another edge or screen.
Event `PastilleHover { inside }`, to `pastille` only, on a Mac: the cursor came
or left. WebKit follows it in the key window alone, which the pastille never is.
Event `CloseExplanation { tray }`: the first close of the main window that
leaves Klythi running (always on macOS; elsewhere with a tray icon or a
recording) is held, and the window says where Klythi stays (`tray`: menu bar
or notification area; otherwise the Dock, or the pastille) before
`close_main_window`.

Panneau, as on the Mac: a left click on the tray icon opens it against the
icon (under the menu bar item on macOS, by the clock on Windows; on Linux the
left click keeps the menu), the right click shows the menu. Status (`HudState`, `MeetingsState`), meeting row
(`start_meeting` or `stop_meeting_recording`), mode grid (`list_modes`,
`set_active_mode`), last dictation (`list_dictations` with `limit: 1`,
`copy_dictation`), footer (`open_main_window`, `quit_app`).

## Where the Mac was ambiguous, and the choice

- Mode raw values are French on the Mac; Klythi stores English snake_case,
  and its own icon keys and English tint names.
- The Mac's HUD has no locked state and shows no tint: `locked` kept (Handy
  has toggle), tint dropped.
- The Mac's history records neither mode nor duration nor language, and is not
  paginated: added because the brief asks for them.
- The Mac's notebook cannot edit or delete a line: neither can Klythi's.
- The Mac's "Toujours" remembers a calendar series (calendar out of scope):
  Klythi remembers the app (`always_for_app`), plus `never_for_app`, as the
  brief asks. The Mac's code says "Jamais par app".
- The Mac has no trial and no download cancel: added per the brief.
- The Mac's editor has no merge of two segments (only "Fusionner en phrases"
  and "Nettoyer le texte"): `merge_with_next` added per the brief, the Mac's
  two kept.
- Several files dropped on the Mac make one multi-track project: `as_tracks`
  keeps it possible; the default of the screen is the queue, as the brief asks.
- Export: the Mac's pdf and avid are left out; its speaker prefix has no
  toggle, so Klythi has none.
- Undo on the Mac does not restore a summary rewritten by a rename: Klythi
  snapshots it too.

## For the orchestrator

- Capabilities: add `pastille`, `carnet`, `panneau` to the windows of
  `capabilities/default.json` (core events and commands); the dialog plugin's
  save and open for `main` (exports, file picker).
- Asset protocol: already on with scope `**`; narrow it to the app data folder
  and the media folders the user opens, for playback of tracks and voice
  samples.
- `windows` crate features for `platform/windows.rs` and process loopback:
  `Win32_Media_Audio` (`IAudioSessionManager2`, `IAudioSessionControl2`,
  `ActivateAudioInterfaceAsync`), `Win32_System_Com`,
  `Win32_System_ProcessStatus` if `GetModuleBaseNameW` is used. Already there:
  `Win32_UI_WindowsAndMessaging`, `Win32_System_Threading`,
  `Win32_Foundation`.
- docx: needs a zip writer. `zip` is already in `Cargo.lock` (transitive), so
  a direct dependency adds no crate; `crc32fast` is there too for a stored
  zip written by hand.
- Bundle: `llama-server` and `klythi-voix` as sidecars (`externalBin`).
- `pnpm install --frozen-lockfile` fails on pnpm 11 with
  `ERR_PNPM_IGNORED_BUILDS` (esbuild); it wrote an untracked
  `pnpm-workspace.yaml` with `allowBuilds: esbuild: set this to true or false`
  in this worktree. Decide `esbuild: true` there, per the pnpm rule.

## Registered commands

<!-- commandes:debut -->

212 commands, 206 called by the interface. Generated from
`specta_builder()` by `node scripts/check-contrat.mjs --ecrire`;
`pnpm check:contrat` fails in CI when this list is stale. A command no
screen calls is kept on purpose (remote control, a window the tests do not
open) or is to retire.

| Module                 | Command                                      | Called by the interface |
| ---------------------- | -------------------------------------------- | ----------------------- |
| `api::aux_models`      | `cancel_aux_models_download`                 | yes                     |
| `api::aux_models`      | `delete_aux_models`                          | yes                     |
| `api::aux_models`      | `download_aux_models`                        | yes                     |
| `api::aux_models`      | `list_aux_models`                            | yes                     |
| `api::dictation`       | `get_engine_state`                           | yes                     |
| `api::dictation`       | `get_hud_state`                              | yes                     |
| `api::export`          | `export_file_name`                           | yes                     |
| `api::export`          | `export_project`                             | yes                     |
| `api::export`          | `export_project_beside`                      | yes                     |
| `api::export`          | `export_project_text`                        | yes                     |
| `api::files`           | `cancel_file_job`                            | yes                     |
| `api::files`           | `dismiss_file_job`                           | yes                     |
| `api::files`           | `list_file_jobs`                             | yes                     |
| `api::files`           | `queue_files`                                | yes                     |
| `api::files`           | `retry_file_job`                             | yes                     |
| `api::history`         | `copy_dictation`                             | yes                     |
| `api::history`         | `empty_dictation_trash`                      | yes                     |
| `api::history`         | `export_dictations`                          | yes                     |
| `api::history`         | `get_dictation`                              | yes                     |
| `api::history`         | `list_dictations`                            | yes                     |
| `api::history`         | `purge_dictation`                            | yes                     |
| `api::history`         | `reprocess_dictation`                        | yes                     |
| `api::history`         | `restore_dictation`                          | yes                     |
| `api::history`         | `set_dictation_text`                         | yes                     |
| `api::history`         | `trash_all_dictations`                       | yes                     |
| `api::history`         | `trash_dictations`                           | yes                     |
| `api::library`         | `close_project`                              | yes                     |
| `api::library`         | `edit_project`                               | yes                     |
| `api::library`         | `list_library`                               | yes                     |
| `api::library`         | `list_library_tags`                          | yes                     |
| `api::library`         | `list_trashed_projects`                      | yes                     |
| `api::library`         | `open_library_folder`                        | yes                     |
| `api::library`         | `open_project`                               | yes                     |
| `api::library`         | `purge_project`                              | yes                     |
| `api::library`         | `redo_project`                               | yes                     |
| `api::library`         | `restore_project`                            | yes                     |
| `api::library`         | `reveal_project_source`                      | yes                     |
| `api::library`         | `set_project_tags`                           | yes                     |
| `api::library`         | `undo_project`                               | yes                     |
| `api::modes`           | `create_mode`                                | yes                     |
| `api::modes`           | `delete_mode`                                | yes                     |
| `api::modes`           | `list_modes`                                 | yes                     |
| `api::modes`           | `list_running_apps`                          | yes                     |
| `api::modes`           | `next_mode`                                  | no                      |
| `api::modes`           | `reorder_modes`                              | yes                     |
| `api::modes`           | `set_active_mode`                            | yes                     |
| `api::modes`           | `update_mode`                                | yes                     |
| `api::notifications`   | `send_test_notification`                     | yes                     |
| `api::packs`           | `download_pack`                              | yes                     |
| `api::packs`           | `export_vocabulary_pack`                     | yes                     |
| `api::packs`           | `import_pack`                                | yes                     |
| `api::packs`           | `list_pack_catalogue`                        | yes                     |
| `api::packs`           | `list_packs`                                 | yes                     |
| `api::packs`           | `remove_pack`                                | yes                     |
| `api::packs`           | `set_pack_active`                            | yes                     |
| `api::permissions`     | `get_macos_permissions`                      | yes                     |
| `api::permissions`     | `open_macos_privacy_settings`                | yes                     |
| `api::permissions`     | `request_macos_permission`                   | yes                     |
| `api::recording`       | `add_meeting_marker`                         | yes                     |
| `api::recording`       | `add_meeting_note`                           | yes                     |
| `api::recording`       | `answer_meeting_proposal`                    | yes                     |
| `api::recording`       | `continue_meeting_recording`                 | yes                     |
| `api::recording`       | `dismiss_pastille`                           | yes                     |
| `api::recording`       | `get_live_transcript_default`                | yes                     |
| `api::recording`       | `get_meeting_notebook`                       | yes                     |
| `api::recording`       | `get_meeting_transcript`                     | yes                     |
| `api::recording`       | `get_pastille_state`                         | yes                     |
| `api::recording`       | `pause_meeting_recording`                    | yes                     |
| `api::recording`       | `process_meeting_job`                        | yes                     |
| `api::recording`       | `resume_meeting_recording`                   | yes                     |
| `api::recording`       | `set_pastille_collapsed`                     | no                      |
| `api::recording`       | `start_meeting`                              | yes                     |
| `api::replacements`    | `export_replacements`                        | yes                     |
| `api::replacements`    | `import_replacements`                        | yes                     |
| `api::settings`        | `get_klythi_settings`                        | yes                     |
| `api::settings`        | `set_klythi_settings`                        | yes                     |
| `api::text_model`      | `cancel_text_model_download`                 | yes                     |
| `api::text_model`      | `delete_text_model`                          | yes                     |
| `api::text_model`      | `download_text_model`                        | yes                     |
| `api::text_model`      | `get_text_model_status`                      | yes                     |
| `api::text_model`      | `list_local_text_models`                     | yes                     |
| `api::text_model`      | `list_ollama_models`                         | yes                     |
| `api::text_model`      | `start_text_server`                          | yes                     |
| `api::text_model`      | `stop_text_server`                           | yes                     |
| `api::text_model`      | `test_text_model`                            | yes                     |
| `api::text_model`      | `text_engine_log`                            | yes                     |
| `api::updates`         | `check_for_update`                           | yes                     |
| `api::updates`         | `get_update_state`                           | yes                     |
| `api::updates`         | `install_update`                             | yes                     |
| `api::vocabulary`      | `add_vocabulary_term`                        | yes                     |
| `api::vocabulary`      | `get_vocabulary`                             | yes                     |
| `api::vocabulary`      | `get_vocabulary_status`                      | yes                     |
| `api::vocabulary`      | `set_vocabulary`                             | yes                     |
| `api::vocabulary`      | `try_vocabulary`                             | yes                     |
| `api::vocabulary_file` | `export_vocabulary`                          | yes                     |
| `api::vocabulary_file` | `import_vocabulary`                          | yes                     |
| `api::voices`          | `ask_meeting`                                | yes                     |
| `api::voices`          | `ask_meetings`                               | yes                     |
| `api::voices`          | `forget_known_person`                        | yes                     |
| `api::voices`          | `get_voices_status`                          | yes                     |
| `api::voices`          | `list_known_people`                          | yes                     |
| `api::voices`          | `list_summary_templates`                     | yes                     |
| `api::voices`          | `list_unnamed_voices`                        | yes                     |
| `api::voices`          | `rename_known_person`                        | no                      |
| `api::voices`          | `separate_voices`                            | yes                     |
| `api::voices`          | `title_meeting`                              | yes                     |
| `api::windows`         | `close_main_window`                          | yes                     |
| `api::windows`         | `close_window`                               | yes                     |
| `api::windows`         | `drag_pastille`                              | yes                     |
| `api::windows`         | `get_pastille_layout`                        | yes                     |
| `api::windows`         | `open_main_window`                           | yes                     |
| `api::windows`         | `open_window`                                | yes                     |
| `api::windows`         | `quit_app`                                   | yes                     |
| `api::windows`         | `set_pastille_size`                          | yes                     |
| `commands`             | `get_app_settings`                           | yes                     |
| `commands`             | `get_default_settings`                       | yes                     |
| `commands`             | `initialize_enigo`                           | yes                     |
| `commands`             | `initialize_shortcuts`                       | yes                     |
| `commands`             | `open_recordings_folder`                     | yes                     |
| `commands`             | `set_log_level`                              | yes                     |
| `commands::audio`      | `change_airpods_mode_setting`                | yes                     |
| `commands::audio`      | `check_custom_sounds`                        | yes                     |
| `commands::audio`      | `get_available_microphones`                  | yes                     |
| `commands::audio`      | `get_available_output_devices`               | yes                     |
| `commands::audio`      | `get_windows_microphone_permission_status`   | yes                     |
| `commands::audio`      | `open_microphone_privacy_settings`           | yes                     |
| `commands::audio`      | `play_test_sound`                            | yes                     |
| `commands::audio`      | `set_clamshell_microphone`                   | yes                     |
| `commands::audio`      | `set_selected_channel`                       | yes                     |
| `commands::audio`      | `set_selected_microphone`                    | yes                     |
| `commands::audio`      | `set_selected_output_device`                 | yes                     |
| `commands::audio`      | `update_microphone_mode`                     | yes                     |
| `commands::history`    | `update_history_limit`                       | yes                     |
| `commands::history`    | `update_recording_retention_period`          | yes                     |
| `commands::models`     | `cancel_download`                            | yes                     |
| `commands::models`     | `delete_model`                               | yes                     |
| `commands::models`     | `download_model`                             | yes                     |
| `commands::models`     | `get_available_models`                       | yes                     |
| `commands::models`     | `get_current_model`                          | yes                     |
| `commands::models`     | `rescan_local_models`                        | yes                     |
| `commands::models`     | `set_active_model`                           | yes                     |
| `helpers::clamshell`   | `is_laptop`                                  | yes                     |
| `meetings::commands`   | `change_meeting_notes_dir_setting`           | yes                     |
| `meetings::commands`   | `change_meeting_template_setting`            | yes                     |
| `meetings::commands`   | `delete_meeting`                             | yes                     |
| `meetings::commands`   | `dismiss_meeting_job`                        | yes                     |
| `meetings::commands`   | `get_meetings_state`                         | yes                     |
| `meetings::commands`   | `list_meetings`                              | yes                     |
| `meetings::commands`   | `open_meeting_recordings_folder`             | yes                     |
| `meetings::commands`   | `rename_meeting`                             | yes                     |
| `meetings::commands`   | `rename_meeting_speaker`                     | yes                     |
| `meetings::commands`   | `retry_meeting_job`                          | yes                     |
| `meetings::commands`   | `set_meeting_action_done`                    | yes                     |
| `meetings::commands`   | `stop_meeting_recording`                     | yes                     |
| `meetings::commands`   | `summarize_meeting`                          | yes                     |
| `notices`              | `dismiss_notice`                             | yes                     |
| `notices`              | `get_active_notices`                         | yes                     |
| `secure_input`         | `get_secure_input_status`                    | yes                     |
| `secure_input`         | `run_keyboard_diagnostic`                    | yes                     |
| `shortcut`             | `change_app_language_setting`                | yes                     |
| `shortcut`             | `change_append_trailing_space_setting`       | yes                     |
| `shortcut`             | `change_audio_feedback_setting`              | yes                     |
| `shortcut`             | `change_audio_feedback_volume_setting`       | yes                     |
| `shortcut`             | `change_auto_submit_key_setting`             | yes                     |
| `shortcut`             | `change_auto_submit_setting`                 | yes                     |
| `shortcut`             | `change_autostart_setting`                   | yes                     |
| `shortcut`             | `change_binding`                             | yes                     |
| `shortcut`             | `change_chinese_script_setting`              | yes                     |
| `shortcut`             | `change_clipboard_handling_setting`          | yes                     |
| `shortcut`             | `change_debug_mode_setting`                  | yes                     |
| `shortcut`             | `change_experimental_enabled_setting`        | yes                     |
| `shortcut`             | `change_extra_recording_buffer_setting`      | yes                     |
| `shortcut`             | `change_filler_word_removal_enabled_setting` | yes                     |
| `shortcut`             | `change_hold_threshold_ms_setting`           | yes                     |
| `shortcut`             | `change_keyboard_implementation_setting`     | no                      |
| `shortcut`             | `change_language_detection_setting`          | yes                     |
| `shortcut`             | `change_language_detection_window_setting`   | yes                     |
| `shortcut`             | `change_lazy_stream_close_setting`           | yes                     |
| `shortcut`             | `change_long_form_chunking_setting`          | yes                     |
| `shortcut`             | `change_mute_while_recording_setting`        | yes                     |
| `shortcut`             | `change_overlay_position_setting`            | yes                     |
| `shortcut`             | `change_overlay_style_setting`               | yes                     |
| `shortcut`             | `change_paste_delay_after_ms_setting`        | yes                     |
| `shortcut`             | `change_paste_delay_ms_setting`              | yes                     |
| `shortcut`             | `change_paste_method_setting`                | yes                     |
| `shortcut`             | `change_reliable_paste_setting`              | yes                     |
| `shortcut`             | `change_selected_language_setting`           | yes                     |
| `shortcut`             | `change_shortcut_activation_setting`         | yes                     |
| `shortcut`             | `change_show_tray_icon_setting`              | yes                     |
| `shortcut`             | `change_show_whats_new_on_update_setting`    | yes                     |
| `shortcut`             | `change_sound_theme_setting`                 | yes                     |
| `shortcut`             | `change_spoken_languages_setting`            | yes                     |
| `shortcut`             | `change_start_hidden_setting`                | yes                     |
| `shortcut`             | `change_theme_setting`                       | yes                     |
| `shortcut`             | `change_transcribe_accelerator_setting`      | yes                     |
| `shortcut`             | `change_transcribe_gpu_device`               | yes                     |
| `shortcut`             | `change_translate_to_english_setting`        | yes                     |
| `shortcut`             | `change_typing_tool_setting`                 | yes                     |
| `shortcut`             | `change_vad_backend_setting`                 | yes                     |
| `shortcut`             | `change_vad_enabled_setting`                 | yes                     |
| `shortcut`             | `change_whats_new_last_seen_version_setting` | yes                     |
| `shortcut`             | `change_word_correction_threshold_setting`   | yes                     |
| `shortcut`             | `get_available_accelerators`                 | yes                     |
| `shortcut`             | `get_available_typing_tools`                 | no                      |
| `shortcut`             | `get_keyboard_implementation`                | no                      |
| `shortcut`             | `reset_binding`                              | yes                     |
| `shortcut`             | `resume_all_bindings`                        | yes                     |
| `shortcut`             | `suspend_all_bindings`                       | yes                     |
| `shortcut`             | `update_custom_words`                        | yes                     |
| `shortcut`             | `update_text_replacements`                   | yes                     |
| `shortcut::handy_keys` | `start_handy_keys_recording`                 | yes                     |
| `shortcut::handy_keys` | `stop_handy_keys_recording`                  | yes                     |

<!-- commandes:fin -->
