// Orchestrator.

//! Klythi updating itself from the GitHub releases, on macOS and on Windows
//! when installed by the NSIS installer of those releases: `latest.json` of
//! the latest release names the version and, per platform, its archive (the
//! macOS app) or installer (Windows), signed with the key whose public half
//! is in `tauri.conf.json`. The Store's package updates through the Store:
//! there, and off macOS and Windows, the state answers `supported: false`
//! and the two actions `unsupported`.
//!
//! One `UpdateState` for the whole app, emitted whole at every change
//! (contract decision 3). A check runs at launch and every few hours while
//! `KlythiSettings::updates.auto_check` is on; the user can check and install
//! by hand from Settings, About, or from the tray.

use std::sync::{Mutex, MutexGuard};

use log::warn;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::AppHandle;
use tauri_specta::Event;

use super::{ApiErrorCode, ApiResult};

/// The Microsoft Store's "Downloads and updates", whose button looks for
/// a newer Klythi at once (the tray's item on Windows, Settings, About).
#[cfg_attr(not(windows), allow(dead_code))]
pub const STORE_UPDATES_URL: &str = "ms-windows-store://downloadsandupdates";

/// Where the update stands. Emitted whole at every change.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, Type, Event)]
pub struct UpdateState {
    /// True when Klythi updates itself: macOS, and Windows outside the
    /// Store's package. False otherwise: the interface shows nothing about
    /// its own updates (the Store's are shown apart, `store_package`).
    pub supported: bool,
    /// Windows: true when Klythi runs from its Store package, which the
    /// Store updates; false for the NSIS installer, which updates itself
    /// like macOS. False off Windows.
    pub store_package: bool,
    /// The version running.
    pub current_version: String,
    pub phase: UpdatePhase,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, Type)]
#[serde(tag = "phase", rename_all = "snake_case")]
pub enum UpdatePhase {
    /// Not checked yet in this run.
    Idle,
    Checking,
    UpToDate,
    Available {
        version: String,
    },
    /// `progress` from 0 to 1, `null` while the size is unknown.
    Downloading {
        version: String,
        progress: Option<f64>,
    },
    /// Installed: the app is restarting.
    Restarting {
        version: String,
    },
    /// The last check or install failed (`network`, `internal`).
    Failed {
        code: ApiErrorCode,
        message: String,
    },
}

static PHASE: Mutex<UpdatePhase> = Mutex::new(UpdatePhase::Idle);

fn phase() -> MutexGuard<'static, UpdatePhase> {
    PHASE.lock().unwrap_or_else(|e| e.into_inner())
}

/// Whether this build updates itself from the GitHub releases.
pub fn self_updating() -> bool {
    cfg!(target_os = "macos") || (cfg!(windows) && !crate::platform::store_package())
}

fn state(app: &AppHandle) -> UpdateState {
    UpdateState {
        supported: self_updating(),
        store_package: crate::platform::store_package(),
        current_version: app.package_info().version.to_string(),
        phase: phase().clone(),
    }
}

// Only the self-updating side moves the state.
#[cfg_attr(not(any(target_os = "macos", windows)), allow(dead_code))]
fn set_phase(app: &AppHandle, next: UpdatePhase) {
    {
        let mut current = phase();
        if *current == next {
            return;
        }
        *current = next;
    }
    if let Err(e) = state(app).emit(app) {
        warn!("Failed to emit UpdateState: {e}");
    }
}

/// True while a check or a download holds the state.
#[cfg_attr(not(any(target_os = "macos", windows)), allow(dead_code))]
fn in_motion() -> bool {
    matches!(
        *phase(),
        UpdatePhase::Checking | UpdatePhase::Downloading { .. } | UpdatePhase::Restarting { .. }
    )
}

/// The state as it stands, without checking.
#[tauri::command]
#[specta::specta]
pub fn get_update_state(app: AppHandle) -> UpdateState {
    state(&app)
}

/// Asks GitHub whether a newer version exists and returns the new state
/// (`up_to_date`, `available` or `failed`). `busy` during a download;
/// `unsupported` where Klythi does not update itself (`self_updating`).
#[tauri::command]
#[specta::specta]
pub async fn check_for_update(app: AppHandle) -> ApiResult<UpdateState> {
    imp::check(&app, false).await?;
    Ok(state(&app))
}

