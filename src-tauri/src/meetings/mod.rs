//! klythi: meetings. Two tracks recorded, transcribed, merged into one
//! conversation and summarized, kept in the Mac app's library format.

pub mod commands;
pub mod direct;
mod echo;
pub mod headless;
pub mod pipeline;
pub mod recorder;
pub mod voices;

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use anyhow::{anyhow, Result};
use chrono::{DateTime, Utc};
use klythi_core::leftovers;
use klythi_core::recovery::{self, KeptTrack, RecoveryNote};
use klythi_core::summary::Template;
use klythi_core::{Library, MeetingInfo};
use log::{error, info, warn};
use serde::Serialize;
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;
use uuid::Uuid;

use crate::api::modes::AppRef;
use crate::api::recording::{self as live, Notebook, NotebookLine};
use crate::api::{ApiError, ApiErrorCode, ApiResult};
use crate::managers::transcription::{ChunkControl, TranscriptionManager};
use crate::notices::{self, Notice, NoticeCode, NoticeSource};
use crate::settings::get_settings;
use pipeline::{MeetingFacts, TrackAudio};
use recorder::{Recorded, Recording, ME, OTHERS};

/// How often the interface hears about a recording: its clock and levels.
const TICK: Duration = Duration::from_millis(250);
/// The least free space a meeting starts with. Its two tracks take about
/// 230 MB an hour (16 kHz, 16 bits each): this is about two hours.
const MIN_FREE_BYTES: u64 = 500_000_000;
/// How often a meeting's transcription checks whether dictation is done.
const DICTATION_POLL: Duration = Duration::from_millis(200);

/// One track of the meeting being recorded.
#[derive(Clone, Debug, Serialize, Type)]
pub struct TrackStatus {
    pub label: String,
    /// Loudest sample since the last report, 0 to 1.
    pub level: f32,
    /// Whether anything but silence ever came.
    pub heard: bool,
    pub problem: Option<String>,
}

#[derive(Clone, Debug, Serialize, Type)]
pub struct RecordingStatus {
    pub title: String,
    pub elapsed_secs: f64,
    pub tracks: Vec<TrackStatus>,
    /// Tracks left out because their device could not open.
    pub missing: Vec<String>,
    /// klythi contract (`api::recording::pause_meeting_recording`): nothing
    /// is written and the clock stands still.
    pub paused: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Type)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum MeetingStep {
    Waiting,
    /// klythi contract: stopped with `MeetingSettings::process_after_stop`
    /// off, or found after a crash; waits for `process_meeting_job`.
    Pending,
    Transcribing {
        track: String,
        percent: u8,
    },
    /// klythi contract: telling the voices of the others' track apart
    /// (`api::voices`). 0 to 100.
    SeparatingVoices {
        percent: u8,
    },
    Summarizing {
        step: u32,
        total: u32,
    },
    /// `code`: klythi, what the interface can say in its own words
    /// (`no_transcription_model`: the audio waits for a model); `message`
    /// is English, for the log, otherwise shown.
    Failed {
        message: String,
        code: Option<ApiErrorCode>,
    },
}

impl MeetingStep {
    /// Whether a job at this step is working on its project. A failed job
    /// only waits to be dismissed and a pending one has not started.
    fn holds_project(&self) -> bool {
        !matches!(self, Self::Failed { .. } | Self::Pending)
    }
}

/// A meeting on its way to the library, or one being summarized again.
#[derive(Clone, Debug, Serialize, Type)]
pub struct MeetingJob {
    /// The recording's folder name, or the meeting's id for a new summary.
    pub id: String,
    pub title: String,
    pub step: MeetingStep,
}

/// Everything the interface shows of the meetings that are in motion.
#[derive(Clone, Debug, Serialize, Type, Event)]
pub struct MeetingsState {
    pub recording: Option<RecordingStatus>,
    pub jobs: Vec<MeetingJob>,
    /// Grows each time the library changes: the list is then read again.
    pub revision: u32,
}

struct Active {
    recording: Recording,
    title: String,
    missing: Vec<String>,
    /// The app whose call is recorded; `None`: the whole system.
    app: Option<AppRef>,
    /// Asked with the microphone: a meeting. Without: a transcription
    /// (`preparerReunion`, VueApp.swift).
    microphone: bool,
    notebook: Notebook,
    /// The live transcript; `None` when it is off or could not start.
    direct: Option<Arc<direct::Direct>>,
    /// Asked for but could not start: the carnet says so (`failed`).
    direct_failed: bool,
}

/// What to record (`api::recording::MeetingStart`, title trimmed).
#[derive(Clone, Debug, Default)]
pub struct StartRequest {
    pub title: String,
    pub app: Option<AppRef>,
    pub microphone: bool,
}

/// One track of the recording under way, as the pastille reads it.
#[derive(Clone, Debug)]
pub struct LiveTrack {
    pub label: &'static str,
    pub level: f32,
    pub heard: bool,
    pub problem: Option<String>,
    /// Ms after the start (pauses included) of the last sound; 0: none.
    pub last_sound_ms: u64,
}

/// The recording under way, for the pastille and the detection.
#[derive(Clone, Debug)]
pub struct LiveView {
    pub elapsed: Duration,
    /// Time since the start, pauses included: the clock of `last_sound_ms`.
    pub since_start: Duration,
    pub paused: bool,
    pub microphone: bool,
    pub app: Option<AppRef>,
    pub tracks: Vec<LiveTrack>,
    /// The last marker: its position and when it was set.
    pub last_marker: Option<(i64, Instant)>,
}

/// How a job ended, for the pastille (`EtatApp.finReunion`).
#[derive(Clone, Debug, PartialEq)]
pub enum JobOutcome {
    Ready {
        meeting_id: String,
        title: String,
    },
    Failed {
        message: String,
        code: Option<ApiErrorCode>,
    },
}

/// A recording was to be transcribed with no transcription model chosen or
/// on disk. Its audio stays; "Réessayer" goes on once one is downloaded.
#[derive(Debug)]
struct NoTranscriptionModel;

/// The code a failed job is told with, so the interface words it itself:
/// no model, the text model's own (when the summary failed), a file, or
/// `Internal`. Never `None`: the English message is only a detail.
fn failure_code(e: &anyhow::Error) -> ApiErrorCode {
    if e.is::<NoTranscriptionModel>() {
        return ApiErrorCode::NoTranscriptionModel;
    }
    if let Some(api) = e.chain().find_map(|cause| cause.downcast_ref::<ApiError>()) {
        return api.code;
    }
    if e.chain().any(|cause| cause.is::<std::io::Error>()) {
        return ApiErrorCode::Io;
    }
    ApiErrorCode::Internal
}

impl std::fmt::Display for NoTranscriptionModel {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("No transcription model is chosen")
    }
}

