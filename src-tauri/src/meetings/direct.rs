//! klythi: the live transcript of a meeting (the Mac's N25, "Transcrire en
//! direct", VueEnregistrement.swift), for the carnet. Each track's audio
//! arrives as it is written (`recorder::Tap`); the voice detector finds where
//! someone speaks, and a stretch of speech is decoded once a pause ends it,
//! or once it runs long. A few seconds behind the voice, by design.
//!
//! It is a preview: the meeting is transcribed again from its files after
//! the stop, voices told apart. Nothing here is saved. Dictation goes first:
//! the engine serves one of them at a time.

use std::collections::HashMap;
use std::ops::Range;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use log::{info, warn};
use tauri::{AppHandle, Manager};
use tauri_specta::Event;

use super::echo::EchoCanceller;
use super::recorder::{Tap, ME};
use crate::api::recording::{LiveTranscript, LiveTranscriptLine};
use crate::audio_toolkit::chunking::speech_spans;
use crate::audio_toolkit::vad::gain_for_peak;
use crate::audio_toolkit::SpeechScorer;
use crate::managers::audio::create_detector;
use crate::managers::model::{ModelBenchmark, ModelManager, ModelSource};
use crate::managers::transcription::{ChunkControl, TranscriptionManager};
use crate::settings::get_settings;

const RATE: usize = 16_000;
/// How long the worker waits for audio before looking at the tracks again.
const TICK: Duration = Duration::from_millis(500);
/// Silence after a stretch of speech that ends it. A short one ("oui")
/// waits longer: the next words may join it (`speech_spans`).
const QUIET: usize = RATE;
const QUIET_SHORT: usize = 2_400 * RATE / 1000;
const SHORT: usize = 3 * RATE;
/// A stretch longer than this is cut at its quietest moment of the last
/// seconds, so that a long turn shows before it ends.
const FORCE: usize = 15 * RATE;
const FORCE_WINDOW: usize = 4 * RATE;
/// Audio kept before the first voice: the detector pads a stretch's start.
const KEEP: usize = RATE;
/// More audio than this waiting on one track: the machine can't keep up.
/// The oldest is dropped, down to `CATCH_UP`, and the carnet says so.
const BEHIND: usize = 90 * RATE;
const CATCH_UP: usize = 20 * RATE;
/// The voice detector never raises a track more than this: noise on a
/// quiet microphone would become speech.
const PEAK_FLOOR: f32 = 0.05;
/// How often the worker checks whether dictation is done.
const DICTATION_POLL: Duration = Duration::from_millis(200);
/// No audio for this long on a track: the recording is paused, or nothing
/// plays. What was said last is decoded without waiting for a pause.
const SILENT: Duration = Duration::from_secs(1);

/// Least speed, in seconds of speech per second, of a model whose live
/// transcript runs without being asked for (`MeetingSettings::
/// live_transcript` unset). Both tracks speak most of a meeting, decoded a
/// second time after the stop: slower, the engine would take the machine
/// from the call and fall behind.
const FAST_ENOUGH: f32 = 4.0;

/// Whether a model this fast runs the live transcript by default. The
/// speech recognition of macOS, measured by nobody, keeps up. A model the
/// catalog never measured (one of the user's) doesn't, unless asked for.
/// `on_gpu` is only asked when it matters: it may list the devices.
fn fast_enough(
    benchmark: Option<&ModelBenchmark>,
    system: bool,
    on_gpu: &dyn Fn() -> bool,
) -> bool {
    let Some(benchmark) = benchmark else {
        return system;
    };
    let fast = |speed: Option<f32>| speed.is_some_and(|s| s >= FAST_ENOUGH);
    fast(benchmark.realtime_cpu) || (fast(benchmark.realtime_accelerated) && on_gpu())
}

