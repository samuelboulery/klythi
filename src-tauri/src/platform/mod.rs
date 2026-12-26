//! What klythi asks of the operating system beyond Tauri: who holds the
//! microphone, which app is in front, which apps run, and how the small
//! windows look: `windows.rs`, `macos.rs`, and the stubs of `other.rs`
//! (`Unsupported`) for any other system.
//!
//! These are seams for the Rust side, not commands: `api::modes`,
//! `api::dictation`, `api::recording` and `api::windows` call them.

use serde_json::json;

use crate::api::modes::AppRef;
use crate::api::ApiResult;

// The file is named after the system, so inside `windows.rs` the crate of
// the same name is reached as `::windows`.
#[cfg(target_os = "macos")]
mod macos;
#[cfg(not(any(windows, target_os = "macos")))]
mod other;
#[cfg(windows)]
mod windows;

#[cfg(target_os = "macos")]
use macos as imp;
#[cfg(not(any(windows, target_os = "macos")))]
use other as imp;
#[cfg(windows)]
use windows as imp;

/// A process that has the microphone open right now.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MicUser {
    pub pid: u32,
    pub app: AppRef,
}

/// How a small window is dressed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WindowStyle {
    /// The dictation HUD: click-through, never focused, on top.
    #[allow(dead_code)]
    Hud,
    /// The meeting bar: on top, never focused, draggable.
    Pastille,
    /// The notebook: on top, takes the keyboard, resizable.
    Carnet,
    /// The tray panel: closes when it loses the focus.
    Panneau,
}

impl WindowStyle {
    /// Kept out of screen sharing and captures: what shows a meeting or a
    /// dictation. The panneau shows neither: it can be captured to report
    /// a problem with it.
    #[cfg_attr(not(any(target_os = "macos", target_os = "windows")), allow(dead_code))]
    pub fn hidden_from_capture(self) -> bool {
        self != WindowStyle::Panneau
    }
}

/// The processes holding the microphone (Windows: the capture sessions of
/// the default and the other capture endpoints, `IAudioSessionManager2`;
/// macOS 14.2 and later: Core Audio's process objects running input).
/// klythi itself is left out.
pub fn mic_users() -> ApiResult<Vec<MicUser>> {
    imp::mic_users()
}

/// The app of the foreground window, `None` when the desktop has the focus.
pub fn foreground_app() -> ApiResult<Option<AppRef>> {
    imp::foreground_app()
}

/// The apps with at least one visible window, by name, without duplicates.
pub fn running_apps() -> ApiResult<Vec<AppRef>> {
    imp::running_apps()
}

#[allow(dead_code)] // `check` and the Windows code read it.
/// The executable name of a process, lowercase (`teams.exe`), its bundle
/// identifier on macOS; `None` when it is gone or not readable.
pub fn process_name(pid: u32) -> ApiResult<Option<String>> {
    imp::process_name(pid)
}

/// Dresses a window: no taskbar button, the focus rule of `style`, hidden
/// from screen capture (`WDA_EXCLUDEFROMCAPTURE`, `sharingType = .none`)
/// but the panneau, no
/// shadow for the HUD and the pastille.
pub fn style_window(window: &tauri::WebviewWindow, style: WindowStyle) -> ApiResult<()> {
    imp::style_window(window, style)
}

/// The width of the notch, in logical pixels, of the screen of that logical
/// size (`NSScreen.auxiliaryTopLeftArea` and `auxiliaryTopRightArea`, macOS
/// 12 and later); `None` without a notch and on other systems. Waits for
/// the main thread: never call it from there.
pub fn notch_width(app: &tauri::AppHandle, screen: (f64, f64)) -> Option<f64> {
    imp::notch_width(app, screen)
}

/// Shows a small window that takes typing (the carnet) and gives it the
/// keyboard. On a Mac Klythi is not activated for it: that would leave the
/// full screen app or the desktop the user is on for the main window's.
pub fn show_with_keyboard(window: &tauri::WebviewWindow) -> ApiResult<()> {
    imp::show_with_keyboard(window)
}

/// Whether the mouse's main button is down right now, whatever the window.
pub fn primary_button_down() -> bool {
    imp::primary_button_down()
}

/// True when Klythi runs from its Microsoft Store package (MSIX), which the
/// Store keeps up to date; false for the NSIS installer of the GitHub
/// releases, which never updates itself, and on other systems. Read once:
/// a process keeps its package identity for its whole life.
pub fn store_package() -> bool {
    static PACKAGED: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *PACKAGED.get_or_init(imp::store_package)
}

/// A window's frame in physical pixels: x, y, width, height.
pub type ScreenRect = (i32, i32, i32, i32);

/// The largest visible window of an app (`AppRef::id`), for the pastille to
/// sit on (`Pastille.fenetre`): `None` without one at least 240 x 160.
pub fn window_rect(app_id: &str) -> ApiResult<Option<ScreenRect>> {
    imp::window_rect(app_id)
}

/// The text selected in the focused app, read when a dictation starts
/// (`PositionChamp.texteSelectionne`). `None` without a selection or when
/// the app does not tell. Never through the clipboard.
pub fn selected_text() -> ApiResult<Option<String>> {
    imp::selected_text()
}