/// Downloads the newer version, installs it in place of this one and
/// restarts Klythi (on Windows, the installer runs without questions and
/// starts Klythi again). Progress arrives as `UpdateState`. `busy` while a
/// dictation or a meeting is recording, or during another download;
/// `unsupported` where Klythi does not update itself. When GitHub has nothing newer by then, the state
/// becomes `up_to_date` and nothing restarts.
#[tauri::command]
#[specta::specta]
pub async fn install_update(app: AppHandle) -> ApiResult<()> {
    imp::install(&app).await
}

/// Starts the periodic check (where Klythi updates itself): a first one shortly after launch, then
/// every `PERIOD`, each only while the setting is on. A failed automatic
/// check is logged and leaves the state as it was: the network may simply
/// be away.
pub fn start_background_checks(app: &AppHandle) {
    imp::start_background_checks(app);
}

#[cfg(any(target_os = "macos", windows))]
mod imp {
    use std::sync::Arc;
    use std::time::Duration;

    use log::{info, warn};
    use tauri::{AppHandle, Manager};
    use tauri_plugin_updater::{Error, UpdaterExt};

    use super::{in_motion, self_updating, set_phase, UpdatePhase};
    use crate::api::{ApiError, ApiErrorCode, ApiResult};

    fn unsupported() -> ApiError {
        ApiError::new(
            ApiErrorCode::Unsupported,
            "the Store's package updates through the Microsoft Store",
        )
    }

    const FIRST_DELAY: Duration = Duration::from_secs(30);
    const PERIOD: Duration = Duration::from_secs(6 * 60 * 60);

    fn api_error(e: Error) -> ApiError {
        let code = match e {
            Error::Reqwest(_) | Error::ReleaseNotFound => ApiErrorCode::Network,
            _ => ApiErrorCode::Internal,
        };
        ApiError::new(code, e.to_string())
    }

    fn failed(app: &AppHandle, error: &ApiError) {
        set_phase(
            app,
            UpdatePhase::Failed {
                code: error.code,
                message: error.message.clone(),
            },
        );
    }

    /// Checks and sets the state. `quiet` (the automatic check): a failure
    /// puts back the phase it found, so a network away for a moment shows
    /// nothing.
    pub async fn check(app: &AppHandle, quiet: bool) -> ApiResult<Option<String>> {
        if !self_updating() {
            return Err(unsupported());
        }
        let before = {
            let current = super::phase().clone();
            if in_motion() {
                return Err(ApiError::new(
                    ApiErrorCode::Busy,
                    "an update check or download is under way",
                ));
            }
            current
        };
        set_phase(app, UpdatePhase::Checking);
        let found = async {
            app.updater()
                .map_err(api_error)?
                .check()
                .await
                .map_err(api_error)
        }
        .await;
        match found {
            Ok(Some(update)) => {
                info!("Update available: {}", update.version);
                set_phase(
                    app,
                    UpdatePhase::Available {
                        version: update.version.clone(),
                    },
                );
                // Found by hand, the screen that asked shows it.
                if quiet {
                    crate::system_notifications::update_available(app, &update.version);
                }
                Ok(Some(update.version))
            }
            Ok(None) => {
                set_phase(app, UpdatePhase::UpToDate);
                Ok(None)
            }
            Err(e) => {
                warn!("Update check failed: {e}");
                if quiet {
                    set_phase(app, before);
                } else {
                    failed(app, &e);
                }
                Err(e)
            }
        }
    }

    fn recording(app: &AppHandle) -> bool {
        let meeting = app
            .try_state::<Arc<crate::meetings::MeetingManager>>()
            .is_some_and(|m| m.is_recording());
        let dictation = app
            .try_state::<Arc<crate::managers::audio::AudioRecordingManager>>()
            .is_some_and(|a| a.is_recording());
        meeting || dictation
    }