/// Whether the live transcript runs when nobody chose: only with a model
/// that keeps up (`FAST_ENOUGH`) on this machine.
pub fn on_by_default(app: &AppHandle) -> bool {
    let selected = get_settings(app).selected_model;
    let Some(model) = app
        .try_state::<Arc<ModelManager>>()
        .and_then(|m| m.get_model_info(&selected))
    else {
        return false;
    };
    let tm = app
        .try_state::<Arc<TranscriptionManager>>()
        .map(|tm| Arc::clone(&tm));
    fast_enough(
        model.benchmark.as_ref(),
        matches!(model.source, ModelSource::System),
        &|| tm.as_ref().is_some_and(|tm| tm.runs_on_gpu()),
    )
}

/// Whether a meeting that starts now has a live transcript: as chosen, or
/// [`on_by_default`].
pub fn wanted(app: &AppHandle) -> bool {
    get_settings(app)
        .klythi
        .meeting
        .live_transcript
        .unwrap_or_else(|| on_by_default(app))
}

/// One track's audio not yet transcribed, and its speech probabilities.
struct Cutter {
    label: &'static str,
    /// Position in the track of `audio[0]`, in samples.
    base: usize,
    audio: Vec<f32>,
    /// One per frame of `audio`, from its start.
    probs: Vec<f32>,
    frame: usize,
    /// Loudest sample heard so far: the gain the detector scores with.
    peak: f32,
    /// When audio last came. None comes during a pause, nor on a system
    /// track with nothing playing on some machines.
    heard: Instant,
}

impl Cutter {
    fn new(label: &'static str, frame: usize) -> Self {
        Self {
            label,
            base: 0,
            audio: Vec::new(),
            probs: Vec::new(),
            frame,
            peak: PEAK_FLOOR,
            heard: Instant::now(),
        }
    }

    /// Samples covered by the probabilities.
    fn scored(&self) -> usize {
        self.probs.len() * self.frame
    }

    fn push(&mut self, samples: &[f32]) {
        self.audio.extend_from_slice(samples);
    }

    /// Scores the whole frames not scored yet.
    fn score(&mut self, scorer: &mut dyn SpeechScorer) -> anyhow::Result<()> {
        let from = self.scored();
        let to = self.audio.len() / self.frame * self.frame;
        if to <= from {
            return Ok(());
        }
        let fresh = &self.audio[from..to];
        self.peak = fresh.iter().fold(self.peak, |max, x| max.max(x.abs()));
        let gain = gain_for_peak(self.peak);
        let block: Vec<f32> = fresh.iter().map(|x| (x * gain).clamp(-1.0, 1.0)).collect();
        self.probs.extend(scorer.score(&block)?);
        Ok(())
    }

    /// The stretch to decode now, if one is complete, within `audio`.
    fn ready(&self) -> Option<Range<usize>> {
        ready_span(&self.probs, self.frame, self.scored())
    }

    /// [`Self::ready`], or, once the track has gone `silent` (paused, or no
    /// sound coming), the first stretch heard: no pause will follow it.
    fn ready_now(&self, silent: bool) -> Option<Range<usize>> {
        self.ready().or_else(|| {
            silent
                .then(|| speech_spans(&self.probs, self.frame, self.scored()))
                .and_then(|spans| spans.into_iter().next())
        })
    }

    /// Whether a voice was heard that is not transcribed yet.
    fn pending(&self) -> bool {
        !speech_spans(&self.probs, self.frame, self.scored()).is_empty()
    }

    /// Forgets `audio[..until]`, in whole frames.
    fn consume(&mut self, until: usize) {
        let frames = (until / self.frame).min(self.probs.len());
        let samples = frames * self.frame;
        self.audio.drain(..samples);
        self.probs.drain(..frames);
        self.base += samples;
    }

    /// Forgets the silence before the first voice, keeping `KEEP`.
    fn trim(&mut self) {
        let scored = self.scored();
        let first = speech_spans(&self.probs, self.frame, scored)
            .first()
            .map_or(scored, |span| span.start);
        if first > KEEP {
            self.consume(first - KEEP);
        }
    }

    /// Drops the oldest audio when too much waits. True when it did.
    fn catch_up(&mut self) -> bool {
        if self.audio.len() <= BEHIND {
            return false;
        }
        let drop = self.audio.len() - CATCH_UP;
        self.consume(drop);
        true
    }
}

