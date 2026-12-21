use crate::TranscriptionCoordinator;
#[cfg(unix)]
use log::debug;
use log::warn;
use tauri::{AppHandle, Manager};

#[cfg(unix)]
use signal_hook::consts::SIGUSR2;
#[cfg(unix)]
use signal_hook::iterator::Signals;
#[cfg(unix)]
use std::thread;

/// Whether another program may start a dictation (`--toggle-transcription`,
/// SIGUSR2). On macOS only with `KlythiSettings::command_line_control`: the
/// system gives the microphone app by app, and a program refused it would
/// otherwise record with Klythi's, then read the text in the history.
/// Elsewhere any program of the user can open the microphone itself.
pub fn remote_control_allowed(app: &AppHandle) -> bool {
    !cfg!(target_os = "macos")
        || crate::settings::get_settings(app)
            .klythi
            .command_line_control
}

/// [`send_transcription_input`] from another program, if
/// [`remote_control_allowed`].
pub fn send_remote_transcription_input(app: &AppHandle, binding_id: &str, source: &str) {
    if remote_control_allowed(app) {
        send_transcription_input(app, binding_id, source);
    } else {
        warn!("Ignored a dictation asked by {source}: command-line control is off");
    }
}

/// Send a transcription input to the coordinator.
/// Used by signal handlers, CLI flags, and any other external trigger.
pub fn send_transcription_input(app: &AppHandle, binding_id: &str, source: &str) {
    if let Some(c) = app.try_state::<TranscriptionCoordinator>() {
        c.send_external_input(binding_id, source);
    } else {
        warn!("TranscriptionCoordinator not initialized");
    }
}

/// Listen for SIGUSR2, which toggles transcription on Unix.
///
/// SIGUSR1 stays unhandled: on Linux, WebKitGTK's JavaScriptCore garbage
/// collector sends it to its own threads to suspend them, so handling it
/// caused phantom recordings on every GC cycle (#1660).
#[cfg(unix)]
pub fn setup_signal_handler(app_handle: AppHandle) {
    let mut signals = match Signals::new([SIGUSR2]) {
        Ok(signals) => signals,
        Err(e) => {
            warn!("Couldn't register the SIGUSR2 handler: {e}");
            return;
        }
    };
    debug!("Signal handler registered (SIGUSR2)");
    thread::spawn(move || {
        for sig in signals.forever() {
            if sig == SIGUSR2 {
                debug!("Received SIGUSR2");
                send_remote_transcription_input(&app_handle, "transcribe", "SIGUSR2");
            }
        }
    });
}
