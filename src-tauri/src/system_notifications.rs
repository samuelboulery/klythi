//! Klythi's notifications in the system's notification centre, as the Swift
//! app's `FinTranscription.notifier`: a newer version, a meeting ready (or
//! failed), a file transcribed (or failed). Each is shown only while the
//! main window is not in front, where the screen already says it, and only
//! when its switch in `KlythiSettings::notifications` is on. A click opens
//! the main window where the news is.
//!
//! Not to be confused with `notices`, the failures kept in the tray and the
//! window's footer. Texts come from the `tray` strings (`tray_i18n`), in the
//! interface's language: the window may be closed when one is sent.
//!
//! macOS: `UNUserNotificationCenter`, authorization asked at the first one.
//! Windows: a toast, under the package's AppUserModelID from the Store, under
//! the identifier otherwise. Elsewhere: nothing.

use std::sync::{Mutex, OnceLock};

use log::warn;
use tauri::{AppHandle, Manager};

use crate::api::files::FileJobState;
use crate::api::windows::{MainRoute, MainScreen};
use crate::api::ApiResult;
use crate::meetings::JobOutcome;
use crate::settings::get_settings;
use crate::tray_i18n::{get_tray_translations, TrayStrings};

/// What a notification says, and where its click leads.
#[derive(Clone, Debug, PartialEq)]
pub struct Note {
    pub title: String,
    pub body: String,
    pub route: MainRoute,
}

/// The app, for the click: the system calls back with no context.
static APP: OnceLock<AppHandle> = OnceLock::new();

/// Called once at startup, before the first notification.
pub fn init(app: &AppHandle) {
    let _ = APP.set(app.clone());
    imp::init();
}

fn strings(app: &AppHandle) -> TrayStrings {
    get_tray_translations(Some(get_settings(app).app_language))
}

/// True when the main window shows and has the focus: then the screen
/// already says it. No main window (headless): nothing to notify either.
pub(crate) fn should_stay_quiet(app: &AppHandle) -> bool {
    let Some(main) = app.get_webview_window("main") else {
        return true;
    };
    main.is_visible().unwrap_or(false) && main.is_focused().unwrap_or(false)
}

fn send(app: &AppHandle, note: Note) {
    if should_stay_quiet(app) {
        return;
    }
    imp::show(app, note);
}

/// The automatic check found `version`: said once per version and run.
#[cfg_attr(not(any(target_os = "macos", windows)), allow(dead_code))]
pub fn update_available(app: &AppHandle, version: &str) {
    static LAST: Mutex<Option<String>> = Mutex::new(None);
    if !get_settings(app).klythi.notifications.updates {
        return;
    }
    {
        let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
        if last.as_deref() == Some(version) {
            return;
        }
        *last = Some(version.to_string());
    }
    send(app, update_note(&strings(app), version));
}

/// A meeting job ended (`meetings::MeetingManager`).
pub fn meeting_done(app: &AppHandle, outcome: &JobOutcome) {
    if !get_settings(app).klythi.notifications.meetings {
        return;
    }
    let language = get_settings(app).app_language;
    send(app, meeting_note(&strings(app), outcome, &language));
}

/// A file job ended (`api::files`). `Cancelled` and the states on the way
/// say nothing.
pub fn file_done(app: &AppHandle, names: &[String], state: &FileJobState) {
    if !get_settings(app).klythi.notifications.files {
        return;
    }
    if let Some(note) = file_note(&strings(app), names, state) {
        send(app, note);
    }
}