/// The first stretch of speech in `probs` that is over: a pause follows it,
/// or it ran past `FORCE` and is cut at its quietest frame near there.
fn ready_span(probs: &[f32], frame: usize, scored: usize) -> Option<Range<usize>> {
    let span = speech_spans(probs, frame, scored).into_iter().next()?;
    let quiet = if span.len() < SHORT {
        QUIET_SHORT
    } else {
        QUIET
    };
    if span.end + quiet <= scored {
        return Some(span);
    }
    if span.len() < FORCE {
        return None;
    }
    // The quietest frame of the window before the forced end.
    let window = (span.start + FORCE - FORCE_WINDOW) / frame..(span.start + FORCE) / frame;
    let cut = window
        .clone()
        .filter(|&i| i < probs.len())
        .min_by(|&a, &b| probs[a].total_cmp(&probs[b]))
        .unwrap_or(window.end);
    Some(span.start..(cut * frame).max(span.start + frame))
}

#[derive(Default)]
struct State {
    lines: Vec<LiveTranscriptLine>,
    /// Lines already sent to the windows: an event carries only the others.
    sent: usize,
    pending: Vec<String>,
    behind: bool,
    failed: bool,
    running: bool,
}

impl State {
    /// Everything, for a window that opens (`get_meeting_transcript`).
    fn view(&self) -> LiveTranscript {
        self.since(0)
    }

    /// The lines from the `first`.
    fn since(&self, first: usize) -> LiveTranscript {
        LiveTranscript {
            first: first as u32,
            lines: self.lines[first.min(self.lines.len())..].to_vec(),
            pending: self.pending.clone(),
            behind: self.behind,
            running: self.running,
            failed: self.failed,
        }
    }
}

/// Decodes one stretch: its text, `None` once stopped.
type Decode = dyn Fn(&[f32], &dyn ChunkControl) -> anyhow::Result<Option<String>> + Send;

/// What the live transcript runs on: the app's engine, voice detector and
/// windows, or stand-ins in the tests.
struct Deps {
    /// Decodes one stretch (`TranscriptionManager::transcribe_span`).
    decode: Box<Decode>,
    /// A voice detector for one track.
    detector: Box<dyn Fn() -> anyhow::Result<Box<dyn SpeechScorer>> + Send>,
    /// Whether a dictation is under way: it goes first.
    dictating: Box<dyn Fn() -> bool + Send + Sync>,
    /// Takes (true) or lets go of (false) the model: it stays loaded while
    /// the live transcript runs, whatever a dictation or the idle timer says.
    hold: Box<dyn Fn(bool) + Send>,
}

type Out = Box<dyn Fn(&LiveTranscript) + Send + Sync>;

/// The live transcript of the meeting under way.
pub struct Direct {
    out: Out,
    state: Mutex<State>,
    stop: AtomicBool,
}

impl Direct {
    /// Starts the worker. The returned tap goes to the recording.
    pub fn start(app: &AppHandle) -> anyhow::Result<(Arc<Self>, Tap)> {
        let tm = app
            .try_state::<Arc<TranscriptionManager>>()
            .map(|tm| Arc::clone(&tm));
        let backend = get_settings(app).vad_backend;
        let (detector_app, dictation_app, out_app) = (app.clone(), app.clone(), app.clone());
        let deps = Deps {
            decode: match tm.clone() {
                Some(tm) => Box::new(move |audio, control| tm.transcribe_span(audio, control)),
                None => Box::new(|_, _| Err(anyhow::anyhow!("no transcription manager"))),
            },
            detector: Box::new(move || create_detector(backend, &detector_app)),
            dictating: Box::new(move || crate::tray::dictation_in_progress(&dictation_app)),
            hold: Box::new(move |held| {
                if let Some(tm) = &tm {
                    tm.hold_for_live(held);
                }
            }),
        };
        let out: Out = Box::new(move |transcript| {
            if let Err(e) = transcript.clone().emit(&out_app) {
                warn!("Failed to emit LiveTranscript: {e}");
            }
        });
        Self::start_with(deps, out)
    }

