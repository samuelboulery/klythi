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
use std::time::Duration;

use log::{info, warn};
use tauri::{AppHandle, Manager};
use tauri_specta::Event;

use super::recorder::Tap;
use crate::api::recording::{LiveTranscript, LiveTranscriptLine};
use crate::audio_toolkit::chunking::speech_spans;
use crate::audio_toolkit::vad::gain_for_peak;
use crate::audio_toolkit::SpeechScorer;
use crate::managers::audio::create_detector;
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
    pending: Vec<String>,
    behind: bool,
    failed: bool,
    running: bool,
}

impl State {
    fn view(&self) -> LiveTranscript {
        LiveTranscript {
            lines: self.lines.clone(),
            pending: self.pending.clone(),
            behind: self.behind,
            running: self.running,
            failed: self.failed,
        }
    }
}

/// The live transcript of the meeting under way.
pub struct Direct {
    app: AppHandle,
    state: Mutex<State>,
    stop: AtomicBool,
}

impl Direct {
    /// Starts the worker. The returned tap goes to the recording.
    pub fn start(app: &AppHandle) -> anyhow::Result<(Arc<Self>, Tap)> {
        let (tap, audio) = mpsc::channel();
        let direct = Arc::new(Self {
            app: app.clone(),
            state: Mutex::new(State {
                running: true,
                ..State::default()
            }),
            stop: AtomicBool::new(false),
        });
        let worker = Arc::clone(&direct);
        thread::Builder::new()
            .name("meeting-direct".into())
            .spawn(move || worker.run(audio))?;
        direct.emit();
        Ok((direct, tap))
    }

    /// Stops the worker: a stretch being decoded is dropped.
    pub fn stop(&self) {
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

    fn emit(&self) {
        if self.stopped() {
            return;
        }
        if let Err(e) = self.view().emit(&self.app) {
            warn!("Failed to emit LiveTranscript: {e}");
        }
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

    fn run(self: Arc<Self>, audio: mpsc::Receiver<(&'static str, Vec<f32>)>) {
        let Some(tm) = self.app.try_state::<Arc<TranscriptionManager>>() else {
            self.fail("no transcription manager");
            return;
        };
        let tm = Arc::clone(&tm);
        let backend = get_settings(&self.app).vad_backend;
        let mut tracks: HashMap<&'static str, (Cutter, Box<dyn SpeechScorer>)> = HashMap::new();
        let control = LiveControl { direct: &self };
        let mut decoded = 0usize;
        while !self.stopped() {
            // Everything written since the last look.
            let mut received = match audio.recv_timeout(TICK) {
                Ok(block) => vec![block],
                Err(mpsc::RecvTimeoutError::Timeout) => Vec::new(),
                Err(mpsc::RecvTimeoutError::Disconnected) => break,
            };
            received.extend(audio.try_iter());
            for (label, samples) in received {
                if !tracks.contains_key(label) {
                    match create_detector(backend, &self.app) {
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
                        .ready()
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
                match tm.transcribe_span(&piece, &control) {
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

/// Dictation goes first; the stop ends the stretch under way.
struct LiveControl<'a> {
    direct: &'a Direct,
}

impl ChunkControl for LiveControl<'_> {
    fn proceed(&self) -> bool {
        while !self.direct.stopped() && crate::tray::dictation_in_progress(&self.direct.app) {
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
    fn a_machine_that_falls_behind_skips_ahead() {
        let mut cutter = Cutter::new("Autres", FRAME);
        cutter.push(&vec![0.0; 100 * RATE]);
        cutter.probs = vec![0.9; 100 * RATE / FRAME];
        assert!(cutter.catch_up());
        assert!(cutter.audio.len() <= CATCH_UP + FRAME);
        assert!(!cutter.catch_up());
    }
}
