//! klythi: takes the computer's sound out of the microphone track. Without
//! headphones the microphone hears the speakers, so the others would be
//! transcribed twice and played back doubled. The "Autres" track is the
//! exact sound the speakers played: WebRTC's echo canceller (AEC3, the one
//! of the browsers' calls, in its Rust port) finds it in the "Moi" track and
//! removes it, the user's own voice staying where it was.
//!
//! The recorded file is never changed: the cleaned track is a file of its
//! own (`recorder::clean_track_path`), made after the stop. The live
//! transcript cleans the same samples as they come.

use std::collections::VecDeque;

use sonora::config::{EchoCanceller as Aec, EchoCanceller3Config};
use sonora::{AudioProcessing, Config, StreamConfig};

const RATE: usize = 16_000;
/// The canceller works on 10 ms at a time.
const FRAME: usize = RATE / 100;
/// The microphone is handed over this late. The canceller only looks for an
/// echo after its sound, and a track's position may be off by the jitter a
/// track tolerates (`recorder::GAP_SECONDS`): the echo can come first.
const LEAD: usize = RATE / 5;
/// How long a sound is followed in the room, in blocks of 4 ms: 160 ms. The
/// canceller's own 52 ms are for phones and calls; what its filter misses is
/// muted instead, along with whoever speaks over it.
const ROOM: usize = 40;
/// Live, how much of the microphone waits for the computer's sound before it
/// counts as silence: a loopback delivers nothing while nothing plays.
const WAIT: usize = RATE;
/// Live, how much of the computer's sound is kept for a microphone that
/// doesn't come (closed by a pause, reopening).
const BACKLOG: usize = 30 * RATE;

/// The canceller took this share of a moment's energy away (20 dB): only
/// echo was there. Someone speaking over the echo leaves far more.
const ECHO_ONLY: f32 = 0.01;
/// How fast that moment's energy is forgotten, per frame (about 50 ms).
const SMOOTHING: f32 = 0.8;
/// Quieter than this (-60 dB), a frame says nothing about an echo.
const AUDIBLE: f32 = 1e-6;
/// An echo is one when the canceller predicts it from the computer's sound:
/// what its filter takes away, in dB. Measured on made-up meetings: 0.3 at
/// most with headphones, whoever speaks at once, 4 to 11 with speakers.
/// Without this proof its output is not used: it would dent a voice that
/// has nothing to do with the speakers.
const PREDICTED: f64 = 2.0;
/// The proof is looked at this often, in frames, and must hold twice.
const LOOK: usize = 100;
const LOOKS: usize = 2;
/// A shorter track is listened to twice before it is said to have no echo:
/// the canceller needs a few seconds of speech to learn a room.
const SHORT: usize = 60 * RATE;
/// How much more is listened to once an echo is found, in samples, before
/// the track is cleaned from its start by a canceller that knows the room.
const LEARN: usize = 10 * RATE;

/// Cancels the echo of one microphone track, as its samples come. The track
/// goes through unchanged until an echo is found in it.
pub struct EchoCanceller {
    engine: AudioProcessing,
    /// The computer's sound still needed, from position `reference_start`.
    reference: VecDeque<f32>,
    reference_start: usize,
    /// The microphone's samples not cleaned yet, from position `position`.
    microphone: VecDeque<f32>,
    position: usize,
    /// Smoothed energy of the microphone, before and after.
    before: f32,
    after: f32,
    gain: f32,
    /// Frames seen, and how many looks in a row found an echo (`LOOKS`).
    frames: usize,
    proofs: usize,
}

impl EchoCanceller {
    pub fn new() -> Self {
        let stream = StreamConfig::new(RATE as u32, 1);
        let mut tuning = EchoCanceller3Config::default();
        let filter = &mut tuning.filter;
        filter.refined.length_blocks = ROOM;
        filter.refined_initial.length_blocks = ROOM;
        filter.coarse.length_blocks = ROOM;
        filter.coarse_initial.length_blocks = ROOM;
        let engine = AudioProcessing::builder()
            .config(Config {
                echo_canceller: Some(Aec::default()),
                ..Config::default()
            })
            .echo_canceller3_config(tuning)
            .capture_config(stream)
            .render_config(stream)
            .build();
        Self {
            engine,
            reference: VecDeque::new(),
            reference_start: 0,
            microphone: VecDeque::new(),
            position: 0,
            before: 0.0,
            after: 0.0,
            gain: 1.0,
            frames: 0,
            proofs: 0,
        }
    }