impl std::error::Error for NoTranscriptionModel {}

fn no_transcription_model() -> ApiError {
    ApiError::new(
        ApiErrorCode::NoTranscriptionModel,
        NoTranscriptionModel.to_string(),
    )
}

enum Work {
    /// A recording to transcribe, from its recovery note. `full`: then
    /// titled and summarized; off for "Transcrire" on the pastille, which
    /// transcribes only, as on the Mac (`transcrirePistes`).
    Process { dir: PathBuf, full: bool },
    /// A meeting of the library to summarize again.
    Summarize { id: Uuid, template: Template },
    /// The voices of a project of the library to tell apart
    /// (`api::voices::separate_voices`).
    Voices { id: Uuid },
}

/// The job that tells the user the voices of a project could not be told
/// apart or recognized: `<project id>` and this. Apart from the project's
/// id, so the project stays open to editing; "Réessayer" separates again.
const VOICES_JOB: &str = "-voix";

#[derive(Default)]
struct Inner {
    recording: Option<Active>,
    /// A start is under way, before its recording is: on a Mac's first
    /// meeting it waits up to a minute for the system sound's permission,
    /// and a second start then would record the same files.
    starting: bool,
    queue: VecDeque<(String, Work)>,
    jobs: Vec<MeetingJob>,
}

pub struct MeetingManager {
    app: AppHandle,
    inner: Mutex<Inner>,
    wake: Condvar,
    library: Mutex<Library>,
    recordings: PathBuf,
    revision: AtomicU32,
}