/// Whether macOS refuses klythi the app in front, among apps chosen one by
/// one. Any other error answers `false`: the paste is then tried.
#[cfg(target_os = "macos")]
pub fn front_app_refused() -> bool {
    imp::front_app_refused()
}

#[cfg_attr(not(any(windows, target_os = "macos")), allow(dead_code))]
/// Smallest window that counts as an app's main window (`Pastille.fenetre`).
pub const MIN_CALL_WINDOW: (i32, i32) = (240, 160);

/// Display names of the call apps and of a few common ones; any other app
/// is named after its executable ("notepad.exe": "Notepad") or the last part
/// of its bundle identifier ("com.example.notes": "Notes").
pub fn app_name(id: &str) -> String {
    let id = id.trim().to_lowercase();
    let known = match id.as_str() {
        // macOS bundle identifiers
        "us.zoom.xos" => Some("Zoom"),
        "com.microsoft.teams2" | "com.microsoft.teams" => Some("Microsoft Teams"),
        "com.cisco.webexmeetingsapp" | "com.webex.meetingmanager" => Some("Webex"),
        "com.hnc.discord" => Some("Discord"),
        "com.tinyspeck.slackmacgap" => Some("Slack"),
        "com.skype.skype" => Some("Skype"),
        "net.whatsapp.whatsapp" => Some("WhatsApp"),
        "com.apple.facetime" => Some("FaceTime"),
        "com.google.chrome" => Some("Google Chrome"),
        "com.apple.safari" => Some("Safari"),
        "org.mozilla.firefox" => Some("Firefox"),
        "com.microsoft.edgemac" => Some("Microsoft Edge"),
        "com.brave.browser" => Some("Brave"),
        "company.thebrowser.browser" => Some("Arc"),
        "com.microsoft.outlook" => Some("Outlook"),
        "com.microsoft.word" => Some("Word"),
        "com.apple.finder" => Some("Finder"),
        "com.apple.notes" => Some("Notes"),
        // Windows executables
        "zoom.exe" => Some("Zoom"),
        "ms-teams.exe" | "teams.exe" => Some("Microsoft Teams"),
        "webex.exe" | "ciscocollabhost.exe" => Some("Webex"),
        "discord.exe" => Some("Discord"),
        "slack.exe" => Some("Slack"),
        "skype.exe" => Some("Skype"),
        "whatsapp.exe" | "whatsapp.root.exe" => Some("WhatsApp"),
        "chrome.exe" => Some("Google Chrome"),
        "msedge.exe" => Some("Microsoft Edge"),
        "firefox.exe" => Some("Firefox"),
        "brave.exe" => Some("Brave"),
        "arc.exe" => Some("Arc"),
        "opera.exe" => Some("Opera"),
        "vivaldi.exe" => Some("Vivaldi"),
        "outlook.exe" | "olk.exe" => Some("Outlook"),
        "winword.exe" => Some("Word"),
        "excel.exe" => Some("Excel"),
        "powerpnt.exe" => Some("PowerPoint"),
        "explorer.exe" => Some("Explorateur de fichiers"),
        "windowsterminal.exe" => Some("Terminal"),
        "notepad.exe" => Some("Bloc-notes"),
        _ => None,
    };
    if let Some(name) = known {
        return name.to_string();
    }
    let stem = match id.strip_suffix(".exe") {
        Some(stem) => stem,
        // A bundle identifier: its last part.
        None if id.contains('.') => id.rsplit('.').next().unwrap_or(&id),
        None => &id,
    };
    let mut chars = stem.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => id.clone(),
    }
}

// Called from `lib.rs` once the orchestrator wires `--platform-check`.
/// `--platform-check`: what these seams answer, as one JSON object, without
/// opening anything. The selected text is reported by its length only.
pub fn check() -> i32 {
    fn report<T: serde::Serialize>(result: ApiResult<T>) -> serde_json::Value {
        match result {
            Ok(value) => json!({ "ok": value }),
            Err(e) => json!({ "error": { "code": e.code, "message": e.message } }),
        }
    }
    let mic_users = mic_users().map(|users| {
        users
            .into_iter()
            .map(|u| json!({ "pid": u.pid, "id": u.app.id, "name": u.app.name }))
            .collect::<Vec<_>>()
    });
    let running = running_apps().map(|apps| apps.len());
    let foreground = foreground_app();
    let window = foreground
        .as_ref()
        .ok()
        .cloned()
        .flatten()
        .map(|app| report(window_rect(&app.id)));
    let selection = selected_text().map(|text| text.map(|t| t.chars().count()));
    let own = process_name(std::process::id());
    println!(
        "{}",
        json!({
            "mic_users": report(mic_users),
            "foreground_app": report(foreground),
            "foreground_window": window,
            "running_apps": report(running),
            "selected_text_chars": report(selection),
            "own_process": report(own),
            "store_package": store_package(),
        })
    );
    0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn apps_are_named_for_people() {
        assert_eq!(app_name("Teams.exe"), "Microsoft Teams");
        assert_eq!(app_name("ms-teams.exe"), "Microsoft Teams");
        assert_eq!(app_name("mspaint.exe"), "Mspaint");
        assert_eq!(app_name("obs64"), "Obs64");
        assert_eq!(app_name(""), "");
        assert_eq!(app_name("us.zoom.xos"), "Zoom");
        assert_eq!(app_name("com.example.notes"), "Notes");
    }
}