/// The settings' "Essayer": sent even with the window in front, so the
/// user sees it (and macOS asks for the authorization the first time).
pub fn test(app: &AppHandle) -> ApiResult<()> {
    let s = strings(app);
    imp::show(
        app,
        Note {
            title: s.notification_test,
            body: s.notification_test_body,
            route: MainRoute {
                screen: MainScreen::Settings,
                project_id: Some("notifications".to_string()),
            },
        },
    );
    Ok(())
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn update_note(s: &TrayStrings, version: &str) -> Note {
    Note {
        title: s.notification_update.replace("{{version}}", version),
        body: s.notification_update_body.clone(),
        route: MainRoute {
            screen: MainScreen::Settings,
            project_id: Some("apropos".to_string()),
        },
    }
}

/// `language`: the interface's. The library keeps a meeting's default title
/// in French; the notification says it as the interface does.
fn meeting_note(s: &TrayStrings, outcome: &JobOutcome, language: &str) -> Note {
    match outcome {
        JobOutcome::Ready { meeting_id, title } => Note {
            title: s.notification_meeting_ready.clone(),
            body: if language.starts_with("fr") {
                None
            } else {
                klythi_core::export::english_default_title(title)
            }
            .unwrap_or_else(|| title.clone()),
            route: MainRoute {
                screen: MainScreen::Meetings,
                project_id: Some(meeting_id.clone()),
            },
        },
        JobOutcome::Failed { .. } => Note {
            title: s.notification_meeting_failed.clone(),
            body: s.notification_meeting_failed_body.clone(),
            route: MainRoute {
                screen: MainScreen::Meetings,
                project_id: None,
            },
        },
    }
}

fn file_note(s: &TrayStrings, names: &[String], state: &FileJobState) -> Option<Note> {
    let body = names.join(", ");
    match state {
        FileJobState::Done { project_id, .. } => Some(Note {
            title: s.notification_file_done.clone(),
            body,
            route: MainRoute {
                screen: MainScreen::Transcriptions,
                project_id: Some(project_id.clone()),
            },
        }),
        FileJobState::Failed { .. } => Some(Note {
            title: s.notification_file_failed.clone(),
            body,
            route: MainRoute {
                screen: MainScreen::Transcriptions,
                project_id: None,
            },
        }),
        _ => None,
    }
}

/// The click on a notification: the main window, at the news.
#[cfg_attr(not(any(windows, target_os = "macos")), allow(dead_code))]
fn clicked(route: MainRoute) {
    let Some(app) = APP.get().cloned() else {
        return;
    };
    tauri::async_runtime::spawn(async move {
        if let Err(e) = crate::api::windows::open_main_window(app, Some(route)).await {
            warn!("Notification click: main window not opened: {}", e.message);
        }
    });
}

/// Routes travel through the system as text: `screen` then, after a tab,
/// the project. The identifier of a macOS request, the launch argument of a
/// Windows toast.
#[cfg_attr(not(any(windows, target_os = "macos")), allow(dead_code))]
fn route_to_text(route: &MainRoute) -> String {
    let screen = match route.screen {
        MainScreen::Dictations => "dictations",
        MainScreen::Modes => "modes",
        MainScreen::Transcriptions => "transcriptions",
        MainScreen::Meetings => "meetings",
        MainScreen::Models => "models",
        MainScreen::Settings => "settings",
    };
    match &route.project_id {
        Some(id) => format!("{screen}\t{id}"),
        None => screen.to_string(),
    }
}

#[cfg_attr(not(any(windows, target_os = "macos")), allow(dead_code))]
fn route_from_text(text: &str) -> Option<MainRoute> {
    let (screen, project) = match text.split_once('\t') {
        Some((screen, project)) => (screen, Some(project.to_string())),
        None => (text, None),
    };
    let screen = match screen {
        "dictations" => MainScreen::Dictations,
        "modes" => MainScreen::Modes,
        "transcriptions" => MainScreen::Transcriptions,
        "meetings" => MainScreen::Meetings,
        "models" => MainScreen::Models,
        "settings" => MainScreen::Settings,
        _ => return None,
    };
    Some(MainRoute {
        screen,
        project_id: project,
    })
}

#[cfg(target_os = "macos")]
mod imp {
    use block2::RcBlock;
    use log::{info, warn};
    use objc2::rc::Retained;
    use objc2::runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject};
    use objc2::{define_class, msg_send, AllocAnyThread, MainThreadMarker};
    use objc2_foundation::{NSBundle, NSError, NSString, NSUUID};
    use objc2_user_notifications::{
        UNAuthorizationOptions, UNMutableNotificationContent, UNNotification,
        UNNotificationPresentationOptions, UNNotificationRequest, UNNotificationResponse,
        UNNotificationSound, UNUserNotificationCenter, UNUserNotificationCenterDelegate,
    };
    use tauri::AppHandle;

    use super::{clicked, route_from_text, route_to_text, Note};

    define_class!(
        // SAFETY: NSObject has no subclassing requirements, and the class
        // holds no state.
        #[unsafe(super(NSObject))]
        #[name = "KlythiNotificationDelegate"]
        struct Delegate;

        // SAFETY: NSObjectProtocol asks nothing more of an NSObject subclass.
        unsafe impl NSObjectProtocol for Delegate {}

        // SAFETY: the methods below have the selectors and argument types
        // of the protocol (UNUserNotificationCenter.h).
        unsafe impl UNUserNotificationCenterDelegate for Delegate {
            /// Shown even with Klythi in front: only the settings' test
            /// gets there (the others wait for the window to be away).
            #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
            fn will_present(
                &self,
                _center: &UNUserNotificationCenter,
                _notification: &UNNotification,
                completion: &block2::DynBlock<dyn Fn(UNNotificationPresentationOptions)>,
            ) {
                completion.call((UNNotificationPresentationOptions::Banner
                    | UNNotificationPresentationOptions::List
                    | UNNotificationPresentationOptions::Sound,));
            }

            #[unsafe(method(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:))]
            fn did_receive(
                &self,
                _center: &UNUserNotificationCenter,
                response: &UNNotificationResponse,
                completion: &block2::DynBlock<dyn Fn()>,
            ) {
                let text = response
                    .notification()
                    .request()
                    .content()
                    .userInfo()
                    .objectForKey(&NSString::from_str("route"))
                    .and_then(|o| o.downcast::<NSString>().ok())
                    .map(|s| s.to_string());
                if let Some(route) = text.as_deref().and_then(route_from_text) {
                    clicked(route);
                }
                completion.call(());
            }
        }
    );

    /// `UNUserNotificationCenter` throws outside an app bundle (a dev
    /// build run from `target/`): then no notification at all.
    fn bundled() -> bool {
        NSBundle::mainBundle().bundleIdentifier().is_some()
    }

    pub fn init() {
        if !bundled() {
            info!("Not in an app bundle: no system notifications");
            return;
        }
        // The delegate is read on the main thread; set there, and kept
        // forever (the centre only holds it weakly).
        let Some(_mtm) = MainThreadMarker::new() else {
            warn!("Notifications set up off the main thread: clicks not routed");
            return;
        };
        // SAFETY: `init` is NSObject's, the superclass of this ivar-less class.
        let delegate: Retained<Delegate> = unsafe { msg_send![Delegate::alloc(), init] };
        UNUserNotificationCenter::currentNotificationCenter()
            .setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
        std::mem::forget(delegate);
    }

    pub fn show(_app: &AppHandle, note: Note) {
        if !bundled() {
            return;
        }
        let content = UNMutableNotificationContent::new();
        content.setTitle(&NSString::from_str(&note.title));
        content.setBody(&NSString::from_str(&note.body));
        content.setSound(Some(&UNNotificationSound::defaultSound()));
        let info = objc2_foundation::NSDictionary::from_slices(
            &[&*NSString::from_str("route")],
            &[&*NSString::from_str(&route_to_text(&note.route))],
        );
        // SAFETY: a dictionary of strings is a dictionary of objects, and
        // strings are among the property list types `userInfo` takes.
        unsafe {
            let info: Retained<objc2_foundation::NSDictionary> = Retained::cast_unchecked(info);
            content.setUserInfo(&info);
        }
        let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
            &NSUUID::new().UUIDString(),
            &content,
            None,
        );
        let center = UNUserNotificationCenter::currentNotificationCenter();
        // The first time, macOS asks; then it answers at once. The request
        // is added once allowed, so the first one is not lost to the prompt.
        let add = RcBlock::new(move |granted: Bool, _error: *mut NSError| {
            if !granted.as_bool() {
                info!("Notifications not allowed in System Settings");
                return;
            }
            let done = RcBlock::new(|error: *mut NSError| {
                if !error.is_null() {
                    warn!("A notification was refused by the system");
                }
            });
            UNUserNotificationCenter::currentNotificationCenter()
                .addNotificationRequest_withCompletionHandler(&request, Some(&done));
        });
        center.requestAuthorizationWithOptions_completionHandler(
            UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound,
            &add,
        );
    }
}