    /// What the computer played next.
    pub fn push_reference(&mut self, samples: &[f32]) {
        self.reference.extend(samples);
        let excess = self.reference.len().saturating_sub(BACKLOG);
        self.forget_reference(self.reference_start + excess);
    }

    /// What the microphone heard next.
    pub fn push_microphone(&mut self, samples: &[f32]) {
        self.microphone.extend(samples);
    }

    /// The microphone cleaned as far as the computer's sound is known, right
    /// after what the last call answered.
    pub fn take(&mut self) -> Vec<f32> {
        self.clean_while(|this| {
            let known = this.reference_start + this.reference.len();
            known >= this.position + LEAD + FRAME || this.microphone.len() > WAIT
        })
    }

    /// [`Self::take`] without waiting: nothing more is coming for now.
    pub fn flush(&mut self) -> Vec<f32> {
        self.clean_while(|_| true)
    }

    fn clean_while(&mut self, ready: impl Fn(&Self) -> bool) -> Vec<f32> {
        let mut cleaned = Vec::new();
        while self.microphone.len() >= FRAME && ready(self) {
            if self.position == 0 {
                // What played while the microphone runs `LEAD` late.
                for at in (0..LEAD).step_by(FRAME) {
                    let played = self.played(at);
                    self.frame(&[0.0; FRAME], &played);
                }
            }
            let mut heard = [0.0f32; FRAME];
            for (to, from) in heard.iter_mut().zip(self.microphone.drain(..FRAME)) {
                *to = from;
            }
            let played = self.played(self.position + LEAD);
            cleaned.extend(self.frame(&heard, &played));
            self.position += FRAME;
            self.forget_reference(self.position + LEAD);
        }
        cleaned
    }

    /// The computer's sound from position `from`: silence where it is already
    /// forgotten, or not known in time.
    fn played(&self, from: usize) -> [f32; FRAME] {
        std::array::from_fn(|i| {
            (from + i)
                .checked_sub(self.reference_start)
                .and_then(|at| self.reference.get(at))
                .copied()
                .unwrap_or(0.0)
        })
    }

    /// Drops the reference before position `until`, even what has not come.
    fn forget_reference(&mut self, until: usize) {
        let gone = until
            .saturating_sub(self.reference_start)
            .min(self.reference.len());
        self.reference.drain(..gone);
        self.reference_start += gone;
    }

    fn frame(&mut self, heard: &[f32; FRAME], played: &[f32; FRAME]) -> [f32; FRAME] {
        let mut cleaned = [0.0f32; FRAME];
        let mut unused = [0.0f32; FRAME];
        let done = self
            .engine
            .process_render_f32(&[&played[..]], &mut [&mut unused[..]])
            .and_then(|()| {
                self.engine
                    .process_capture_f32(&[&heard[..]], &mut [&mut cleaned[..]])
            });
        if done.is_err() {
            // Only a frame of the wrong size fails; the voice goes first.
            return *heard;
        }
        self.look_for_echo();
        self.mute_leftovers(heard, &mut cleaned);
        if self.found_echo() {
            cleaned
        } else {
            *heard
        }
    }

    /// Silences what is left of a moment that was only echo: the voice
    /// detector raises a quiet track, and would find words in it.
    fn mute_leftovers(&mut self, heard: &[f32; FRAME], cleaned: &mut [f32; FRAME]) {
        let energy = |x: &[f32; FRAME]| x.iter().map(|s| s * s).sum::<f32>() / FRAME as f32;
        self.before = SMOOTHING * self.before + (1.0 - SMOOTHING) * energy(heard);
        self.after = SMOOTHING * self.after + (1.0 - SMOOTHING) * energy(cleaned);
        let only_echo = self.before > AUDIBLE && self.after < self.before * ECHO_ONLY;
        let (from, to) = (self.gain, if only_echo { 0.0 } else { 1.0 });
        for (i, sample) in cleaned.iter_mut().enumerate() {
            *sample *= from + (to - from) * (i + 1) as f32 / FRAME as f32;
        }
        self.gain = to;
    }