    fn start_with(deps: Deps, out: Out) -> anyhow::Result<(Arc<Self>, Tap)> {
        let (tap, audio) = mpsc::channel();
        let direct = Arc::new(Self {
            out,
            state: Mutex::new(State {
                running: true,
                ..State::default()
            }),
            stop: AtomicBool::new(false),
        });
        let worker = Arc::clone(&direct);
        (deps.hold)(true);
        let hold = Hold(deps.hold);
        let (decode, detector, dictating) = (deps.decode, deps.detector, deps.dictating);
        thread::Builder::new()
            .name("meeting-direct".into())
            .spawn(move || {
                let _hold = hold;
                worker.run(audio, &*decode, &*detector, &*dictating);
            })?;
        direct.emit();
        Ok((direct, tap))
    }

    /// Stops the worker: a stretch being decoded is dropped. Nothing is sent
    /// to the windows once this returns, so the empty transcript the meeting
    /// sends next is the last word.
    pub fn stop(&self) {
        let _state = self.lock();
        self.stop.store(true, Ordering::Release);
    }

    pub fn view(&self) -> LiveTranscript {
        self.lock().view()
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn stopped(&self) -> bool {
        self.stop.load(Ordering::Acquire)
    }

    /// Sends what changed: the new lines only, and the rest of the state.
    /// Under the state's lock, so that it never lands after `stop`.
    fn emit(&self) {
        let mut state = self.lock();
        if self.stopped() {
            return;
        }
        let change = state.since(state.sent);
        state.sent = state.lines.len();
        (self.out)(&change);
    }

    fn fail(&self, why: &str) {
        warn!("The live transcript stopped: {why}");
        {
            let mut state = self.lock();
            state.failed = true;
            state.running = false;
            state.pending.clear();
        }
        self.emit();
    }

    fn run(
        &self,
        audio: mpsc::Receiver<(&'static str, Vec<f32>)>,
        decode: &Decode,
        detector: &dyn Fn() -> anyhow::Result<Box<dyn SpeechScorer>>,
        dictating: &(dyn Fn() -> bool + Send + Sync),
    ) {
        let mut tracks: HashMap<&'static str, (Cutter, Box<dyn SpeechScorer>)> = HashMap::new();
        let control = LiveControl {
            direct: self,
            dictating,
        };
        let mut decoded = 0usize;
        // What the speakers played is taken out of the microphone, as in the
        // final transcript, or each sentence would show twice. Only the first
        // ones may, while the echo is being found.
        let mut echo = EchoCanceller::new();
        while !self.stopped() {
            // Everything written since the last look.
            let mut received = match audio.recv_timeout(TICK) {
                Ok(block) => vec![block],
                Err(mpsc::RecvTimeoutError::Timeout) => Vec::new(),
                Err(mpsc::RecvTimeoutError::Disconnected) => break,
            };
            received.extend(audio.try_iter());
            let now = Instant::now();
            for (label, samples) in without_echo(&mut echo, received) {
                if !tracks.contains_key(label) {
                    match detector() {
                        Ok(scorer) => {
                            let frame = scorer.frame_samples();
                            tracks.insert(label, (Cutter::new(label, frame), scorer));
                        }
                        Err(e) => {
                            self.fail(&format!("voice detector: {e:#}"));
                            return;
                        }
                    }
                }
                if let Some((cutter, _)) = tracks.get_mut(label) {
                    cutter.push(&samples);
                    cutter.heard = now;
                }
            }
            let mut behind = false;
            for (cutter, scorer) in tracks.values_mut() {
                if let Err(e) = cutter.score(scorer.as_mut()) {
                    self.fail(&format!("voice detector: {e:#}"));
                    return;
                }
                behind |= cutter.catch_up();
            }
            // The stretch that began first, of either track, goes first.
            let next = tracks
                .values()
                .filter_map(|(cutter, _)| {
                    cutter
                        .ready_now(now.duration_since(cutter.heard) >= SILENT)
                        .map(|span| (cutter.base + span.start, cutter.label, span))
                })
                .min_by_key(|(at, _, _)| *at);
            let shown = next.is_some();
            if let Some((_, label, span)) = next {
                let Some((cutter, _)) = tracks.get_mut(label) else {
                    continue;
                };
                let piece = cutter.audio[span.clone()].to_vec();
                let (start, end) = (cutter.base + span.start, cutter.base + span.end);
                cutter.consume(span.end);
                match decode(&piece, &control) {
                    Ok(Some(text)) if !text.is_empty() => {
                        decoded += 1;
                        let mut state = self.lock();
                        let id = state.lines.len() as u32;
                        state.lines.push(LiveTranscriptLine {
                            id,
                            track: label.to_string(),
                            start_ms: (start * 1000 / RATE) as i64,
                            end_ms: (end * 1000 / RATE) as i64,
                            text,
                        });
                    }
                    Ok(Some(_)) => {}
                    Ok(None) => break,
                    Err(e) => {
                        // A model that can't run now (none loaded, a
                        // crash): the meeting goes on, the carnet says so.
                        self.fail(&format!("{e:#}"));
                        return;
                    }
                }
            }
            for (cutter, _) in tracks.values_mut() {
                cutter.trim();
            }
            let mut pending: Vec<String> = tracks
                .values()
                .filter(|(cutter, _)| cutter.pending())
                .map(|(cutter, _)| cutter.label.to_string())
                .collect();
            pending.sort();
            let changed = {
                let mut state = self.lock();
                let still = behind
                    || (state.behind && tracks.values().any(|(c, _)| c.audio.len() > CATCH_UP));
                let changed = shown || state.pending != pending || state.behind != still;
                state.pending = pending;
                state.behind = still;
                changed
            };
            if changed {
                self.emit();
            }
        }
        self.lock().running = false;
        info!("Live transcript ended: {decoded} stretches shown");
    }
}

/// What was `received`, the microphone cleaned as far as the computer's sound
/// is known; it follows a little later. All of it once nothing comes: a pause
/// must not hold the last words back.
fn without_echo(
    echo: &mut EchoCanceller,
    received: Vec<(&'static str, Vec<f32>)>,
) -> Vec<(&'static str, Vec<f32>)> {
    let quiet = received.is_empty();
    let mut blocks = Vec::with_capacity(received.len() + 1);
    // Cleaned as it goes: after a long decode, minutes may be waiting.
    let mut cleaned = Vec::new();
    for (label, samples) in received {
        if label == ME {
            echo.push_microphone(&samples);
        } else {
            echo.push_reference(&samples);
            blocks.push((label, samples));
        }
        cleaned.extend(echo.take());
    }
    if quiet {
        cleaned = echo.flush();
    }
    if !cleaned.is_empty() {
        blocks.push((ME, cleaned));
    }
    blocks
}

/// Lets go of the model when the worker ends, however it ends.
struct Hold(Box<dyn Fn(bool) + Send>);

impl Drop for Hold {
    fn drop(&mut self) {
        (self.0)(false);
    }
}

/// Dictation goes first; the stop ends the stretch under way.
struct LiveControl<'a> {
    direct: &'a Direct,
    dictating: &'a (dyn Fn() -> bool + Send + Sync),
}

impl ChunkControl for LiveControl<'_> {
    fn proceed(&self) -> bool {
        while !self.direct.stopped() && (self.dictating)() {
            thread::sleep(DICTATION_POLL);
        }
        !self.direct.stopped()
    }

    fn progress(&self, _done: usize, _total: usize) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    const FRAME: usize = 512;

    fn measured(cpu: f32, gpu: Option<f32>) -> ModelBenchmark {
        ModelBenchmark {
            realtime_cpu: Some(cpu),
            realtime_accelerated: gpu,
            ..ModelBenchmark::default()
        }
    }

    #[test]
    fn the_live_transcript_runs_by_default_with_a_model_that_keeps_up() {
        let no_gpu = || false;
        let gpu = || true;
        let asked = || panic!("the devices were listed for nothing");
        // Parakeet: fast on the processor, the devices are never listed.
        assert!(fast_enough(Some(&measured(13.3, None)), false, &asked));
        // Whisper turbo: on a graphics card only.
        let turbo = measured(1.43, Some(20.0));
        assert!(!fast_enough(Some(&turbo), false, &no_gpu));
        assert!(fast_enough(Some(&turbo), false, &gpu));
        // Too slow everywhere.
        assert!(!fast_enough(Some(&measured(0.6, Some(2.0))), false, &gpu));
        // Never measured: the system's recognition only.
        assert!(fast_enough(None, true, &asked));
        assert!(!fast_enough(None, false, &gpu));
    }

    /// Probabilities for `seconds` of audio, speech in `voiced` (seconds).
    fn probs(seconds: f64, voiced: &[(f64, f64)]) -> Vec<f32> {
        let frames = (seconds * RATE as f64) as usize / FRAME;
        (0..frames)
            .map(|i| {
                let at = (i * FRAME) as f64 / RATE as f64;
                if voiced.iter().any(|&(a, b)| at >= a && at < b) {
                    0.9
                } else {
                    0.05
                }
            })
            .collect()
    }

    fn secs(samples: usize) -> f64 {
        samples as f64 / RATE as f64
    }

    #[test]
    fn a_sentence_is_ready_once_a_pause_follows_it() {
        let speaking = probs(6.0, &[(1.0, 5.8)]);
        assert_eq!(ready_span(&speaking, FRAME, speaking.len() * FRAME), None);
        let paused = probs(8.0, &[(1.0, 5.8)]);
        let span = ready_span(&paused, FRAME, paused.len() * FRAME).unwrap();
        assert!(secs(span.start) < 1.0 && secs(span.end) > 5.7, "{span:?}");
    }

    #[test]
    fn a_short_word_waits_for_what_may_follow() {
        let after_one = probs(2.4, &[(1.0, 1.4)]);
        assert_eq!(ready_span(&after_one, FRAME, after_one.len() * FRAME), None);
        let after_three = probs(4.5, &[(1.0, 1.4)]);
        assert!(ready_span(&after_three, FRAME, after_three.len() * FRAME).is_some());
    }

    #[test]
    fn a_long_turn_is_cut_at_its_quietest_moment() {
        // Speech from 0 to 30 s, with a dip at 13 s that is no pause.
        let mut p = probs(30.0, &[(0.0, 30.0)]);
        let dip = 13 * RATE / FRAME;
        p[dip] = 0.4;
        let span = ready_span(&p, FRAME, p.len() * FRAME).unwrap();
        assert_eq!(span.end, dip * FRAME);
        assert_eq!(span.start, 0);
    }

    #[test]
    fn silence_is_forgotten_and_positions_kept() {
        let mut cutter = Cutter::new("Moi", FRAME);
        cutter.push(&vec![0.0; 10 * RATE]);
        cutter.probs = probs(10.0, &[(8.0, 9.0)]);
        cutter.trim();
        assert!(cutter.base > 6 * RATE && cutter.base < 8 * RATE);
        assert_eq!(cutter.base % FRAME, 0);
        assert_eq!(cutter.audio.len(), 10 * RATE - cutter.base);
        assert_eq!(cutter.probs.len() * FRAME, cutter.scored());
        let span = cutter.ready();
        assert_eq!(
            span, None,
            "the voice at 8 s is not followed by a pause yet"
        );
    }

    #[test]
    fn a_silent_track_lets_its_last_words_through() {
        // Speech from 1 s to 3 s, then nothing comes: a pause.
        let mut cutter = Cutter::new("Moi", FRAME);
        cutter.push(&vec![0.0; 3 * RATE]);
        cutter.probs = probs(3.0, &[(1.0, 3.0)]);
        assert_eq!(cutter.ready_now(false), None);
        let span = cutter.ready_now(true).unwrap();
        assert!(secs(span.start) < 1.0 && secs(span.end) > 2.9, "{span:?}");
    }

    /// A sound that varies like a voice does: a constant is no sound, and
    /// the echo canceller drops it.
    fn voice(samples: usize) -> Vec<f32> {
        let mut seed = 7u32;
        (0..samples)
            .map(|_| {
                seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                (seed as f32 / u32::MAX as f32 - 0.5) * 0.8
            })
            .collect()
    }

    /// Frames louder than this are speech, for the loop's tests.
    struct LoudFrames;

    impl crate::audio_toolkit::VoiceActivityDetector for LoudFrames {
        fn push_frame<'a>(
            &'a mut self,
            frame: &'a [f32],
        ) -> anyhow::Result<crate::audio_toolkit::vad::VadFrame<'a>> {
            Ok(crate::audio_toolkit::vad::VadFrame::Speech(frame))
        }

