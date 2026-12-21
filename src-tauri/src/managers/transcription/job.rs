//! Background transcription, always chunked: chunks are the unit of
//! progress, of yielding to dictation, and of retry.

use anyhow::Result;
use log::{debug, info, warn};
use std::time::Instant;
use transcribe_cpp::Transcript;

use crate::engine_supervisor::EngineError;

use super::{
    agreed_language, engine_error, post_process_transcription_text, BatchContext,
    TranscriptionManager,
};
use crate::audio_toolkit::chunking::{scoring_gain, speech_spans};
use crate::audio_toolkit::lang_id::detect_output_language;
use crate::language_detection::policy::detector_label;
use crate::language_detection::{detector_labels, MIN_SPEECH_SAMPLES};
use crate::managers::audio::create_detector;
use crate::managers::model::canonical_language_code;
use crate::settings::get_settings;

/// Frames scored between two checks of [`ChunkControl::proceed`]: about a
/// minute of audio.
const SCORE_FRAMES: usize = 2_000;

/// klythi: one stretch of speech in a long recording and what was said in it.
#[derive(Debug, Clone, PartialEq)]
pub struct SpokenSpan {
    /// In samples of 16 kHz audio.
    pub start: usize,
    pub end: usize,
    pub text: String,
}

/// klythi: the speech of a recording, span by span.
pub struct SpeechTranscription {
    pub spans: Vec<SpokenSpan>,
    /// The language it ran in.
    pub language: String,
}

/// What a background transcription asks of whoever runs it.
pub trait ChunkControl {
    /// Called before each feed to the chunker and before each chunk is
    /// decoded. Blocks while dictation is using the engine; `false` stops the
    /// transcription.
    fn proceed(&self) -> bool;
    /// `done` of `total` samples are transcribed.
    fn progress(&self, done: usize, total: usize);
}

/// A heard language is only said when the detector is this sure of it: a
/// wrong one would send the user to transcribe a good file again.
const SURELY_HEARD: f32 = 0.8;

impl TranscriptionManager {
    /// klythi: the language `audio` seems to be spoken in, when it is surely
    /// not `language`, the one it was transcribed in as `text`: English told
    /// to a model as French comes out garbled, with no other sign of it. The
    /// voice says it when the detector is on disk, the text otherwise. Only a
    /// language the loaded model knows, as its own code.
    pub fn heard_language(&self, audio: &[f32], text: &str, language: &str) -> Option<String> {
        if language.is_empty() || language == "auto" {
            return None;
        }
        let languages = self.engine.loaded()?.capabilities.languages;
        let settings = get_settings(&self.app_handle);
        let heard = match self.model_manager.language_detector_path() {
            Some(path) => {
                let speech = self.detection_speech(&settings, audio);
                if speech.len() < MIN_SPEECH_SAMPLES {
                    return None;
                }
                let labels = detector_labels();
                let allowed: Vec<String> = languages
                    .iter()
                    .filter_map(|code| detector_label(labels, code))
                    .collect();
                let found = self
                    .language_detector
                    .identify(&path, &speech, &allowed)
                    .map_err(|e| warn!("Language check of a file failed: {e:#}"))
                    .ok()?;
                let (label, p) = found.candidates.into_iter().next()?;
                (p >= SURELY_HEARD).then_some(label)?
            }
            // A translated text is in English whatever was spoken.
            None if settings.translate_to_english => return None,
            None => detect_output_language(text, &languages)?,
        };
        other_language(&heard, language, &languages)
    }

    /// klythi: transcribe the speech of a recording that is mostly silence,
    /// such as one track of a meeting. The spans where a voice is heard are
    /// each decoded on their own, so silence is never decoded and every text
    /// keeps its place in the recording. Spans with no text are left out.
    /// `None` if `control` stopped it.
    pub fn transcribe_speech(
        &self,
        audio: &[f32],
        control: &dyn ChunkControl,
    ) -> Result<Option<SpeechTranscription>> {
        self.transcribe_speech_with(audio, None, control, &|spans| spans)
    }

    /// klythi: one stretch of speech decoded as it is, without looking for
    /// the voice in it: a meeting's live transcript cuts its tracks itself
    /// (`meetings::direct`). The text, empty when nothing was understood;
    /// `None` if `control` stopped it.
    pub fn transcribe_span(
        &self,
        audio: &[f32],
        control: &dyn ChunkControl,
    ) -> Result<Option<String>> {
        // Twice at most: a model unloaded under the span (by a dictation
        // that ended just before the live transcript held it) loads again.
        let mut reloaded = false;
        loop {
            // Dictation goes first, and may change the model as it ends:
            // the model is read after it.
            if !control.proceed() {
                return Ok(None);
            }
            self.touch_activity();
            self.initiate_model_load(false);
            let BatchContext {
                settings,
                active_model,
                setup,
                ..
            } = self.batch_context(audio, None)?;
            // A dictation asking for the engine stops this run instead of
            // waiting behind it, up to a whole stretch.
            let run = self.run_batch(
                self.engine.live_mark(),
                audio.to_vec(),
                &setup.run_options,
                &active_model,
            );
            let transcript = match run {
                Ok(transcript) => transcript,
                // Asked again once the dictation is done (`proceed`).
                Err(EngineError::Yielded) => {
                    info!("A live span gave way to a dictation");
                    continue;
                }
                Err(e) if !reloaded && self.engine.loaded().is_none() => {
                    warn!("The model went away under a live span; loading it again: {e}");
                    reloaded = true;
                    continue;
                }
                Err(e) => return Err(engine_error(e)),
            };
            let output_language = setup.output_language(&settings, transcript.language.clone());
            let text = post_process_transcription_text(
                transcript.text,
                &settings,
                &output_language,
                &setup.languages,
            );
            return Ok(Some(text.trim().to_string()));
        }
    }

