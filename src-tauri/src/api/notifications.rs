//! System notifications (`system_notifications.rs`): what the settings call.
//! Which ones are sent is in `KlythiSettings::notifications`.

use tauri::AppHandle;

use super::ApiResult;

/// Sends a notification right away, even with the window in front: the
/// settings' "Essayer". On macOS the first one asks for the authorization;
/// once refused, nothing shows (System Settings, Notifications).
#[tauri::command]
#[specta::specta]
pub fn send_test_notification(app: AppHandle) -> ApiResult<()> {
    crate::system_notifications::test(&app)
}
