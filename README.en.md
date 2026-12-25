<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="96" height="96" alt="">
</p>

<h1 align="center">Klythi</h1>

<p align="center">
  Dictation and meeting notes, on your computer.<br>
  Windows and macOS. No account, no telemetry, your voice is never sent.
</p>

<p align="center">
  <a href="https://klythi.app/en/#telecharger">Download</a> ·
  <a href="LICENSE">MIT license</a> ·
  <a href="docs/confidentialite.md">Privacy</a> ·
  <a href="BUILD.md">Build</a> ·
  <a href="README.md">Français</a>
</p>

---

Hold a shortcut, speak, release: the text is typed into the app you are using.
In a meeting, the app records your microphone and the computer’s sound (the
call included), transcribes, identifies the speakers and writes the summary.
Speech recognition and the text model run on the device, offline too once the models are downloaded.

Free and open source, version 1.0.0, in beta. The interface is in French and English;
the developer documentation is in French.

## Download

- **Windows and Mac**: from [klythi.app](https://klythi.app/en/#telecharger), or
  the [latest release on GitHub](https://github.com/samuelboulery/klythi/releases/latest).
- **Microsoft Store**: a version signed by Microsoft, in private beta. Ask for
  access on [klythi.app](https://klythi.app/en/#beta-windows).

## What it does

**Dictation.** Ctrl+Space on Windows, Ctrl+Option+Space on macOS (configurable).
The history keeps each dictation with the name of the app it was typed into.

**Modes.** A mode decides what happens to the dictation before it is pasted.
Six come with the app: Raw voice (the text as spoken, punctuated), Cleanup
(hesitations removed, punctuation restored), Message, Email, Note (as a list)
and Instruction (an instruction applied to the selected text: “shorter”, “in
English”). More can be made with your own instructions. Each mode can have its
own shortcut and switch on by itself when a given app is frontmost.

**Vocabulary.** The names, acronyms and industry terms the model gets wrong:
Klythi hands them to it while listening when it can take them, or corrects
right after the dictation; the list can be exported and imported. Replacements
turn one dictated word into another (spoken punctuation included), and ten
industry packs (law, healthcare, software, finance…) switch on in one click.

**Meetings.** Two tracks are recorded, yours and everyone else’s. The app can
offer to record as soon as a video call app takes the microphone, and the
transcript shows live while recording. When you stop, it transcribes,
identifies the speakers and remembers the voices you name so it recognizes them
next time. The summary, the action items and the answers to questions (“what
did we decide about the budget?”, asked of one meeting or all of them) come
from the text model, on the computer; the summary follows the template of your
choice.

**Transcriptions.** Drop an audio or video file, or one file per speaker to be
merged in time order. An editor fixes the text, the names and the timestamps.
Export to txt, Markdown, srt, vtt, csv, html, json, Word, or a line template of
your own.

A click on Klythi's icon (menu bar on a Mac, notification area on Windows)
opens a panel that switches modes, copies the last dictation, starts
a meeting or transcribes a file. The interface is in French or English, with
twelve themes: dark, light or high contrast.

## Models

The installer ships no model: each one is downloaded once, from the Models
section, and stays on the computer. On macOS 26, the models built into the
system (speech recognition, Apple Intelligence) dictate and summarize without
downloading anything from Klythi (macOS gets them from Apple, with Apple
Intelligence turned on).

| Use                                | Available models                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| Transcription                      | Parakeet, Whisper, Moonshine, Canary                                         |
| Text (modes, summaries, questions) | Gemma 4 E2B and E4B, Qwen3 1.7B, through a bundled `llama-server`; or Ollama |
| Meeting voices                     | pyannote 3.0 (segmentation), CAM++ (voiceprints), 36 MB                      |

Expect 35 MB to 2.4 GB for the dictation model (more for the largest in the
list), 36 MB for voices, plus 1.3 to 4.6 GB for the text model used by modes
and summaries (2.8 GB by default).

## Privacy

Audio, transcripts, summaries and voiceprints stay in the app’s data folder.
The network is used for four things: downloading a model when you ask
(`huggingface.co`), reading the list of vocabulary packs
on `klythi.app` when you open the Packs tab, looking for an update on
`github.com` (macOS, and Windows outside the Microsoft Store, at launch then
every 6 hours, can be turned off in About),
and reaching an Ollama server if you point it at another machine, which then
receives the text given to the text model, meeting transcripts included. The technical
log holds no dictated text and no meeting title.

Voiceprints are biometric data: “Delete”, in Models, erases them. Tell the
participants before you record a meeting. Details in
[docs/confidentialite.md](docs/confidentialite.md) (English below the French).

## Requirements

- **Windows 10 or 11** on x64, **Windows 11** on ARM64, where speaker identification
  runs under x64 emulation.
- **macOS 13.3 or later**, Apple Silicon. Recording the computer’s sound needs
  macOS 14.2. Only the microphone is needed to dictate; automatic paste
  and the sound of other apps each have their own permission, optional.

## Building from source

Stable Rust, Node 24 and pnpm (never npm or yarn).

```bash
pnpm install --frozen-lockfile
pnpm tauri dev
```

The helper binaries (`llama-server`, `klythi-voix`) are staged before building
an installer. Per-OS prerequisites, NSIS and dmg installers, and the Store’s
MSIX package are covered in [BUILD.md](BUILD.md).

## Contributing

Start with [AGENTS.md](AGENTS.md): repository rules, layout, and the checks to
run before a commit. Commits use conventional prefixes (`feat:`, `fix:`,
`docs:`...) and are written in French.

```
crates/klythi-core   pure logic: library, voices, modes, export
crates/klythi-voix   helper binary for speaker separation (sherpa-onnx)
src-tauri            commands, platform, windows, text model
src                  React and TypeScript interface
```

## Credits and license

This project is a fork of [Handy](https://github.com/cjpais/Handy) by CJ Pais,
from which it takes dictation, model management and global shortcuts. It is
released under the same [MIT license](LICENSE).

It builds on [Tauri](https://tauri.app),
[llama.cpp](https://github.com/ggml-org/llama.cpp) and
[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), among others.