    fn look_for_echo(&mut self) {
        self.frames += 1;
        if self.found_echo() || !self.frames.is_multiple_of(LOOK) {
            return;
        }
        let predicted = self.engine.statistics().echo_return_loss_enhancement;
        self.proofs = if predicted.is_some_and(|db| db >= PREDICTED) {
            self.proofs + 1
        } else {
            0
        };
    }

    /// Whether the microphone hears the computer. Once it did, the canceller
    /// knows the room and leaves the voice alone when the headphones go on.
    fn found_echo(&self) -> bool {
        self.proofs >= LOOKS
    }

    /// Back to the start of the tracks, with what was learned of the room.
    fn rewind(&mut self) {
        self.reference.clear();
        self.reference_start = 0;
        self.microphone.clear();
        self.position = 0;
        self.before = 0.0;
        self.after = 0.0;
        self.gain = 1.0;
    }
}

/// What [`clean`] made of a microphone track.
pub enum Cleaned {
    /// No echo: the user had headphones on, or nobody else spoke.
    NoEcho,
    /// The track without its echo, as long as it was.
    Track(Vec<f32>),
    /// `proceed` said no.
    Stopped,
}

/// Takes `played` (the "Autres" track) out of `heard` (the "Moi" track).
/// `proceed` is asked every second of audio.
pub fn clean(heard: &[f32], played: &[f32], proceed: &dyn Fn() -> bool) -> Cleaned {
    let mut canceller = EchoCanceller::new();
    // Looks for an echo first: a track without one is left as it is.
    let mut enough = None;
    let passes = if heard.len() < SHORT { 2 } else { 1 };
    for _ in 0..passes {
        canceller.rewind();
        for (second, block) in heard.chunks(RATE).enumerate() {
            if !proceed() {
                return Cleaned::Stopped;
            }
            let at = second * RATE;
            feed(&mut canceller, block, played, at);
            if canceller.found_echo() && at >= *enough.get_or_insert(at + LEARN) {
                break;
            }
        }
        if canceller.found_echo() {
            break;
        }
    }
    if !canceller.found_echo() {
        return Cleaned::NoEcho;
    }
    canceller.rewind();
    let mut track = Vec::with_capacity(heard.len());
    for (second, block) in heard.chunks(RATE).enumerate() {
        if !proceed() {
            return Cleaned::Stopped;
        }
        track.extend(feed(&mut canceller, block, played, second * RATE));
    }
    // Less than a frame is left.
    track.resize(heard.len(), 0.0);
    Cleaned::Track(track)
}

