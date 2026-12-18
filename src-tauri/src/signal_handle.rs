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
                send_transcription_input(&app_handle, "transcribe", "SIGUSR2");
            }
        }
    });
}
