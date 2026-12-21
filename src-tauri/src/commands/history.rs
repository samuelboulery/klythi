use crate::managers::history::HistoryManager;
use std::sync::Arc;
use tauri::{AppHandle, State};

#[tauri::command]
#[specta::specta]
pub async fn update_history_limit(
    app: AppHandle,
    history_manager: State<'_, Arc<HistoryManager>>,
    limit: usize,
) -> Result<(), String> {
    let _write = crate::settings::write_lock();
    let mut settings = crate::settings::get_settings(&app);
    settings.history_limit = limit;
    crate::settings::write_settings(&app, settings);

    history_manager
        .cleanup_old_entries()
        .map_err(|e| e.to_string())?;

    Ok(())
}

/// Sets how long a dictation's audio is kept, then removes the audio it no
/// longer keeps. The texts stay: only the audio goes.
#[tauri::command]
#[specta::specta]
pub async fn update_recording_retention_period(
    app: AppHandle,
    history_manager: State<'_, Arc<HistoryManager>>,
    period: crate::settings::RecordingRetentionPeriod,
) -> Result<(), String> {
    {
        let _write = crate::settings::write_lock();
        let mut settings = crate::settings::get_settings(&app);
        settings.recording_retention_period = period;
        crate::settings::write_settings(&app, settings);
    }

    history_manager.expire_audio().map_err(|e| e.to_string())?;

    Ok(())
}