impl MeetingManager {
    /// Starts the worker, which reads the library first, and picks up the
    /// meetings a crash or a quit left untranscribed. Nothing here reads
    /// the library: this runs on the setup thread, before the window shows.
    pub fn new(app: &AppHandle) -> Result<Arc<Self>> {
        let data = crate::portable::app_data_dir(app)?;
        let library = Library::unloaded(data.join("bibliotheque"));
        let manager = Arc::new(Self {
            app: app.clone(),
            inner: Mutex::new(Inner::default()),
            wake: Condvar::new(),
            library: Mutex::new(library),
            recordings: data.join("enregistrements"),
            revision: AtomicU32::new(0),
        });
        let worker = Arc::clone(&manager);
        thread::Builder::new()
            .name("meetings".into())
            .spawn(move || worker.run())?;
        manager.resume_interrupted();
        live::spawn_watch(app.clone());
        Ok(manager)
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn library(&self) -> MutexGuard<'_, Library> {
        self.library.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn recordings_dir(&self) -> &Path {
        &self.recordings
    }

    /// The library changed: the interface reads its list again.
    pub fn touch_library(&self) {
        self.revision.fetch_add(1, Ordering::Relaxed);
        self.emit();
    }

    /// The state as it is, without side effect: any reader may call it.
    pub fn state(&self) -> MeetingsState {
        self.snapshot(false)
    }

    /// `take_peak`: the meters' peaks are read and reset, which only the
    /// meeting's clock does, so that each tick shows the loudest sample
    /// since the previous one, whoever else reads the state in between.
    fn snapshot(&self, take_peak: bool) -> MeetingsState {
        let inner = self.lock();
        let recording = inner.recording.as_ref().map(|active| RecordingStatus {
            title: active.title.clone(),
            elapsed_secs: active.recording.elapsed().as_secs_f64(),
            tracks: active
                .recording
                .meters()
                .map(|(label, meter)| TrackStatus {
                    label: label.to_string(),
                    level: if take_peak {
                        meter.take_peak()
                    } else {
                        meter.peak()
                    },
                    heard: meter.heard(),
                    problem: meter.problem(),
                })
                .collect(),
            paused: active.recording.is_paused(),
            missing: active.missing.clone(),
        });
        MeetingsState {
            recording,
            jobs: inner.jobs.clone(),
            revision: self.revision.load(Ordering::Relaxed),
        }
    }

    fn emit(&self) {
        self.send(self.state());
    }

    /// The clock's tick, the only emit that resets the meters' peaks.
    fn emit_ticking(&self) {
        self.send(self.snapshot(true));
    }

    fn send(&self, state: MeetingsState) {
        if let Err(e) = state.emit(&self.app) {
            error!("Failed to emit the meetings' state: {e}");
        }
    }

    fn set_step(&self, id: &str, step: MeetingStep) {
        {
            let mut inner = self.lock();
            let Some(job) = inner.jobs.iter_mut().find(|job| job.id == id) else {
                return;
            };
            if job.step == step {
                return;
            }
            job.step = step;
        }
        self.emit();
    }

    fn set_title(&self, id: &str, title: &str) {
        if let Some(job) = self.lock().jobs.iter_mut().find(|job| job.id == id) {
            job.title = title.to_string();
        }
    }

    fn finish_job(&self, id: &str) {
        self.lock().jobs.retain(|job| job.id != id);
        self.emit();
    }

    /// Puts a job in the queue, under the line of `id`. False, and nothing
    /// queued, when that line is already waiting or at work: a second job
    /// would run without a line of its own, or mark a success as failed.
    #[must_use]
    fn enqueue(&self, id: String, title: String, work: Work) -> bool {
        {
            let mut inner = self.lock();
            let taken = inner.queue.iter().any(|(queued, _)| queued == &id)
                || inner
                    .jobs
                    .iter()
                    .any(|job| job.id == id && job.step.holds_project());
            if taken {
                return false;
            }
            inner.jobs.retain(|job| job.id != id);
            inner.jobs.push(MeetingJob {
                id: id.clone(),
                title,
                step: MeetingStep::Waiting,
            });
            inner.queue.push_back((id, work));
        }
        self.wake.notify_all();
        self.emit();
        true
    }

    /* ---------- recording ---------- */

    /// The jobs in motion.
    pub fn jobs(&self) -> Vec<MeetingJob> {
        self.lock().jobs.clone()
    }

    /// Whether a meeting is being recorded.
    pub fn is_recording(&self) -> bool {
        self.lock().recording.is_some()
    }

    /// The recording under way, without touching the levels the interface
    /// reads (`MeetingsState`).
    pub fn live(&self) -> Option<LiveView> {
        let inner = self.lock();
        let active = inner.recording.as_ref()?;
        Some(LiveView {
            elapsed: active.recording.elapsed(),
            since_start: active.recording.since_start(),
            paused: active.recording.is_paused(),
            microphone: active.microphone,
            app: active.app.clone(),
            tracks: active
                .recording
                .meters()
                .map(|(label, meter)| LiveTrack {
                    label,
                    level: meter.level(),
                    heard: meter.heard(),
                    problem: meter.problem(),
                    last_sound_ms: meter.last_sound_ms(),
                })
                .collect(),
            last_marker: active.notebook.last_marker(),
        })
    }

    /// Starts recording. The recovery note is written at once, so a crash
    /// leaves a meeting the next launch transcribes. Refused while one
    /// records or a stopped one waits to be transcribed (the Mac's
    /// `accepterReunion`: "rien n'est écrasé"), and without a transcription
    /// model (`NoTranscriptionModel`).
    pub fn start_meeting(self: &Arc<Self>, request: StartRequest) -> ApiResult<()> {
        self.check_free()?;
        // Recorded without a model, a meeting fails at the end, after the
        // fact: said before anything is recorded.
        if !crate::managers::model::transcription_model_present(&self.app) {
            return Err(no_transcription_model());
        }
        self.reserve()?;
        let settings = get_settings(&self.app);
        let device = settings.selected_microphone;
        // A live transcript that can't start leaves the meeting without one.
        let mut direct_failed = false;
        let (direct, tap) = if direct::wanted(&self.app) {
            match direct::Direct::start(&self.app) {
                Ok((direct, tap)) => (Some(direct), Some(tap)),
                Err(e) => {
                    warn!("The live transcript could not start: {e:#}");
                    direct_failed = true;
                    (None, None)
                }
            }
        } else {
            (None, None)
        };
        if let Err(e) = self.check_space() {
            if let Some(direct) = &direct {
                direct.stop();
            }
            self.lock().starting = false;
            self.emit_transcript();
            return Err(e);
        }
        let started = Recording::start(&self.recordings, device, request.microphone, tap);
        let (recording, missing) = started.map_err(|e| {
            if let Some(direct) = &direct {
                direct.stop();
            }
            self.lock().starting = false;
            // The carnet showed it listening.
            self.emit_transcript();
            error!("The meeting could not start: {e:#}");
            ApiError::new(ApiErrorCode::Io, format!("{e:#}"))
        })?;
        let active = Active {
            recording,
            title: request.title.trim().to_string(),
            missing,
            app: request.app,
            microphone: request.microphone,
            notebook: Notebook::default(),
            direct,
            direct_failed,
        };
        if let Err(e) = keep_active_note(&active) {
            warn!("The meeting has no recovery note: {e:#}");
        }
        {
            let mut inner = self.lock();
            inner.starting = false;
            if inner.recording.is_some() {
                // Two starts raced (`reserve` keeps them apart); the first
                // one records.
                drop(inner);
                if let Some(direct) = &active.direct {
                    direct.stop();
                }
                self.emit_transcript();
                let dir = active.recording.dir().to_path_buf();
                let _ = active.recording.stop();
                // Not picked up at the next launch as a meeting of its own.
                if let Err(e) = recovery::remove(&dir) {
                    warn!("The losing start's recovery note stays: {e}");
                }
                return Err(busy("A meeting is already being recorded"));
            }
            inner.recording = Some(active);
        }
        if direct_failed {
            // The carnet's "En direct" tab says it failed, not that it waits.
            self.emit_transcript();
        }
        let ticker = Arc::clone(self);
        let clock = thread::Builder::new()
            .name("meeting-clock".into())
            .spawn(move || {
                let mut disk_full_told = false;
                while ticker.lock().recording.is_some() {
                    ticker.emit_ticking();
                    if !disk_full_told && ticker.disk_full() {
                        disk_full_told = true;
                        notices::raise(
                            &ticker.app,
                            Notice::new(NoticeCode::MeetingDiskFull, NoticeSource::Meeting),
                        );
                    }
                    thread::sleep(TICK);
                }
            });
        if let Err(e) = clock {
            // Without its clock the meeting can't be shown: the tracks
            // already recording are stopped and joined, not left open.
            error!("The meeting's clock could not start: {e}");
            let active = self.lock().recording.take();
            if let Some(active) = active {
                if let Some(direct) = &active.direct {
                    direct.stop();
                }
                let dir = active.recording.dir().to_path_buf();
                if let Err(e) = active.recording.stop() {
                    warn!("The meeting's tracks did not stop cleanly: {e:#}");
                }
                // Refused, the meeting is not picked up at the next launch.
                if let Err(e) = recovery::remove(&dir) {
                    warn!("The refused meeting's recovery note stays: {e}");
                }
            }
            self.emit_transcript();
            self.emit();
            return Err(ApiError::new(ApiErrorCode::Internal, e.to_string()));
        }
        self.emit();
        notices::clear(&self.app, NoticeSource::Meeting);
        live::on_started(&self.app);
        Ok(())
    }

    /// [`Self::check_free`], and holds the place until the recording is
    /// there or its start failed.
    fn reserve(&self) -> ApiResult<()> {
        let mut inner = self.lock();
        Self::free(&inner)?;
        inner.starting = true;
        Ok(())
    }

    /// Refuses a meeting the disk can't hold: a full disk would stop its
    /// tracks a few minutes in. Unknown free space lets it start.
    fn check_space(&self) -> ApiResult<()> {
        let Some(free) = recorder::free_space(&self.recordings) else {
            return Ok(());
        };
        if free >= MIN_FREE_BYTES {
            return Ok(());
        }
        warn!(
            "The meeting did not start: {} MB left on the disk",
            free / 1_000_000
        );
        notices::raise(
            &self.app,
            Notice::new(NoticeCode::MeetingDiskFull, NoticeSource::Meeting),
        );
        Err(ApiError::new(
            ApiErrorCode::Io,
            format!("only {} MB left on the disk", free / 1_000_000),
        ))
    }

    /// Whether a track of the meeting under way stopped on a full disk.
    fn disk_full(&self) -> bool {
        self.lock().recording.as_ref().is_some_and(|active| {
            active
                .recording
                .meters()
                .any(|(_, meter)| meter.disk_full())
        })
    }

    fn check_free(&self) -> ApiResult<()> {
        Self::free(&self.lock())
    }

    fn free(inner: &Inner) -> ApiResult<()> {
        if inner.recording.is_some() || inner.starting {
            return Err(busy("A meeting is already being recorded"));
        }
        if inner
            .jobs
            .iter()
            .any(|job| job.step == MeetingStep::Pending)
        {
            return Err(busy("A stopped recording waits to be transcribed"));
        }
        Ok(())
    }

    /// Runs `f` on the recording under way; `InvalidInput` without one.
    fn with_active<T>(&self, f: impl FnOnce(&mut Active) -> ApiResult<T>) -> ApiResult<T> {
        let mut inner = self.lock();
        let active = inner
            .recording
            .as_mut()
            .ok_or_else(|| invalid("No meeting is being recorded"))?;
        f(active)
    }

    /// `basculerPause`: stops writing both tracks, the clock stands still.
    pub fn pause(&self) -> ApiResult<()> {
        self.with_active(|active| {
            if active.recording.pause() {
                Ok(())
            } else {
                Err(invalid("The recording is already paused"))
            }
        })?;
        self.emit();
        Ok(())
    }

    pub fn resume(&self) -> ApiResult<()> {
        self.with_active(|active| {
            if active.recording.resume() {
                Ok(())
            } else {
                Err(invalid("The recording is not paused"))
            }
        })?;
        self.emit();
        Ok(())
    }

    /// `poserRepere`: a marker at the recorded time, refused while paused.
    /// Kept in the recovery note at once.
    pub fn add_marker(&self) -> ApiResult<NotebookLine> {
        self.with_active(|active| {
            if active.recording.is_paused() {
                return Err(invalid("The recording is paused"));
            }
            let ms = active.recording.elapsed().as_millis() as i64;
            let line = active.notebook.mark(ms, Instant::now());
            keep_or_warn(active);
            Ok(line)
        })
    }

    /// `noter`: a note at the recorded time, pause included. Kept in the
    /// recovery note at once.
    pub fn add_note(&self, text: &str) -> ApiResult<NotebookLine> {
        self.with_active(|active| {
            let ms = active.recording.elapsed().as_millis() as i64;
            let line = active.notebook.note(ms, text)?;
            keep_or_warn(active);
            Ok(line)
        })
    }

    /// The notebook of the recording under way; empty without one.
    pub fn notebook(&self) -> Vec<NotebookLine> {
        self.lock()
            .recording
            .as_ref()
            .map(|active| active.notebook.lines())
            .unwrap_or_default()
    }

    /// Sends the windows the whole live transcript of the recording under
    /// way, empty without one. After a `Direct::stop`, nothing that direct
    /// sends can land after it.
    fn emit_transcript(&self) {
        if let Err(e) = tauri_specta::Event::emit(&self.transcript(), &self.app) {
            warn!("Failed to emit LiveTranscript: {e}");
        }
    }

    /// The live transcript of the recording under way.
    pub fn transcript(&self) -> live::LiveTranscript {
        let inner = self.lock();
        let Some(active) = inner.recording.as_ref() else {
            return live::LiveTranscript::default();
        };
        match &active.direct {
            Some(direct) => direct.view(),
            None => live::LiveTranscript {
                failed: active.direct_failed,
                ..Default::default()
            },
        }
    }

    /// Stops the recording, then queues its transcription, or leaves it
    /// waiting (`MeetingStep::Pending`) when `process_after_stop` is off.
    pub fn stop(&self) -> Result<()> {
        let Some(active) = self.lock().recording.take() else {
            return Err(anyhow!("No meeting is being recorded"));
        };
        // The live transcript lets go of the engine before the meeting is
        // transcribed again from its files.
        if let Some(direct) = &active.direct {
            direct.stop();
        }
        self.emit_transcript();
        self.emit();
        let outcome = self.finish_recording(active);
        if let Err(e) = &outcome {
            live::on_stop_failed(&self.app, &format!("{e:#}"));
        }
        outcome
    }

    fn finish_recording(&self, active: Active) -> Result<()> {
        let Active {
            recording,
            title,
            microphone,
            notebook,
            app,
            ..
        } = active;
        let Recorded {
            dir,
            started_at,
            tracks,
        } = recording.stop()?;
        if tracks.is_empty() {
            let _ = recovery::remove(&dir);
            return Err(anyhow!("Nothing was recorded"));
        }
        let paths: Vec<PathBuf> = tracks.into_iter().map(|track| track.path).collect();
        // Only the tracks that hold audio are left to transcribe.
        keep_note(
            &dir,
            &title,
            started_at.with_timezone(&Utc),
            &paths,
            &notebook,
            microphone,
            app.as_ref(),
        )?;
        let id = job_id(&dir);
        if get_settings(&self.app).klythi.meeting.process_after_stop {
            let _ = self.enqueue(id.clone(), title, Work::Process { dir, full: true });
            live::on_stopped(&self.app, &id, false);
        } else {
            self.park(id.clone(), title);
            live::on_stopped(&self.app, &id, true);
        }
        Ok(())
    }

    /// A job that waits for `process_meeting_job`.
    fn park(&self, id: String, title: String) {
        {
            let mut inner = self.lock();
            inner.jobs.retain(|job| job.id != id);
            inner.jobs.push(MeetingJob {
                id,
                title,
                step: MeetingStep::Pending,
            });
        }
        self.emit();
    }

    /// "Transcrire" on the pastille: a waiting job is transcribed, without
    /// title nor summary, as on the Mac (`transcrirePistes`).
    pub fn process_pending(&self, id: &str) -> ApiResult<()> {
        let job = self
            .lock()
            .jobs
            .iter()
            .find(|job| job.id == id && job.step == MeetingStep::Pending)
            .cloned()
            .ok_or_else(|| ApiError::new(ApiErrorCode::NotFound, format!("No waiting job {id}")))?;
        let dir = self.recordings.join(&job.id);
        if !dir.join(recovery::FILE_NAME).is_file() {
            return Err(ApiError::new(
                ApiErrorCode::NotFound,
                "This recording has nothing left to transcribe",
            ));
        }
        if !self.enqueue(job.id, job.title, Work::Process { dir, full: false }) {
            return Err(busy("This recording is already being processed"));
        }
        Ok(())
    }

    /// Closes a recording when the app quits: the note left behind makes the
    /// next launch transcribe it.
    pub fn close(&self) {
        let Some(active) = self.lock().recording.take() else {
            return;
        };
        let Active {
            recording,
            title,
            microphone,
            notebook,
            app,
            ..
        } = active;
        match recording.stop() {
            Ok(Recorded {
                dir,
                started_at,
                tracks,
            }) => {
                let paths: Vec<PathBuf> = tracks.into_iter().map(|track| track.path).collect();
                let kept = if paths.is_empty() {
                    recovery::remove(&dir).map_err(|e| anyhow!("{e}"))
                } else {
                    keep_note(
                        &dir,
                        &title,
                        started_at.with_timezone(&Utc),
                        &paths,
                        &notebook,
                        microphone,
                        app.as_ref(),
                    )
                };
                if let Err(e) = kept {
                    warn!("The meeting's recovery note was not updated: {e:#}");
                }
            }
            Err(e) => warn!("The meeting did not close cleanly: {e:#}"),
        }
    }

    /* ---------- work ---------- */

    fn resume_interrupted(&self) {
        let found = match recovery::read_all(&self.recordings) {
            Ok(found) => found,
            Err(e) => {
                warn!("Interrupted meetings could not be listed: {e}");
                return;
            }
        };
        for discarded in &found.discarded {
            warn!(
                "A meeting's recovery note was dropped ({}): {}",
                discarded.note.display(),
                discarded.reason
            );
        }
        for skipped in &found.skipped {
            warn!(
                "A meeting's recovery note is left for the next launch ({}): {}",
                skipped.note.display(),
                skipped.reason
            );
        }
        // Without `process_after_stop` they wait for "Transcrire"; the
        // pastille offers the latest (`reprendreReunions`).
        let process = get_settings(&self.app).klythi.meeting.process_after_stop;
        let mut latest = None;
        for found in found.recoveries {
            info!("Picking up the meeting in {}", found.dir.display());
            let id = job_id(&found.dir);
            if process {
                let _ = self.enqueue(
                    id,
                    found.note.title,
                    Work::Process {
                        dir: found.dir,
                        full: true,
                    },
                );
            } else {
                self.park(id.clone(), found.note.title);
                latest = Some(id);
            }
        }
        if let Some(id) = latest {
            live::on_stopped(&self.app, &id, true);
        }
    }

    /// Transcribes again a recording whose job failed; for the job of a
    /// separation, separates again.
    pub fn retry(&self, id: &str) -> Result<()> {
        if let Some(project) = id
            .strip_suffix(VOICES_JOB)
            .and_then(|p| Uuid::parse_str(p).ok())
        {
            self.finish_job(id);
            return self.queue_voices(project).map_err(|e| anyhow!(e.message));
        }
        if !is_folder_name(id) {
            return Err(anyhow!("This recording has nothing left to transcribe"));
        }
        let dir = self.recordings.join(id);
        if !dir.join(recovery::FILE_NAME).is_file() {
            // Transcribed and saved already: only its summary failed.
            let Some((project, title, template)) = self.summary_to_retry(id, &dir) else {
                return Err(anyhow!("This recording has nothing left to transcribe"));
            };
            if !self.enqueue(
                id.to_string(),
                title,
                Work::Summarize {
                    id: project,
                    template,
                },
            ) {
                return Err(anyhow!("This meeting is already being processed"));
            }
            return Ok(());
        }
        let title = self
            .lock()
            .jobs
            .iter()
            .find(|job| job.id == id)
            .map(|job| job.title.clone())
            .unwrap_or_default();
        if !self.enqueue(id.to_string(), title, Work::Process { dir, full: true }) {
            return Err(anyhow!("This recording is already being processed"));
        }
        Ok(())
    }

    /// The meeting of the library a failed job was summarizing: the job's
    /// own id for "Refaire le compte rendu", else the meeting recorded in
    /// `dir`. With its title and the template to summarize it with.
    fn summary_to_retry(&self, job: &str, dir: &Path) -> Option<(Uuid, String, Template)> {
        let library = self.library();
        let project = library.projects().iter().find(|project| {
            Uuid::parse_str(job).is_ok_and(|id| id == project.id)
                || project
                    .source
                    .as_deref()
                    .is_some_and(|source| Path::new(source).starts_with(dir))
        })?;
        project.meeting.as_ref()?;
        let template = project
            .meeting
            .as_ref()
            .and_then(|meeting| Template::parse(&meeting.template))
            .or_else(|| Template::parse(&get_settings(&self.app).meeting_template))
            .unwrap_or(Template::Decisions);
        Some((project.id, project.title.clone(), template))
    }

    /// Forgets a failed or waiting job. Its note goes, so the next launch
    /// does not try it again; its audio stays a while (`erase_leftovers`).
    pub fn dismiss(&self, id: &str) {
        let failed = self.lock().jobs.iter().any(|job| {
            job.id == id && matches!(job.step, MeetingStep::Failed { .. } | MeetingStep::Pending)
        });
        if !failed || !is_folder_name(id) {
            return;
        }
        let dir = self.recordings.join(id);
        if dir.join(recovery::FILE_NAME).is_file() {
            match recovery::remove(&dir) {
                // Otherwise the next launch starts the time it is kept.
                Ok(()) => {
                    if let Err(e) = leftovers::mark(&dir, Utc::now()) {
                        warn!("The day a meeting was discarded was not written: {e}");
                    }
                }
                Err(e) => warn!("A recovery note could not be removed: {e}"),
            }
        }
        self.finish_job(id);
    }

    /// A job of the queue is working on this project right now. A failed
    /// job only waits to be dismissed and a pending one has not started:
    /// neither holds the project.
    pub fn works_on(&self, id: Uuid) -> bool {
        let id = id.to_string();
        self.lock()
            .jobs
            .iter()
            .any(|job| job.id.eq_ignore_ascii_case(&id) && job.step.holds_project())
    }

    /// Queues a new summary of a meeting already in the library.
    pub fn summarize_again(&self, id: Uuid, template: Template) -> Result<()> {
        let title = self
            .library()
            .get(id)
            .map(|project| project.title.clone())
            .ok_or_else(|| anyhow!("This meeting is no longer in the library"))?;
        if !self.enqueue(id.to_string(), title, Work::Summarize { id, template }) {
            return Err(anyhow!("This meeting is already being processed"));
        }
        Ok(())
    }

    /// Queues the separation of a project's voices. `NotFound`; `Busy` when
    /// it is in the queue; `MissingTool`, `MissingModel`; `Io` when its audio
    /// is gone.
    pub fn queue_voices(&self, id: Uuid) -> ApiResult<()> {
        let (title, audio) = {
            let library = self.library();
            let project = library
                .get(id)
                .ok_or_else(|| ApiError::new(ApiErrorCode::NotFound, format!("No project {id}")))?;
            (project.title.clone(), voices::audio_of(project))
        };
        let key = id.to_string();
        if self
            .lock()
            .jobs
            .iter()
            .any(|job| job.id.eq_ignore_ascii_case(&key))
        {
            return Err(busy("This project is already being processed"));
        }
        voices::Helper::find(&self.app)?;
        audio?;
        self.finish_job(&format!("{key}{VOICES_JOB}"));
        if !self.enqueue(key, title, Work::Voices { id }) {
            return Err(busy("This project is already being processed"));
        }
        Ok(())
    }

    /// "Distinguer les voix" on a project of the library, undone by the
    /// editor's undo (`api::library::replace_segments`).
    fn separate(&self, job: &str, id: Uuid) -> Result<()> {
        let project = self
            .library()
            .get(id)
            .cloned()
            .ok_or_else(|| anyhow!("This project is no longer in the library"))?;
        let helper = voices::Helper::find(&self.app)?;
        let wav = voices::ToolWav::prepare(&voices::audio_of(&project)?)?;
        let (alone, guest) = match &project.meeting {
            Some(meeting) => voices::lone_names(&meeting.guests, OTHERS),
            // A file: no lone name, as `distinguerVoix` (VueFichiers.swift).
            None => (None, None),
        };
        let pass = voices::VoicePass {
            tool: &helper,
            memory: self.voices_memory(),
            project: id,
            alone,
            guest,
        };
        let (segments, problem) =
            voices::separated_segments(&pass, wav.path(), &project, &|percent| {
                self.set_step(job, MeetingStep::SeparatingVoices { percent })
            })?;
        drop(wav);
        crate::api::library::replace_segments(&self.app, &id.to_string(), segments)
            .map_err(|e| anyhow!(e.message))?;
        if let Some(problem) = problem {
            self.voices_problem(id, problem);
        }
        Ok(())
    }

    /// Forgets the voices noted for a project deleted for good, whether the
    /// recognition is on or not: they were noted when it was.
    pub fn forget_project_voices(&self, id: Uuid) {
        let forgotten = voices::memory_path(&self.app)
            .map_err(|e| e.message)
            .and_then(|path| {
                voices::with_store(&path, |store| store.drop_project(id)).map_err(|e| e.to_string())
            });
        if let Err(e) = forgotten {
            warn!("Voices of a deleted project not forgotten: {e}");
        }
    }

    /// `voix.empreintes` when `MeetingSettings::recognize_voices` is on.
    fn voices_memory(&self) -> Option<PathBuf> {
        if !get_settings(&self.app).klythi.meeting.recognize_voices {
            return None;
        }
        match voices::memory_path(&self.app) {
            Ok(path) => Some(path),
            Err(e) => {
                warn!("Voices not recognized: {e}");
                None
            }
        }
    }

    /// Tells the user, as a failed job of its own, that the voices of a
    /// project were not told apart or not recognized; the project itself
    /// is kept (`erreurTraitement`, VueFichiers.swift).
    fn voices_problem(&self, project: Uuid, message: String) {
        let title = self
            .library()
            .get(project)
            .map(|p| p.title.clone())
            .unwrap_or_default();
        let id = format!("{project}{VOICES_JOB}");
        {
            let mut inner = self.lock();
            inner.jobs.retain(|job| job.id != id);
            inner.jobs.push(MeetingJob {
                id,
                title,
                step: MeetingStep::Failed {
                    message,
                    code: None,
                },
            });
        }
        self.emit();
    }

    /// Reads the library, says which files it couldn't read, and has the
    /// interface read its list again.
    fn load_library(&self) {
        let names: Vec<String> = {
            let mut library = self.library();
            library.load();
            library
                .unreadable()
                .iter()
                .map(|file| {
                    warn!("Unreadable library file {}: {}", file.name, file.error);
                    file.name.clone()
                })
                .collect()
        };
        if !names.is_empty() {
            // A project that can't be read no longer just disappears.
            crate::notices::raise(
                &self.app,
                crate::notices::Notice::new(
                    crate::notices::NoticeCode::LibraryUnreadable,
                    crate::notices::NoticeSource::File,
                )
                .with_detail(names.join(", ")),
            );
        }
        self.touch_library();
    }

    /// Erases the audio of the meetings discarded `KEPT_DAYS` ago or more.
    /// Nothing when a file of the library or its trash can't be read: it may
    /// be the one that points at a recording.
    fn erase_leftovers(&self) {
        let Some(in_use) = leftovers::names_in_use(&self.library()) else {
            info!(
                "Discarded recordings not looked for: the library is missing or not all readable"
            );
            return;
        };
        let swept = leftovers::sweep(&self.recordings, &in_use, Utc::now());
        if swept.erased + swept.waiting > 0 {
            info!(
                "Discarded recordings: {} erased, {} kept for now",
                swept.erased, swept.waiting
            );
        }
        for e in &swept.errors {
            warn!("A discarded recording was not looked at or erased: {e}");
        }
    }

    fn run(self: Arc<Self>) {
        self.load_library();
        self.erase_leftovers();
        loop {
            let (id, work) = {
                let mut inner = self.lock();
                loop {
                    if let Some(next) = inner.queue.pop_front() {
                        break next;
                    }
                    inner = self.wake.wait(inner).unwrap_or_else(|e| e.into_inner());
                }
            };
            let outcome = match work {
                Work::Process { dir, full } => self.process(&id, &dir, full).map(Some),
                Work::Summarize {
                    id: meeting,
                    template,
                } => self.summarize(&id, meeting, template, false).map(|()| None),
                Work::Voices { id: project } => match self.separate(&id, project) {
                    Ok(()) => Ok(None),
                    Err(e) => {
                        // Told under its own id: a failed job on the
                        // project's would keep it from being opened.
                        error!("Voices of project {id} not told apart: {e:#}");
                        self.finish_job(&id);
                        self.voices_problem(project, format!("{e:#}"));
                        continue;
                    }
                },
            };
            match outcome {
                Ok(done) => {
                    self.finish_job(&id);
                    if let Some(done) = done {
                        crate::system_notifications::meeting_done(&self.app, &done);
                        live::on_job_done(&self.app, &id, done);
                    }
                }
                Err(e) => {
                    error!("Meeting job {id} failed: {e:#}");
                    let message = format!("{e:#}");
                    let code = Some(failure_code(&e));
                    self.set_step(
                        &id,
                        MeetingStep::Failed {
                            message: message.clone(),
                            code,
                        },
                    );
                    let failed = JobOutcome::Failed { message, code };
                    crate::system_notifications::meeting_done(&self.app, &failed);
                    live::on_job_done(&self.app, &id, failed);
                }
            }
        }
    }

    /// A recording becomes a project of the library: a meeting when it was
    /// recorded with the microphone, a transcription otherwise. With `full`,
    /// a meeting then gets its summary (and its title).
    fn process(&self, job: &str, dir: &Path, full: bool) -> Result<JobOutcome> {
        if !crate::managers::model::transcription_model_present(&self.app) {
            return Err(NoTranscriptionModel.into());
        }
        let started = Instant::now();
        let all = recovery::read_all(&self.recordings).map_err(|e| anyhow!("{e}"))?;
        let skipped = all
            .skipped
            .iter()
            .find(|skipped| skipped.note.parent() == Some(dir))
            .map(|skipped| skipped.reason.clone());
        let found = all
            .recoveries
            .into_iter()
            .find(|found| found.dir == dir)
            .ok_or_else(|| match skipped {
                Some(reason) => anyhow!("The recording could not be read: {reason}"),
                None => anyhow!("The recording's tracks are missing or empty"),
            })?;
        let tm = self
            .app
            .try_state::<Arc<TranscriptionManager>>()
            .ok_or_else(|| anyhow!("The transcription engine is not ready"))?;
        let audio: Vec<TrackAudio<'_>> = found
            .tracks
            .iter()
            .map(|track| TrackAudio {
                label: &track.label,
                path: &track.path,
                voices: track.voice && track.label != ME,
            })
            .collect();
        // Without the helper or its models, transcribed without voices, as
        // on the Mac (`Locuteurs.indisponibilite`).
        let project_id = Uuid::new_v4();
        let helper = voices::Helper::find(&self.app)
            .map_err(|e| info!("The meeting's voices are not told apart: {e}"))
            .ok();
        let guests = found
            .note
            .meeting
            .as_ref()
            .map_or(&[][..], |m| &m.guests[..]);
        let pass = helper.as_ref().map(|helper| {
            let (alone, guest) = voices::lone_names(guests, OTHERS);
            voices::VoicePass {
                tool: helper,
                memory: self.voices_memory(),
                project: project_id,
                alone,
                guest,
            }
        });
        // The model stays the same for every track: Models refuses to
        // switch, unload or delete it until the tracks are transcribed.
        tm.set_meeting_job_active(true);
        let transcribed = pipeline::transcribe_tracks(
            &tm,
            &audio,
            |label| {
                Box::new(TrackControl {
                    manager: self,
                    job,
                    track: label.to_string(),
                })
            },
            pass.as_ref(),
            &|percent| self.set_step(job, MeetingStep::SeparatingVoices { percent }),
        );
        tm.set_meeting_job_active(false);
        let transcribed = transcribed?.ok_or_else(|| anyhow!("The transcription was stopped"))?;
        let voices_problem = transcribed.voices_problem.clone();

        let settings = get_settings(&self.app);
        let meeting_start = found
            .note
            .meeting
            .as_ref()
            .map_or_else(Utc::now, |meeting| meeting.start);
        let mut project = pipeline::build_project(
            &MeetingFacts {
                title: &found.note.title,
                started: meeting_start,
                source: found.tracks.first().map(|track| track.path.as_path()),
                template: &settings.meeting_template,
                processing_secs: started.elapsed().as_secs_f64(),
            },
            transcribed,
        );
        // The voices were noted under this id (`voiceprints::Store::note`).
        project.id = project_id;
        project.notes = found.note.notes.clone();
        // Markers and notes make the segment spoken there a favorite
        // (`Edition.marquer`, VueFichiers.swift).
        let marks = favorite_marks(&found.note);
        project.segments = klythi_core::editing::mark(&project.segments, &marks);
        let detailed: Vec<_> = project.detailed.iter().map(|d| d.segment.clone()).collect();
        for (detailed, marked) in project
            .detailed
            .iter_mut()
            .zip(klythi_core::editing::mark(&detailed, &marks))
        {
            detailed.segment.favorite = marked.favorite;
        }
        let is_meeting = found.note.meeting.is_some();
        match (project.meeting.as_mut(), found.note.meeting.as_ref()) {
            (Some(meeting), Some(noted)) => meeting.app = noted.app.clone(),
            // Recorded without the microphone: a transcription.
            _ => project.meeting = None,
        }
        let id = project.id;
        self.set_title(job, &project.title);
        self.library()
            .save(project.clone())
            .map_err(|e| anyhow!("Failed to save the meeting: {e}"))?;
        // A lone guest's voice is learned at the first save
        // (`Voix::sure`, Empreintes.swift).
        crate::api::voices::learn_from_project(&self.app, &project);
        if let Some(problem) = voices_problem {
            self.voices_problem(id, problem);
        }
        // The transcript is safe: a failed summary must not transcribe again.
        if let Err(e) = recovery::remove(dir) {
            warn!("A recovery note could not be removed: {e}");
        }
        self.touch_library();

        let named = !found.note.title.trim().is_empty();
        let can_summarize = crate::api::text_model::usable(&self.app);
        if full && is_meeting {
            if can_summarize {
                let template =
                    Template::parse(&settings.meeting_template).unwrap_or(Template::Decisions);
                self.summarize(job, id, template, !named)?;
            } else {
                self.write_report(id);
            }
        }
        let title = self
            .library()
            .get(id)
            .map(|project| project.title.clone())
            .unwrap_or_default();
        Ok(JobOutcome::Ready {
            meeting_id: id.to_string(),
            title,
        })
    }

    fn summarize(&self, job: &str, id: Uuid, template: Template, name_it: bool) -> Result<()> {
        let mut project = self
            .library()
            .get(id)
            .cloned()
            .ok_or_else(|| anyhow!("This meeting is no longer in the library"))?;
        let title_before = project.title.clone();
        self.set_step(job, MeetingStep::Summarizing { step: 0, total: 1 });
        pipeline::summarize(&self.app, &mut project, template, name_it, |step, total| {
            self.set_step(
                job,
                MeetingStep::Summarizing {
                    step: step as u32,
                    total: total as u32,
                },
            )
        })?;
        {
            // The model wrote for minutes on a copy, and the project stayed
            // open to edits meanwhile: only what the report brings goes onto
            // the project as it stands now.
            let mut library = self.library();
            let Some(mut current) = library.get(id).cloned() else {
                // Deleted while the model wrote: the report is dropped, and
                // that is no failure to show.
                info!("Meeting {id} was deleted during its summary");
                return Ok(());
            };
            let renamed_meanwhile = current.title != title_before;
            carry_report(&mut current, &project);
            library
                .save(current)
                .map_err(|e| anyhow!("Failed to save the summary: {e}"))?;
            // `save` keeps the stored title; the model's name is a rename,
            // unless the user gave a name of their own meanwhile.
            if name_it && !renamed_meanwhile {
                library
                    .rename(id, &project.title)
                    .map_err(|e| anyhow!("Failed to name the meeting: {e}"))?;
            }
        }
        self.touch_library();
        self.write_report(id);
        Ok(())
    }

    /// The meeting's Markdown report, when a folder is chosen. Never
    /// overwrites: a second report of the same meeting gets a new name.
    fn write_report(&self, id: Uuid) {
        let Some(dir) = get_settings(&self.app)
            .meeting_notes_dir
            .filter(|dir| !dir.trim().is_empty())
        else {
            return;
        };
        let Some(project) = self.library().get(id).cloned() else {
            return;
        };
        let info = project
            .meeting
            .clone()
            .unwrap_or_else(|| MeetingInfo::new(project.created));
        match klythi_core::export::write_meeting_markdown(
            &project,
            &project.title,
            &info,
            Path::new(&dir),
            &chrono::Local,
            crate::api::export::export_language(&self.app),
        ) {
            // The file is named after the meeting: only the id is logged.
            Ok(_) => info!("Meeting report written for {id}"),
            Err(e) => warn!("The meeting report could not be written: {e}"),
        }
    }
}

/// Puts what a report brought (`pipeline::summarize`) onto the project as
/// it stands now: the report, its template and its actions, and nothing of
/// the copy the model worked on. Segments, speakers and favorites edited
/// meanwhile stay; an action ticked meanwhile stays ticked.
fn carry_report(current: &mut klythi_core::Project, written: &klythi_core::Project) {
    current.summary = written.summary.clone();
    current.modified = written.modified;
    if let Some(written) = &written.meeting {
        let meeting = current.meeting.get_or_insert_with(|| written.clone());
        meeting.template = written.template.clone();
        let texts: Vec<&str> = written.actions.iter().map(|a| a.text.as_str()).collect();
        meeting.actions = klythi_core::actions::replace(&meeting.actions, &texts);
    }
}

/// A recording's folder name: what its job is known by.
fn job_id(dir: &Path) -> String {
    dir.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default()
}

fn busy(message: &str) -> ApiError {
    ApiError::new(ApiErrorCode::Busy, message)
}

fn invalid(message: &str) -> ApiError {
    ApiError::new(ApiErrorCode::InvalidInput, message)
}

/// The note of the recording under way, with its notebook so far: a crash
/// keeps the markers and notes (`RepriseReunion`, Reprise.swift).
fn keep_active_note(active: &Active) -> Result<()> {
    let tracks: Vec<PathBuf> = active.recording.track_paths().collect();
    keep_note(
        active.recording.dir(),
        &active.title,
        active.recording.started_at().with_timezone(&Utc),
        &tracks,
        &active.notebook,
        active.microphone,
        active.app.as_ref(),
    )
}

fn keep_or_warn(active: &Active) {
    if let Err(e) = keep_active_note(active) {
        warn!("The notebook was not kept in the recovery note: {e:#}");
    }
}

/// The positions that become favorites: every marker and every note.
fn favorite_marks(note: &RecoveryNote) -> Vec<i64> {
    let mut marks = note.marks.clone();
    if let Some(notes) = &note.notes {
        marks.extend(
            klythi_core::notes::parse(notes)
                .into_iter()
                .filter_map(|n| n.ms),
        );
    }
    marks.sort_unstable();
    marks
}

/// Writes the note the next launch transcribes a recording from. Without
/// the microphone it is no meeting: no `meeting` in the note.
fn keep_note(
    dir: &Path,
    title: &str,
    started: DateTime<Utc>,
    tracks: &[PathBuf],
    notebook: &Notebook,
    microphone: bool,
    app: Option<&AppRef>,
) -> Result<()> {
    let tracks = tracks
        .iter()
        .map(|path| {
            let relative = recovery::relative_track_path(path)
                .ok_or_else(|| anyhow!("Unexpected track path {}", path.display()))?;
            let label = if relative.starts_with("autres/") {
                OTHERS
            } else {
                ME
            };
            Ok(KeptTrack {
                label: label.to_string(),
                path: relative,
                voice: label == OTHERS,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    let note = RecoveryNote {
        title: title.to_string(),
        tracks,
        marks: notebook.marks().to_vec(),
        notes: notebook.notes_text(),
        meeting: microphone.then(|| MeetingInfo {
            app: app.map(|app| app.name.clone()),
            ..MeetingInfo::new(started)
        }),
    };
    recovery::keep(dir, &note).map_err(|e| anyhow!("{e}"))
}

/// One track's transcription, as the worker follows it. Dictation goes
/// first: the engine serves one of them at a time.
struct TrackControl<'a> {
    manager: &'a MeetingManager,
    job: &'a str,
    track: String,
}

impl ChunkControl for TrackControl<'_> {
    fn proceed(&self) -> bool {
        while crate::tray::dictation_in_progress(&self.manager.app) {
            thread::sleep(DICTATION_POLL);
        }
        true
    }

    fn progress(&self, done: usize, total: usize) {
        self.manager.set_step(
            self.job,
            MeetingStep::Transcribing {
                track: self.track.clone(),
                percent: (done * 100 / total.max(1)).min(100) as u8,
            },
        );
    }
}

/// True when `id` names one folder of the recordings: no separator, no
/// `..`, nothing that would join a path outside them.
fn is_folder_name(id: &str) -> bool {
    let mut parts = Path::new(id).components();
    matches!(parts.next(), Some(std::path::Component::Normal(_))) && parts.next().is_none()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failed_job_always_has_a_code() {
        let none = anyhow::Error::new(NoTranscriptionModel);
        assert_eq!(failure_code(&none), ApiErrorCode::NoTranscriptionModel);
        let text = anyhow::Error::new(ApiError::new(ApiErrorCode::NoTextModel, "no model"))
            .context("summary");
        assert_eq!(failure_code(&text), ApiErrorCode::NoTextModel);
        let disk = anyhow::Error::new(std::io::Error::other("disk")).context("write");
        assert_eq!(failure_code(&disk), ApiErrorCode::Io);
        assert_eq!(
            failure_code(&anyhow::anyhow!("other")),
            ApiErrorCode::Internal
        );
    }
    use klythi_core::{Project, Segment};

    #[test]
    fn a_job_id_names_one_folder_of_the_recordings() {
        assert!(is_folder_name("2026-12-18-10-00-00"));
        assert!(!is_folder_name(""));
        assert!(!is_folder_name(".."));
        assert!(!is_folder_name("../elsewhere"));
        assert!(!is_folder_name("a/b"));
        assert!(!is_folder_name("/tmp"));
    }

    #[test]
    fn a_failed_summary_leaves_the_project_open() {
        let failed = MeetingStep::Failed {
            message: "no model".into(),
            code: None,
        };
        assert!(!failed.holds_project());
        assert!(!MeetingStep::Pending.holds_project());
        assert!(MeetingStep::Waiting.holds_project());
        assert!(MeetingStep::Summarizing { step: 0, total: 1 }.holds_project());
    }

    #[test]
    fn a_report_leaves_edits_made_meanwhile() {
        let now = Utc::now();
        let mut written = Project::new("Point", "fr", now);
        written.segments = vec![Segment::new("as transcribed", 0, 1000)];
        let mut current = written.clone();
        // Edited while the model wrote.
        current.segments = vec![Segment::new("as corrected", 0, 1000)];
        let mut meeting = MeetingInfo::new(now);
        meeting.actions = klythi_core::actions::replace(&[], &["Send the notes"]);
        meeting.actions[0].done = true;
        current.meeting = Some(meeting);
        // What the model brought.
        written.summary = Some("The report".into());
        let mut brought = MeetingInfo::new(now);
        brought.template = "point".into();
        brought.actions = klythi_core::actions::replace(&[], &["Send the notes", "Book a room"]);
        written.meeting = Some(brought);

        carry_report(&mut current, &written);

        assert_eq!(current.segments[0].text, "as corrected");
        assert_eq!(current.summary.as_deref(), Some("The report"));
        let meeting = current.meeting.expect("the meeting is kept");
        assert_eq!(meeting.template, "point");
        assert_eq!(meeting.actions.len(), 2);
        assert!(meeting.actions[0].done);
        assert!(!meeting.actions[1].done);
    }
}