        fn frame_samples(&self) -> usize {
            FRAME
        }
    }

    impl SpeechScorer for LoudFrames {
        fn score(&mut self, frames: &[f32]) -> anyhow::Result<Vec<f32>> {
            Ok(frames
                .chunks(FRAME)
                .map(|f| {
                    if f.iter().any(|x| x.abs() > 0.1) {
                        0.9
                    } else {
                        0.05
                    }
                })
                .collect())
        }
    }

    /// The live transcript on a stand-in engine: each stretch decodes as
    /// "phrase <n>", or fails when `fail` is set.
    struct Bench {
        direct: Arc<Direct>,
        tap: Tap,
        dictating: Arc<AtomicBool>,
        decoded: Arc<std::sync::atomic::AtomicUsize>,
        holds: Arc<std::sync::atomic::AtomicIsize>,
        sent: Arc<Mutex<Vec<LiveTranscript>>>,
    }

    impl Bench {
        fn new(fail: bool) -> Self {
            use std::sync::atomic::{AtomicIsize, AtomicUsize};
            let dictating = Arc::new(AtomicBool::new(false));
            let decoded = Arc::new(AtomicUsize::new(0));
            let holds = Arc::new(AtomicIsize::new(0));
            let sent = Arc::new(Mutex::new(Vec::new()));
            let (counter, flag, hold, log) = (
                Arc::clone(&decoded),
                Arc::clone(&dictating),
                Arc::clone(&holds),
                Arc::clone(&sent),
            );
            let deps = Deps {
                decode: Box::new(move |_audio, control| {
                    if !control.proceed() {
                        return Ok(None);
                    }
                    if fail {
                        anyhow::bail!("no transcription model is loaded");
                    }
                    let n = counter.fetch_add(1, Ordering::SeqCst) + 1;
                    Ok(Some(format!("phrase {n}")))
                }),
                detector: Box::new(|| Ok(Box::new(LoudFrames) as Box<dyn SpeechScorer>)),
                dictating: Box::new(move || flag.load(Ordering::SeqCst)),
                hold: Box::new(move |held| {
                    hold.fetch_add(if held { 1 } else { -1 }, Ordering::SeqCst);
                }),
            };
            let out: Out = Box::new(move |t| log.lock().unwrap().push(t.clone()));
            let (direct, tap) = Direct::start_with(deps, out).unwrap();
            Self {
                direct,
                tap,
                dictating,
                decoded,
                holds,
                sent,
            }
        }

        /// Two seconds of voice then a second and a half of quiet.
        fn say(&self, track: &'static str) {
            let mut audio = voice(2 * RATE);
            audio.extend(vec![0.0; 3 * RATE / 2]);
            self.tap.send((track, audio)).unwrap();
        }

        fn until(&self, what: &str, done: impl Fn(&Self) -> bool) {
            let started = std::time::Instant::now();
            while !done(self) {
                assert!(started.elapsed() < Duration::from_secs(10), "{what}");
                thread::sleep(Duration::from_millis(20));
            }
        }
    }

    #[test]
    fn a_stretch_followed_by_a_pause_shows_and_only_new_lines_are_sent() {
        let bench = Bench::new(false);
        assert_eq!(bench.holds.load(Ordering::SeqCst), 1, "the model is held");
        bench.say("Moi");
        bench.until("first line", |b| b.direct.view().lines.len() == 1);
        bench.say("Autres");
        bench.until("second line", |b| b.direct.view().lines.len() == 2);
        let view = bench.direct.view();
        assert_eq!(view.first, 0);
        assert_eq!(view.lines[0].track, "Moi");
        assert_eq!(view.lines[1].track, "Autres");
        assert_eq!(view.lines[1].id, 1);
        assert!(view.running && !view.failed);
        // The events, put together, make the same lines; none is sent twice.
        let sent = bench.sent.lock().unwrap().clone();
        let mut lines = Vec::new();
        for change in &sent {
            assert_eq!(change.first as usize, lines.len());
            lines.extend(change.lines.iter().cloned());
        }
        assert_eq!(lines, view.lines);
    }

    #[test]
    fn what_the_speakers_played_shows_once() {
        let mut echo = EchoCanceller::new();
        let played = voice(20 * RATE);
        let mut heard = Vec::new();
        // The microphone hears the speakers 50 ms later, half as loud.
        let mut delayed = vec![0.0; RATE / 20];
        delayed.extend(played.iter().map(|x| x * 0.5));
        for (others, me) in played.chunks(1_600).zip(delayed.chunks(1_600)) {
            let blocks = without_echo(
                &mut echo,
                vec![(ME, me.to_vec()), ("Autres", others.to_vec())],
            );
            assert_eq!(blocks[0], ("Autres", others.to_vec()));
            heard.extend(blocks.into_iter().skip(1).flat_map(|(_, x)| x));
        }
        heard.extend(
            without_echo(&mut echo, vec![])
                .into_iter()
                .flat_map(|b| b.1),
        );
        assert_eq!(heard.len(), 20 * RATE, "nothing is lost");
        assert!(
            heard[15 * RATE..].iter().all(|x| x.abs() < 0.1),
            "the echo is gone once the room is known"
        );
    }

    #[test]
    fn dictation_goes_first() {
        let bench = Bench::new(false);
        bench.dictating.store(true, Ordering::SeqCst);
        bench.say("Moi");
        thread::sleep(Duration::from_millis(1_500));
        assert_eq!(bench.decoded.load(Ordering::SeqCst), 0, "waits for it");
        assert!(bench.direct.view().lines.is_empty());
        bench.dictating.store(false, Ordering::SeqCst);
        bench.until("the line after the dictation", |b| {
            b.direct.view().lines.len() == 1
        });
    }

    #[test]
    fn a_stop_ends_it_and_nothing_is_sent_after() {
        let bench = Bench::new(false);
        bench.dictating.store(true, Ordering::SeqCst);
        bench.say("Moi");
        thread::sleep(Duration::from_millis(800));
        bench.direct.stop();
        let sent = bench.sent.lock().unwrap().len();
        bench.until("the model let go", |b| b.holds.load(Ordering::SeqCst) == 0);
        assert!(!bench.direct.view().running);
        assert_eq!(bench.decoded.load(Ordering::SeqCst), 0);
        assert_eq!(bench.sent.lock().unwrap().len(), sent);
    }

    #[test]
    fn a_failure_stops_it_and_says_so() {
        let bench = Bench::new(true);
        bench.say("Autres");
        bench.until("failed", |b| b.direct.view().failed);
        let view = bench.direct.view();
        assert!(!view.running && view.pending.is_empty());
        let last = bench.sent.lock().unwrap().last().cloned().unwrap();
        assert!(last.failed && !last.running);
        bench.until("the model let go", |b| b.holds.load(Ordering::SeqCst) == 0);
    }

    #[test]
    fn a_machine_that_falls_behind_skips_ahead() {
        let mut cutter = Cutter::new("Autres", FRAME);
        cutter.push(&vec![0.0; 100 * RATE]);
        cutter.probs = vec![0.9; 100 * RATE / FRAME];
        assert!(cutter.catch_up());
        assert!(cutter.audio.len() <= CATCH_UP + FRAME);
        assert!(!cutter.catch_up());
    }
}