#[cfg(windows)]
mod imp {
    use log::warn;
    use tauri::AppHandle;
    use windows::core::{Interface, HSTRING, PWSTR};
    use windows::Data::Xml::Dom::XmlDocument;
    use windows::Foundation::TypedEventHandler;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::Storage::Packaging::Appx::GetCurrentApplicationUserModelId;
    use windows::UI::Notifications::{
        ToastActivatedEventArgs, ToastNotification, ToastNotificationManager,
    };

    use super::{clicked, route_from_text, route_to_text, Note};

    pub fn init() {}

    /// The AppUserModelID toasts go under: the package's from the Store
    /// (`<family>!klythi`), otherwise the identifier, which the installer
    /// gives the Start menu shortcut.
    fn app_id(app: &AppHandle) -> String {
        let mut length: u32 = 0;
        // SAFETY: a first call with no buffer asks for the length only.
        let _ = unsafe { GetCurrentApplicationUserModelId(&mut length, None) };
        if length > 0 {
            let mut buffer = vec![0u16; length as usize];
            // SAFETY: `buffer` holds `length` UTF-16 units, as asked.
            let status = unsafe {
                GetCurrentApplicationUserModelId(&mut length, Some(PWSTR(buffer.as_mut_ptr())))
            };
            if status == ERROR_SUCCESS {
                let end = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());
                return String::from_utf16_lossy(&buffer[..end]);
            }
        }
        app.config().identifier.clone()
    }

    fn escape(text: &str) -> String {
        text.replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;")
            .replace('"', "&quot;")
    }

    fn toast(id: &str, note: &Note) -> windows::core::Result<()> {
        let xml = format!(
            "<toast launch=\"{}\"><visual><binding template=\"ToastGeneric\">\
             <text>{}</text><text>{}</text></binding></visual></toast>",
            escape(&route_to_text(&note.route)),
            escape(&note.title),
            escape(&note.body),
        );
        let document = XmlDocument::new()?;
        document.LoadXml(&HSTRING::from(xml))?;
        let notification = ToastNotification::CreateToastNotification(&document)?;
        notification.Activated(&TypedEventHandler::new(
            |_, args: windows::core::Ref<windows::core::IInspectable>| {
                let launch = args
                    .as_ref()
                    .and_then(|a| a.cast::<ToastActivatedEventArgs>().ok())
                    .and_then(|a| a.Arguments().ok())
                    .map(|a| a.to_string());
                if let Some(route) = launch.as_deref().and_then(route_from_text) {
                    clicked(route);
                }
                Ok(())
            },
        ))?;
        ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(id))?.Show(&notification)
    }

    pub fn show(app: &AppHandle, note: Note) {
        let id = app_id(app);
        // WinRT calls, off the caller's thread (often the main one).
        std::thread::spawn(move || {
            if let Err(e) = toast(&id, &note) {
                warn!("Toast not shown: {e}");
            }
        });
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod imp {
    use tauri::AppHandle;

    use super::Note;

    pub fn init() {}

    pub fn show(_app: &AppHandle, _note: Note) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    fn strings() -> TrayStrings {
        get_tray_translations(Some("fr".to_string()))
    }

    #[test]
    fn a_route_survives_the_trip_through_the_system() {
        for route in [
            MainRoute {
                screen: MainScreen::Meetings,
                project_id: Some("1F2E-abc".to_string()),
            },
            MainRoute {
                screen: MainScreen::Settings,
                project_id: None,
            },
        ] {
            assert_eq!(route_from_text(&route_to_text(&route)), Some(route));
        }
        assert_eq!(route_from_text("ailleurs"), None);
    }

    #[test]
    fn the_update_names_its_version() {
        let note = update_note(&strings(), "1.0.0-beta.42");
        assert!(note.title.contains("1.0.0-beta.42"));
        assert!(!note.title.contains("{{"));
        assert_eq!(note.route.project_id.as_deref(), Some("apropos"));
    }

    #[test]
    fn a_ready_meeting_opens_itself() {
        let note = meeting_note(
            &strings(),
            &JobOutcome::Ready {
                meeting_id: "m1".to_string(),
                title: "Point d'équipe".to_string(),
            },
            "en",
        );
        assert_eq!(note.body, "Point d'équipe");
        assert_eq!(note.route.screen, MainScreen::Meetings);
        assert_eq!(note.route.project_id.as_deref(), Some("m1"));
    }

    #[test]
    fn a_default_title_follows_the_interface() {
        let ready = JobOutcome::Ready {
            meeting_id: "m1".to_string(),
            title: "Réunion du 21 novembre 2026 à 10:02".to_string(),
        };
        assert_eq!(
            meeting_note(&strings(), &ready, "en").body,
            "Meeting on November 21, 2026 at 10:02 AM"
        );
        assert_eq!(
            meeting_note(&strings(), &ready, "fr").body,
            "Réunion du 21 novembre 2026 à 10:02"
        );
    }

    #[test]
    fn only_a_file_that_ended_is_told() {
        let names = vec!["a.m4a".to_string(), "b.m4a".to_string()];
        let done = file_note(
            &strings(),
            &names,
            &FileJobState::Done {
                project_id: "p1".to_string(),
                heard_language: None,
            },
        )
        .unwrap();
        assert_eq!(done.body, "a.m4a, b.m4a");
        assert_eq!(done.route.project_id.as_deref(), Some("p1"));
        assert!(file_note(
            &strings(),
            &names,
            &FileJobState::Failed {
                message: "x".to_string(),
                reason: crate::api::files::FileFailure::Other,
            }
        )
        .is_some());
        assert!(file_note(&strings(), &names, &FileJobState::Cancelled).is_none());
    }
}