    /// `transcribe_speech` in `language` (`None` or "auto": the dictation's).
    pub fn transcribe_speech_in(
        &self,
        audio: &[f32],
        language: Option<&str>,
        control: &dyn ChunkControl,
    ) -> Result<Option<SpeechTranscription>> {
        self.transcribe_speech_with(audio, language, control, &|spans| spans)
    }

    /// klythi: [`Self::transcribe_speech`], where `plan` turns the spans the
    /// voice detector found (in samples) into the units decoded, such as
    /// spans cut where the voice changes (`meetings::voices`). A unit outside
    /// the recording is dropped.
    pub fn transcribe_speech_planned(
        &self,
        audio: &[f32],
        control: &dyn ChunkControl,
        plan: &dyn Fn(Vec<std::ops::Range<usize>>) -> Vec<std::ops::Range<usize>>,
    ) -> Result<Option<SpeechTranscription>> {
        self.transcribe_speech_with(audio, None, control, plan)
    }

    fn transcribe_speech_with(
        &self,
        audio: &[f32],
        language: Option<&str>,
        control: &dyn ChunkControl,
        plan: &dyn Fn(Vec<std::ops::Range<usize>>) -> Vec<std::ops::Range<usize>>,
    ) -> Result<Option<SpeechTranscription>> {
        let started = Instant::now();
        let total = audio.len();
        self.touch_activity();
        self.initiate_model_load(false);
        let BatchContext {
            settings,
            active_model,
            setup,
            ..
        } = self.batch_context(audio, language)?;

        // Where the speech is.
        let mut scorer = create_detector(settings.vad_backend, &self.app_handle)?;
        let frame = scorer.frame_samples();
        let mut probs: Vec<f32> = Vec::with_capacity(total / frame + 1);
        let gain = scoring_gain(audio);
        for block in audio.chunks(SCORE_FRAMES * frame) {
            if !control.proceed() {
                return Ok(None);
            }
            // Only the recording's last frame can be partial.
            let mut block: Vec<f32> = block.iter().map(|sample| sample * gain).collect();
            block.resize(block.len().div_ceil(frame) * frame, 0.0);
            probs.extend(scorer.score(&block)?);
        }
        let spans: Vec<_> = plan(speech_spans(&probs, frame, total))
            .into_iter()
            .filter(|span| span.start < span.end && span.end <= total)
            .collect();
        debug!(
            "Found {} speech spans in {:.1}s of audio (scored at {gain:.1} times its level)",
            spans.len(),
            total as f64 / 16_000.0
        );

        let mut spoken = Vec::new();
        let mut languages: Vec<Transcript> = Vec::new();
        control.progress(0, total);
        for span in spans {
            if !control.proceed() {
                return Ok(None);
            }
            // A dictation's cancel leaves it alone.
            let transcript = self
                .run_batch(
                    self.engine.background_mark(),
                    audio[span.clone()].to_vec(),
                    &setup.run_options,
                    &active_model,
                )
                .map_err(engine_error)?;
            let output_language = setup.output_language(&settings, transcript.language.clone());
            let text = post_process_transcription_text(
                transcript.text.clone(),
                &settings,
                &output_language,
                &setup.languages,
            );
            languages.push(transcript);
            if !text.trim().is_empty() {
                spoken.push(SpokenSpan {
                    start: span.start,
                    end: span.end,
                    text: text.trim().to_string(),
                });
            }
            control.progress(span.end, total);
        }
        control.progress(total, total);

        let language = setup
            .spoken_language(agreed_language(&languages).as_deref())
            .intent()
            .to_string();
        info!(
            "Speech transcription of {:.1}s of audio in {} spans took {:.1}s",
            total as f64 / 16_000.0,
            spoken.len(),
            started.elapsed().as_secs_f64()
        );
        Ok(Some(SpeechTranscription {
            spans: spoken,
            language,
        }))
    }
}

/// `heard` as the model's code, unless it is `language` under another code.
fn other_language(heard: &str, language: &str, languages: &[String]) -> Option<String> {
    let same = |a: &str, b: &str| {
        canonical_language_code(&a.to_ascii_lowercase())
            == canonical_language_code(&b.to_ascii_lowercase())
    };
    if same(heard, language) {
        return None;
    }
    languages.iter().find(|code| same(code, heard)).cloned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_another_language_of_the_model_is_heard() {
        let languages: Vec<String> = ["fr", "en-US", "pt"].map(String::from).to_vec();
        assert_eq!(
            other_language("en", "fr", &languages).as_deref(),
            Some("en-US")
        );
        assert_eq!(other_language("fr", "fr-FR", &languages), None);
        assert_eq!(other_language("de", "fr", &languages), None);
    }

    /// What the speech recognition of macOS wrote of an English text, its
    /// language set to French (audit T-03).
    #[test]
    fn english_garbled_by_a_french_model_reads_as_english() {
        let languages: Vec<String> = ["en", "fr", "de", "es", "it", "pt"]
            .map(String::from)
            .to_vec();
        let garbled = "Good morning everyone, today we will review the quly resul and plan de \
                       product lunch. The team has to creare a fromge before Friday, and John \
                       will s the final report to the customers next week.";
        assert_eq!(
            detect_output_language(garbled, &languages).as_deref(),
            Some("en")
        );
    }
}