    pub async fn install(app: &AppHandle) -> ApiResult<()> {
        if !self_updating() {
            return Err(unsupported());
        }
        if recording(app) {
            return Err(ApiError::new(
                ApiErrorCode::Busy,
                "a recording is under way: Klythi cannot restart now",
            ));
        }
        if in_motion() {
            return Err(ApiError::new(
                ApiErrorCode::Busy,
                "an update check or download is under way",
            ));
        }
        set_phase(app, UpdatePhase::Checking);
        // Windows: the plugin runs the installer and ends this process with
        // `std::process::exit`, past `RunEvent::Exit`: the same cleanup runs
        // first, as on any quit.
        let quitting = app.clone();
        let update = match app
            .updater_builder()
            .on_before_exit(move || crate::before_exit(&quitting))
            .build()
            .map_err(api_error)
        {
            Ok(updater) => updater.check().await.map_err(api_error),
            Err(e) => Err(e),
        };
        let update = match update {
            Ok(Some(update)) => update,
            Ok(None) => {
                set_phase(app, UpdatePhase::UpToDate);
                return Ok(());
            }
            Err(e) => {
                warn!("Update check failed: {e}");
                failed(app, &e);
                return Err(e);
            }
        };

        let version = update.version.clone();
        set_phase(
            app,
            UpdatePhase::Downloading {
                version: version.clone(),
                progress: None,
            },
        );
        let mut received: u64 = 0;
        // Whole percents only: one event per percent at most.
        let mut shown: Option<u64> = None;
        let result = update
            .download_and_install(
                |chunk, total| {
                    received += chunk as u64;
                    let Some(total) = total.filter(|t| *t > 0) else {
                        return;
                    };
                    let percent = (received.min(total) * 100) / total;
                    if shown != Some(percent) {
                        shown = Some(percent);
                        set_phase(
                            app,
                            UpdatePhase::Downloading {
                                version: version.clone(),
                                progress: Some(percent as f64 / 100.0),
                            },
                        );
                    }
                },
                // Windows: the installer is about to run and Klythi to quit.
                || {
                    set_phase(
                        app,
                        UpdatePhase::Restarting {
                            version: version.clone(),
                        },
                    )
                },
            )
            .await
            .map_err(api_error);
        if let Err(e) = result {
            warn!("Update install failed: {e}");
            failed(app, &e);
            return Err(e);
        }

        info!("Update {version} installed, restarting");
        set_phase(app, UpdatePhase::Restarting { version });
        // Through the event loop, so `RunEvent::Exit` closes a meeting and
        // stops the text server as on any quit.
        app.request_restart();
        Ok(())
    }

    pub fn start_background_checks(app: &AppHandle) {
        if !self_updating() {
            return;
        }
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(FIRST_DELAY).await;
            loop {
                let on = crate::settings::get_settings(&app)
                    .klythi
                    .updates
                    .auto_check;
                if on && !in_motion() {
                    // `check` logs its own failure.
                    let _ = check(&app, true).await;
                }
                tokio::time::sleep(PERIOD).await;
            }
        });
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
mod imp {
    use tauri::AppHandle;

    use crate::api::{ApiError, ApiErrorCode, ApiResult};

    fn unsupported() -> ApiError {
        ApiError::new(
            ApiErrorCode::Unsupported,
            "Klythi updates itself on macOS and Windows only",
        )
    }

    pub async fn check(_app: &AppHandle, _quiet: bool) -> ApiResult<Option<String>> {
        Err(unsupported())
    }

    pub async fn install(_app: &AppHandle) -> ApiResult<()> {
        Err(unsupported())
    }

    pub fn start_background_checks(_app: &AppHandle) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_phase_reaches_the_interface_tagged() {
        let json = serde_json::to_value(UpdatePhase::Downloading {
            version: "1.0.0-beta.42".into(),
            progress: Some(0.5),
        })
        .unwrap();
        assert_eq!(json["phase"], "downloading");
        assert_eq!(json["version"], "1.0.0-beta.42");
        assert_eq!(json["progress"], 0.5);

        let json = serde_json::to_value(UpdatePhase::Failed {
            code: ApiErrorCode::Network,
            message: "offline".into(),
        })
        .unwrap();
        assert_eq!(json["phase"], "failed");
        assert_eq!(json["code"], "network");
    }

    /// The updater offers a release when its version is greater than the
    /// app's, in semver order. A published build is `<version>-beta.<run>`
    /// (construire.yml), so the run number has to compare as a number.
    #[test]
    fn a_later_beta_is_greater_whatever_its_digits() {
        let v = |s: &str| semver::Version::parse(s).unwrap();
        assert!(v("1.0.0-beta.10") > v("1.0.0-beta.9"));
        assert!(v("1.0.0-beta.100") > v("1.0.0-beta.99"));
        assert!(v("1.1.0-beta.1") > v("1.0.0-beta.250"));
        // A build without a beta number (a local one) is never
        // offered a beta of the same version.
        assert!(v("1.0.0-beta.250") < v("1.0.0"));
    }
}
