//! Which of klythi's commands each window may call. The main window calls
//! them all; the small windows (HUD, pastille, carnet, panneau) only the
//! few their screens use. Defense in depth: a small window never shows a
//! save dialog nor a setting, so a script that got into one has no reason
//! to reach the commands that write a file, change a setting or start a
//! program.
//!
//! Tauri's capabilities would do the same with one permission per command
//! for the main window, some two hundred lines that drift from `lib.rs`;
//! this list only names what the small windows need.

use tauri::ipc::Invoke;
use tauri::Runtime;

use crate::api::windows::{CARNET_LABEL, HUD_LABEL, PANNEAU_LABEL, PASTILLE_LABEL};

/// The windows held to [`SMALL_WINDOW_COMMANDS`].
const SMALL_WINDOWS: &[&str] = &[HUD_LABEL, PASTILLE_LABEL, CARNET_LABEL, PANNEAU_LABEL];

/// Every command the bundle of the small windows calls (`src/fenetres` and
/// what it imports), checked by the test below. Sorted.
const SMALL_WINDOW_COMMANDS: &[&str] = &[
    "add_meeting_marker",
    "add_meeting_note",
    "answer_meeting_proposal",
    "change_app_language_setting",
    "check_for_update",
    "close_window",
    "continue_meeting_recording",
    "copy_dictation",
    "dismiss_notice",
    "dismiss_pastille",
    "get_active_notices",
    "get_app_settings",
    "get_engine_state",
    "get_hud_state",
    "get_klythi_settings",
    "get_meeting_notebook",
    "get_meeting_transcript",
    "get_meetings_state",
    "get_pastille_layout",
    "get_pastille_state",
    "get_secure_input_status",
    "list_dictations",
    "list_modes",
    "open_main_window",
    "open_window",
    "pastille_drag_ended",
    "pause_meeting_recording",
    "process_meeting_job",
    "quit_app",
    "resume_meeting_recording",
    "set_active_mode",
    "set_pastille_dragging",
    "set_pastille_size",
    "start_meeting",
    "stop_meeting_recording",
];

/// True when the window `label` may call `command`.
pub fn allowed(label: &str, command: &str) -> bool {
    !SMALL_WINDOWS.contains(&label) || SMALL_WINDOW_COMMANDS.binary_search(&command).is_ok()
}

/// `handler`, refusing the commands a window may not call. The refusal is
/// logged with the window and the command, never the arguments.
pub fn guard<R: Runtime>(
    handler: impl Fn(Invoke<R>) -> bool + Send + Sync + 'static,
) -> impl Fn(Invoke<R>) -> bool + Send + Sync + 'static {
    move |invoke: Invoke<R>| {
        let label = invoke.message.webview_ref().label().to_string();
        let command = invoke.message.command().to_string();
        if allowed(&label, &command) {
            return handler(invoke);
        }
        log::warn!("The window {label} may not call {command}: refused");
        invoke
            .resolver
            .reject(format!("{command} is not available in this window"));
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::{Path, PathBuf};

    fn snake(name: &str) -> String {
        let mut out = String::new();
        for c in name.chars() {
            if c.is_ascii_uppercase() {
                out.push('_');
                out.push(c.to_ascii_lowercase());
            } else {
                out.push(c);
            }
        }
        out
    }

    fn sources(dir: &Path, out: &mut Vec<PathBuf>) {
        for entry in std::fs::read_dir(dir).expect("read the folder") {
            let path = entry.expect("read an entry").path();
            if path.is_dir() {
                sources(&path, out);
            } else if path.extension().is_some_and(|e| e == "ts" || e == "tsx") {
                out.push(path);
            }
        }
    }

    #[test]
    fn the_list_is_sorted_for_the_binary_search() {
        let mut sorted = SMALL_WINDOW_COMMANDS.to_vec();
        sorted.sort_unstable();
        sorted.dedup();
        assert_eq!(sorted, SMALL_WINDOW_COMMANDS);
    }

    /// A command a small window calls but this list forgot would fail in the
    /// window only, at run time: the test reads what the windows call.
    #[test]
    fn every_command_the_small_windows_call_is_allowed() {
        let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("../src");
        let mut files = Vec::new();
        sources(&src.join("fenetres"), &mut files);
        sources(&src.join("overlay"), &mut files);
        // Shared modules the small windows import that call commands.
        files.push(src.join("i18n/index.ts"));
        let mut missing = Vec::new();
        for file in files {
            let text = std::fs::read_to_string(&file).expect("read a source");
            // `commands.name(`, and the chained form `commands\n  .name(`
            // that Prettier writes for a long call.
            for (i, _) in text.match_indices("commands") {
                let rest = text[i + "commands".len()..].trim_start();
                let Some(rest) = rest.strip_prefix('.') else {
                    continue;
                };
                let name: String = rest
                    .chars()
                    .take_while(|c| c.is_ascii_alphanumeric())
                    .collect();
                if name.is_empty() {
                    continue;
                }
                let command = snake(&name);
                if !allowed(PASTILLE_LABEL, &command) {
                    missing.push(format!("{command} ({})", file.display()));
                }
            }
        }
        assert!(missing.is_empty(), "not allowed: {missing:?}");
    }

    #[test]
    fn the_main_window_calls_everything_a_small_one_does_not() {
        assert!(allowed("main", "export_dictations"));
        assert!(allowed("main", "change_paste_method_setting"));
        for label in SMALL_WINDOWS {
            assert!(allowed(label, "get_hud_state"));
            assert!(!allowed(label, "export_dictations"));
            assert!(!allowed(label, "export_meeting"));
            assert!(!allowed(label, "change_paste_method_setting"));
            assert!(!allowed(label, "set_klythi_settings"));
        }
    }
}
