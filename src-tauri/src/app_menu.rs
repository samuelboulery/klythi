//! macOS menu bar: Klythi's own, in the interface's language, in place of
//! Tauri's default one (English, no "Settings…", audit MW-06).
//!
//! - Klythi: About Klythi (Settings, About), Settings… ⌘, (Settings, as the
//!   tray's item since MW-04), Hide, Hide Others, Show All, Quit ⌘Q.
//! - Edit: undo, redo, cut, copy, paste, select all. Without it the webview's
//!   fields would take none of ⌘C, ⌘V, ⌘Z.
//! - Window: minimize, zoom, close.
//!
//! Windows and Linux keep no menu: there it would be drawn in every window.
//! The menu builds everywhere, so the tests and Clippy see it.

use crate::api::windows::{MainRoute, MainScreen, NavigateTo};
use crate::settings;
use crate::tray_i18n::{get_tray_translations, TrayStrings};
use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Runtime};

/// Ids of the menu's own items: the tray's handler ignores them.
const ABOUT: &str = "app_menu:about";
const SETTINGS: &str = "app_menu:settings";
const QUIT: &str = "app_menu:quit";

/// The menu bar, in the language of `strings`.
fn build<R: Runtime>(app: &AppHandle<R>, strings: &TrayStrings) -> tauri::Result<Menu<R>> {
    let separator = || PredefinedMenuItem::separator(app);
    let klythi = Submenu::with_items(
        app,
        "Klythi",
        true,
        &[
            &MenuItem::with_id(app, ABOUT, &strings.menu_about, true, None::<&str>)?,
            &separator()?,
            &MenuItem::with_id(app, SETTINGS, &strings.settings, true, Some("Cmd+,"))?,
            &separator()?,
            &PredefinedMenuItem::hide(app, Some(&strings.menu_hide))?,
            &PredefinedMenuItem::hide_others(app, Some(&strings.menu_hide_others))?,
            &PredefinedMenuItem::show_all(app, Some(&strings.menu_show_all))?,
            &separator()?,
            &MenuItem::with_id(app, QUIT, &strings.menu_quit, true, Some("Cmd+Q"))?,
        ],
    )?;
    let edit = Submenu::with_items(
        app,
        &strings.menu_edit,
        true,
        &[
            &PredefinedMenuItem::undo(app, Some(&strings.menu_undo))?,
            &PredefinedMenuItem::redo(app, Some(&strings.menu_redo))?,
            &separator()?,
            &PredefinedMenuItem::cut(app, Some(&strings.menu_cut))?,
            &PredefinedMenuItem::copy(app, Some(&strings.menu_copy))?,
            &PredefinedMenuItem::paste(app, Some(&strings.menu_paste))?,
            &PredefinedMenuItem::select_all(app, Some(&strings.menu_select_all))?,
        ],
    )?;
    let window = Submenu::with_items(
        app,
        &strings.menu_window,
        true,
        &[
            &PredefinedMenuItem::minimize(app, Some(&strings.menu_minimize))?,
            &PredefinedMenuItem::maximize(app, Some(&strings.menu_zoom))?,
            &separator()?,
            &PredefinedMenuItem::close_window(app, Some(&strings.menu_close))?,
        ],
    )?;
    Menu::with_items(app, &[&klythi, &edit, &window])
}

/// Sets the menu bar in the interface's language, and again when it
/// changes. Runs on the main thread. Does nothing off macOS.
pub fn install(app: &AppHandle) {
    if !cfg!(target_os = "macos") {
        return;
    }
    let strings = get_tray_translations(Some(settings::get_settings(app).app_language));
    let handle = app.clone();
    let result = app.run_on_main_thread(move || {
        match build(&handle, &strings).and_then(|menu| handle.set_menu(menu)) {
            Ok(_) => {}
            Err(e) => log::error!("The menu bar could not be set: {e}"),
        }
    });
    if let Err(e) = result {
        log::error!("The menu bar could not be scheduled: {e}");
    }
}

/// The menu bar's own items. Every other id (the tray's) is left alone.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn on_menu_event(app: &AppHandle, event: &MenuEvent) {
    let project = match event.id.as_ref() {
        ABOUT => Some("apropos"),
        SETTINGS => None,
        QUIT => {
            app.exit(0);
            return;
        }
        _ => return,
    };
    crate::show_main_window(app);
    let route = MainRoute {
        screen: MainScreen::Settings,
        project_id: project.map(str::to_string),
    };
    if let Err(e) = tauri_specta::Event::emit(&NavigateTo { route }, app) {
        log::warn!("Failed to emit NavigateTo: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_menu_is_translated() {
        let fr = get_tray_translations(Some("fr".into()));
        assert_eq!(fr.settings, "Réglages…");
        assert_eq!(fr.menu_edit, "Édition");
        let en = get_tray_translations(Some("en".into()));
        assert_eq!(en.menu_about, "About Klythi");
    }
}
