<p align="right">
  <a href="README.md" lang="fr">Français</a> · <strong>English</strong>
</p>

<h1 align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="72" height="72" alt=""><br>
  Klythi
</h1>

<p align="center">
  <strong>Dictate in your apps. Keep track of decisions from your meetings.</strong><br>
  Once you’ve installed the models, dictation and meeting summaries work offline on your computer.
</p>

<p align="center">
  Windows and macOS · Beta · Free and <a href="LICENSE">open source (MIT)</a> · No account or telemetry
</p>

<p align="center">
  <a href="https://klythi.app/en/#telecharger"><strong>Download Klythi</strong></a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#limitations-and-troubleshooting">Troubleshooting</a> ·
  <a href="https://klythi.app/nouveautes/en/">What’s new</a>
</p>

![Photo workshop summary with separate Me and Others tracks. Camille has booked the room and Rémi needs to bring three tripods.](docs/readme/meeting-en.webp)

## Installation

| System requirements                         | Download                                                             |
| ------------------------------------------- | -------------------------------------------------------------------- |
| Mac with Apple silicon, macOS 13.3 or later | [Mac (.dmg)](https://klythi.app/telecharger/mac)                     |
| Windows 10 or 11 on x64                     | [Windows x64 (.exe)](https://klythi.app/telecharger/windows-x64)     |
| Windows 11 on ARM64                         | [Windows ARM64 (.exe)](https://klythi.app/telecharger/windows-arm64) |

**On Mac**, open the `.dmg` and drag Klythi into Applications. The app is signed by its developer and notarized by Apple.

**On Windows**, the direct installers are unsigned, so Windows may display a warning. For a signed build, [request access to the private Microsoft Store beta](https://klythi.app/beta-windows/en/) with a personal Microsoft account.

<details>
<summary>Updates and download verification</summary>

The Microsoft Store updates its build automatically. If you installed Klythi directly, the app offers updates. On Windows, users of beta 20 or earlier need to install the new version manually once.

The [latest GitHub release](https://github.com/samuelboulery/klythi/releases/latest) includes the installers and their checksums in `SHA256SUMS.txt`. For example, on Windows x64, open PowerShell in your download folder and compare the output of `Get-FileHash .\Klythi-Windows-x64.exe` with the entry for that file.

</details>

## Getting started

### Dictate a message

1. Allow microphone access and choose a transcription model for the language you speak. Try **Accurate and fast** to start. **Raw voice** mode needs only this model.
2. Place the cursor in your app. Hold <kbd>Ctrl</kbd> + <kbd>Space</kbd> on Windows or <kbd>Ctrl</kbd> + <kbd>Option</kbd> + <kbd>Space</kbd> on Mac.
3. Speak, then release the keys. Klythi transcribes your words and pastes the text at your cursor.

**On Mac**, beta 21 also requires **Accessibility** permission. Starting with beta 22, you can dictate with just microphone access. Without automatic paste permission, Klythi copies the text and you paste it with <kbd>⌘</kbd> + <kbd>V</kbd>.

Prefer to keep your hands free? Press the shortcut once to start and again to stop. You can change it in **Settings → Shortcuts**. The shortcut keeps working when you close the window. You’ll find Klythi in the Mac menu bar or Windows notification area.

![Latest dictation in Signal using Message mode. The invitation asks the group to bring their cameras on Saturday at 10 a.m.](docs/readme/dictation-en.webp)

### Match your writing style to each app

With a [text model](#choosing-models), Klythi can rewrite your dictation before pasting it. In **Modes**, link **Email** to your mail app and **Note** to your notepad. Klythi switches modes as you move between apps.

The six built-in modes include **Message** for short texts and **Cleanup** to remove hesitations. With **Instruction**, select a paragraph and say “Summarize this in three bullet points.” You can also create your own modes.

In **Vocabulary**, add names and acronyms that Klythi often mishears, define replacements or enable industry-specific packs. Export your vocabulary to use it on another computer.

### Record a meeting

1. Let everyone know and get their permission before recording. Open **Meetings → Record a meeting**.
2. Keep the microphone enabled and click **Start recording**. Klythi records your microphone on the **Me** track and computer audio on **Others**. On Mac, recording computer audio requires **macOS 14.2** or later and separate permission.
3. Take notes or add markers to find key moments later. Click **Stop**. By default, Klythi then transcribes the full recording.

With a text model, you can choose a summary template, check off completed tasks or ask “How many tripods do we need?” Ask about a single meeting or look up a decision across all your meetings.

### Transcribe a file

Drop an audio or video file into **Transcriptions**. Have a separate file for each speaker? Choose **Meeting in several tracks…** to merge the tracks into a single transcript in chronological order.

Edit the text, names and timestamps, then export to Word, Markdown, TXT, SRT, VTT, CSV, HTML, JSON or a custom format.

## Choosing models

Before going offline, download the models you need in **Models**. They’re separate from the installer. Your transcription model determines which spoken languages Klythi recognizes. To switch the interface from French to English, open **Réglages → Langue et apparence** (Settings → Language and appearance).

| Tab               | Purpose and download size                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Transcription** | Parakeet, Whisper and other models transcribe dictation, meetings and files. Most downloads are **35 MB to 2.4 GB**. |
| **Text and AI**   | Gemma and Qwen rewrite dictation, summarize meetings and answer questions. Optional, **1.3 to 4.6 GB**.              |
| **Voices**        | Klythi identifies speakers on the **Others** track and recognizes people you’ve named. Optional, **36 MB**.          |

On Mac, you can also use built-in speech recognition. To use Apple Intelligence for text, you need macOS 26 or later with Apple Intelligence turned on. macOS may download resources on first use.

On Windows ARM64, speaker identification runs under x64 emulation.

## Privacy

- **On your computer.** Klythi stores recordings, dictation history, transcripts, notes and summaries in its app data folder. The technical log contains no dictated text or meeting titles.
- **Recognized speakers.** Naming a speaker creates a local voiceprint. This is biometric data. You can delete it in **Models → Voices**.
- **Network access.** Klythi downloads models from Hugging Face and vocabulary packs from klythi.app. Direct installs check GitHub for updates. You can turn off automatic checks in **Settings → About**.

> **If you configure Ollama on another computer**, that server receives the text it processes. Depending on the task, this may include dictation, selected text, clipboard contents or a meeting transcript. Audio and voiceprints stay on your computer.

The [privacy policy](docs/confidentialite.md#klythi-privacy-policy) explains how to delete your data and what remains after you uninstall Klythi.

## Limitations and troubleshooting

<details>
<summary>My dictation didn’t paste</summary>

Copy the text from **Dictations**. On Mac with beta 22 or later, check **Settings → Dictation → Automatic paste**. Windows blocks pasting into an app running as administrator.

</details>

<details>
<summary>I can’t find my recording in Meetings</summary>

If you recorded only computer audio, look in **Transcriptions**. To save your next recording in **Meetings**, check **Add my microphone**.

</details>

<details>
<summary>Several speakers appear as “Me”</summary>

Klythi identifies individual speakers only on the **Others** track. People sharing your microphone appear together. To identify speakers on the other end of a call, check **Models → Voices**.

</details>

<details>
<summary>The live notebook skipped a sentence</summary>

The live transcript is a preview and may skip passages when your computer is busy. Check the full transcript after you stop recording.

</details>

<details>
<summary>The transcript is ready but the summary is missing</summary>

Make sure a model is ready in **Models → Text and AI**, then select **Write the summary** in the meeting.

</details>

**Before sharing a summary**, check names, decisions and deadlines against the audio or transcript. The model can make mistakes. **Redo** replaces the summary and action list, including any items you’ve checked off.

To [report a problem on GitHub](https://github.com/samuelboulery/klythi/issues), include your Klythi version, operating system, model and steps to reproduce. Use a fictional example and leave out private audio or text.

## Development

The simulator uses sample data and needs no microphone access or global shortcuts. With Node.js 24 and the pnpm version pinned in [package.json](package.json), run these commands from the repository root.

```bash
pnpm install --frozen-lockfile
pnpm dev:mock
```

Open [the English interface](http://localhost:1477/?langue=en) or [the French interface](http://localhost:1477). The screenshots on this page come from the simulator.

For the native Tauri 2 app, install [the pinned Rust toolchain](rust-toolchain.toml) and the platform prerequisites in [BUILD.md](BUILD.md) (in French). Running `pnpm tauri dev` launches the native app with global shortcuts and microphone access.

Before contributing, read [AGENTS.md](AGENTS.md) and run `pnpm verifier` for the interface checks and unit tests.

- [Core logic in Rust](crates/klythi-core) and [speaker identification](crates/klythi-voix)
- [Commands and events between Rust and React](docs/contrat.md)
- [Trame interface and TypeScript components](docs/interface.md)
- [Windows VM testing](scripts/vm/README.md)

## Credits and license

Klythi is a fork of [Handy](https://github.com/cjpais/Handy) by CJ Pais. It builds on Handy’s dictation, model management and global shortcuts under the same [MIT license](LICENSE).

Klythi also uses [Tauri](https://tauri.app), [llama.cpp](https://github.com/ggml-org/llama.cpp) and [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx).