/// Cleans `block`, the microphone from position `at`, a second at most.
fn feed(canceller: &mut EchoCanceller, block: &[f32], played: &[f32], at: usize) -> Vec<f32> {
    // The reference runs `LEAD` ahead.
    let from = if at == 0 { 0 } else { at + LEAD };
    let to = (at + block.len() + LEAD).min(played.len());
    canceller.push_reference(played.get(from..to).unwrap_or_default());
    canceller.push_microphone(block);
    canceller.flush()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A made-up voice: noise in syllables, during `turns` (seconds).
    fn voice(seconds: usize, turns: &[(f32, f32)], mut seed: u32) -> Vec<f32> {
        let mut last = 0.0;
        (0..seconds * RATE)
            .map(|i| {
                seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                last = 0.7 * last + 0.3 * (seed as f32 / u32::MAX as f32 - 0.5);
                let at = i as f32 / RATE as f32;
                let speaks = turns.iter().any(|&(from, to)| at >= from && at < to);
                let syllable = (at * 4.0 * std::f32::consts::PI).sin().powi(2);
                if speaks {
                    last * syllable
                } else {
                    0.0
                }
            })
            .collect()
    }

    /// `played` as a microphone hears it: `delay` samples later (or earlier),
    /// with two reflections, `level` times as loud.
    fn room(played: &[f32], delay: isize, level: f32) -> Vec<f32> {
        let at = |i: isize| {
            usize::try_from(i)
                .ok()
                .and_then(|i| played.get(i))
                .copied()
                .unwrap_or(0.0)
        };
        (0..played.len() as isize)
            .map(|i| {
                let i = i - delay;
                level * (at(i) + 0.4 * at(i - 330) + 0.2 * at(i - 1_100))
            })
            .collect()
    }

    fn loudness(track: &[f32], from: f32, to: f32) -> f32 {
        let part = &track[(from * RATE as f32) as usize..(to * RATE as f32) as usize];
        (part.iter().map(|x| x * x).sum::<f32>() / part.len() as f32).sqrt()
    }

    /// The first turn is under way as the recording starts.
    const OTHERS_TURNS: [(f32, f32); 3] = [(0.0, 7.0), (10.0, 14.0), (17.0, 20.0)];
    const MY_TURN: (f32, f32) = (14.5, 16.5);

    #[test]
    fn the_speakers_go_and_the_users_voice_stays() {
        let played = voice(20, &OTHERS_TURNS, 1);
        let mine = voice(20, &[MY_TURN], 2);
        // After the sound, right with it, and before it: the tracks' clocks
        // may differ by up to 0.2 s.
        for delay in [1_600, 0, -1_900] {
            let echo = room(&played, delay, 0.5);
            let heard: Vec<f32> = echo.iter().zip(&mine).map(|(a, b)| a + b).collect();
            let Cleaned::Track(track) = clean(&heard, &played, &|| true) else {
                panic!("an echo at {delay} samples was not found");
            };
            assert_eq!(track.len(), heard.len());
            for (from, to) in OTHERS_TURNS {
                let left = loudness(&track, from, to) / loudness(&heard, from, to);
                assert!(left < 0.02, "{left} of the echo is left at {from} s");
            }
            let kept = loudness(&track, 14.5, 16.5) / loudness(&mine, 14.5, 16.5);
            assert!((0.7..1.3).contains(&kept), "the voice is {kept} as loud");
        }
    }

    #[test]
    fn a_track_without_echo_is_left_alone() {
        let played = voice(20, &OTHERS_TURNS, 1);
        // Headphones, both speaking at once at times.
        let mine = voice(20, &[(3.0, 5.0), (12.0, 16.0)], 2);
        let no_echo = |heard: &[f32], played: &[f32]| {
            // Not `assert_eq`: it would print the whole track.
            assert!(matches!(clean(heard, played, &|| true), Cleaned::NoEcho));
        };
        no_echo(&mine, &played);
        no_echo(&mine, &[]);
        no_echo(&[], &played);
        // Live, the same: every sample goes through as it came.
        let mut canceller = EchoCanceller::new();
        canceller.push_reference(&played);
        canceller.push_microphone(&mine);
        assert!(canceller.flush() == mine, "the voice was changed");
    }

    #[test]
    fn a_stop_is_heard() {
        let played = voice(3, &OTHERS_TURNS, 1);
        let stopped = clean(&played, &played, &|| false);
        assert!(matches!(stopped, Cleaned::Stopped));
    }

    #[test]
    fn a_silent_loopback_holds_the_microphone_back_a_second_at_most() {
        let mut canceller = EchoCanceller::new();
        let mine = voice(5, &[(0.0, 5.0)], 2);
        canceller.push_microphone(&mine);
        // Nothing plays, so nothing comes.
        let mut cleaned = canceller.take();
        assert_eq!(cleaned.len(), mine.len() - WAIT);
        cleaned.extend(canceller.flush());
        assert_eq!(cleaned.len(), mine.len());
        assert!(cleaned == mine, "the voice was changed");
    }

    #[test]
    fn the_sound_kept_for_a_closed_microphone_is_bounded() {
        let mut canceller = EchoCanceller::new();
        for _ in 0..40 {
            canceller.push_reference(&[0.1; RATE]);
        }
        assert_eq!(canceller.reference.len(), BACKLOG);
        assert_eq!(canceller.reference_start, 10 * RATE);
    }
}
