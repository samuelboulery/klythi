//! What macOS lets klythi do: the microphone, control of the other apps
//! (pasting the text there), and their sound for meetings. The first-launch
//! screen reads them, asks, and sends the user to System Settings when only
//! System Settings can change the answer. Windows and Linux answer
//! `supported: false`: their microphone has its own check
//! (`get_windows_microphone_permission_status`).

use std::time::Duration;

use serde::{Deserialize, Serialize};
use specta::Type;

use super::ApiResult;

/// The system's answer for one permission.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum Access {
    Granted,
    /// Refused, or restricted by a profile: only System Settings can change it.
    Denied,
    /// Never asked: asking shows the system's prompt.
    NotAsked,
    /// The system did not tell.
    Unknown,
}

/// The three permissions klythi can have on macOS. Only the microphone is needed.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum MacPermission {
    Microphone,
    /// Pastes the text into the app in front. Optional: without it, the
    /// shortcut goes through Carbon and the text is left on the clipboard.
    /// From macOS 27.3 this is "System & App Protection Override", behind a
    /// full-page warning, hence never asked for unless the user wants it.
    /// macOS has no "never asked" here: missing reads as `not_asked`.
    Accessibility,
    /// The other apps' sound, the meeting's "Autres" track (process tap,
    /// macOS 14.2 and later). Optional: dictation works without it, and
    /// macOS asks on the first meeting recording.
    SystemAudio,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct MacPermissions {
    /// False off macOS; every field is then `granted`.
    pub supported: bool,
    pub microphone: Access,
    pub accessibility: Access,
    pub system_audio: Access,
}

/// Reads the three answers without prompting.
#[tauri::command]
#[specta::specta]
pub async fn get_macos_permissions() -> MacPermissions {
    imp::read()
}

/// Shows the system's prompt: the microphone's while it was never asked,
/// Accessibility's (which also lists klythi in System Settings). Any other
/// case opens System Settings at the permission's pane, the only place the
/// answer can change. `unsupported` off macOS.
#[tauri::command]
#[specta::specta]
pub async fn request_macos_permission(permission: MacPermission) -> ApiResult<()> {
    imp::request(permission).await
}

/// Opens System Settings at the permission's pane (Privacy & Security).
/// `unsupported` off macOS.
#[tauri::command]
#[specta::specta]
pub fn open_macos_privacy_settings(permission: MacPermission) -> ApiResult<()> {
    imp::open_settings(permission)
}

/// What klythi may do in the other apps.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Control {
    /// Nothing: no paste, no event tap.
    None,
    /// macOS 27.3's "Choose Apps": keys posted to an app that was not chosen
    /// are dropped without an error, and event taps may receive nothing.
    ChosenApps,
    Everywhere,
}

/// Read without prompting; `Everywhere` off macOS.
pub fn control() -> Control {
    imp::control()
}

/// Whether the other apps' sound may be recorded now, read without
/// prompting. `Granted` off macOS, where nothing has to allow it.
pub fn system_audio_access() -> Access {
    imp::system_audio_access()
}

/// Before a meeting records the other apps' sound: while macOS never asked,
/// shows its prompt and waits up to `wait` for the answer, so that the
/// process tap opens with the permission already given. Without it, macOS
/// prompts when the tap opens and the tap delivers silence until it is
/// reopened. Returns the access the tap will meet; `Granted` off macOS.
pub fn ask_system_audio(wait: Duration) -> Access {
    imp::ask_system_audio(wait)
}

#[cfg(target_os = "macos")]
mod imp {
    use std::ffi::{c_char, c_int, c_void};
    use std::sync::{mpsc, OnceLock};
    use std::time::Duration;

    use block2::{DynBlock, RcBlock};
    use objc2::runtime::Bool;

    use log::warn;
    use objc2::msg_send;
    use objc2::runtime::AnyClass;
    use objc2_foundation::NSString;

    use super::{Access, Control, MacPermission, MacPermissions};
    use crate::api::{ApiError, ApiErrorCode, ApiResult};

    #[link(name = "AVFoundation", kind = "framework")]
    extern "C" {
        static AVMediaTypeAudio: &'static NSString;
    }

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        fn AXIsProcessTrusted() -> bool;
        /// CoreGraphics, macOS 10.15 and later.
        fn CGPreflightPostEventAccess() -> bool;
    }

    // libSystem, always linked.
    extern "C" {
        fn dlopen(path: *const c_char, mode: c_int) -> *mut c_void;
        fn dlsym(handle: *mut c_void, symbol: *const c_char) -> *mut c_void;
    }
    const RTLD_LAZY: c_int = 0x1;

    /// `AVAuthorizationStatus`: 0 not determined, 1 restricted, 2 denied,
    /// 3 authorized.
    fn microphone() -> Access {
        let Some(class) = AnyClass::get(c"AVCaptureDevice") else {
            warn!("AVCaptureDevice is not loaded: the microphone permission is unknown");
            return Access::Unknown;
        };
        // SAFETY: `authorizationStatusForMediaType:` is a class method taking
        // an AVMediaType (an NSString, the framework's constant, alive for the
        // process) and returning an NSInteger.
        let status: isize =
            unsafe { msg_send![class, authorizationStatusForMediaType: AVMediaTypeAudio] };
        match status {
            0 => Access::NotAsked,
            1 | 2 => Access::Denied,
            3 => Access::Granted,
            _ => Access::Unknown,
        }
    }

    fn accessibility() -> Access {
        // SAFETY: plain call, no argument.
        if unsafe { AXIsProcessTrusted() } {
            Access::Granted
        } else {
            Access::NotAsked
        }
    }

    pub fn control() -> Control {
        // SAFETY: plain calls, no argument, neither prompts.
        let (trusted, posts) = unsafe { (AXIsProcessTrusted(), CGPreflightPostEventAccess()) };
        match (trusted, posts) {
            (false, _) => Control::None,
            (true, false) => Control::ChosenApps,
            (true, true) => Control::Everywhere,
        }
    }

    /// A function of the private TCC framework, the only way to read or ask
    /// for the system audio permission (Apple's own sample for process taps
    /// does the same). None when the framework or the symbol is missing.
    fn tcc(symbol: &std::ffi::CStr) -> Option<*mut c_void> {
        // The handle as an address: raw pointers are not `Sync`.
        static HANDLE: OnceLock<usize> = OnceLock::new();
        let handle = *HANDLE.get_or_init(|| {
            // SAFETY: dlopen takes a NUL-terminated path; a null answer is
            // kept as 0 and handled below.
            unsafe {
                dlopen(
                    c"/System/Library/PrivateFrameworks/TCC.framework/Versions/A/TCC".as_ptr(),
                    RTLD_LAZY,
                ) as usize
            }
        });
        if handle == 0 {
            return None;
        }
        // SAFETY: the handle came from dlopen and is never closed; the symbol
        // name is NUL-terminated.
        let symbol = unsafe { dlsym(handle as *mut c_void, symbol.as_ptr()) };
        (!symbol.is_null()).then_some(symbol)
    }

    /// `kTCCServiceAudioCapture`, the service of the other apps' sound.
    fn audio_capture() -> objc2::rc::Retained<NSString> {
        NSString::from_str("kTCCServiceAudioCapture")
    }

    /// `TCCAccessPreflight(kTCCServiceAudioCapture)`: 0 granted, 1 denied,
    /// anything else not asked yet.
    fn system_audio() -> Access {
        type Preflight = unsafe extern "C" fn(*const c_void, *const c_void) -> c_int;
        let Some(symbol) = tcc(c"TCCAccessPreflight") else {
            return Access::Unknown;
        };
        let service = audio_capture();
        let service: *const c_void = (&*service as *const NSString).cast();
        // SAFETY: the symbol has the C signature `Preflight` (CFStringRef
        // service, CFDictionaryRef options) -> int; an NSString is a
        // CFString (toll-free bridged) and stays alive for the call.
        let answer = unsafe {
            let preflight: Preflight = std::mem::transmute(symbol);
            preflight(service, std::ptr::null())
        };
        match answer {
            0 => Access::Granted,
            1 => Access::Denied,
            _ => Access::NotAsked,
        }
    }

    pub fn system_audio_access() -> Access {
        system_audio()
    }

    /// `TCCAccessRequest(kTCCServiceAudioCapture, nil, completion)`: shows
    /// the prompt while never asked, and answers in the completion block,
    /// on a queue of its own.
    pub fn ask_system_audio(wait: Duration) -> Access {
        let now = system_audio();
        if now != Access::NotAsked {
            return now;
        }
        type Request = unsafe extern "C" fn(*const c_void, *const c_void, *const c_void);
        let Some(symbol) = tcc(c"TCCAccessRequest") else {
            return now;
        };
        let (answer, answered) = mpsc::channel();
        let block = RcBlock::new(move |granted: Bool| {
            // The receiver is gone when the answer came after `wait`.
            let _ = answer.send(granted.as_bool());
        });
        let completion: *const c_void = (&*block as *const DynBlock<dyn Fn(Bool)>).cast();
        let service = audio_capture();
        let service: *const c_void = (&*service as *const NSString).cast();
        // SAFETY: the symbol has the C signature `Request` (CFStringRef
        // service, CFDictionaryRef options, void (^)(BOOL) completion); the
        // framework copies the block, which `block` keeps alive for the
        // call, and the NSString is a CFString alive for the call.
        unsafe {
            let request: Request = std::mem::transmute(symbol);
            request(service, std::ptr::null(), completion);
        }
        match answered.recv_timeout(wait) {
            Ok(true) => Access::Granted,
            Ok(false) => Access::Denied,
            Err(_) => {
                warn!("The system audio prompt got no answer in {wait:?}");
                system_audio()
            }
        }
    }

    pub fn read() -> MacPermissions {
        MacPermissions {
            supported: true,
            microphone: microphone(),
            accessibility: accessibility(),
            system_audio: system_audio(),
        }
    }

    pub async fn request(permission: MacPermission) -> ApiResult<()> {
        match permission {
            MacPermission::Microphone if microphone() == Access::NotAsked => {
                tauri_plugin_macos_permissions::request_microphone_permission()
                    .await
                    .map_err(|e| ApiError::new(ApiErrorCode::Internal, e))
            }
            MacPermission::Accessibility if accessibility() != Access::Granted => {
                tauri_plugin_macos_permissions::request_accessibility_permission().await;
                Ok(())
            }
            _ => open_settings(permission),
        }
    }

    pub fn open_settings(permission: MacPermission) -> ApiResult<()> {
        let pane = match permission {
            MacPermission::Microphone => "Privacy_Microphone",
            MacPermission::Accessibility => "Privacy_Accessibility",
            // "Screen & System Audio Recording": its lower list, "System
            // Audio Recording Only", is where klythi shows.
            MacPermission::SystemAudio => "Privacy_ScreenCapture",
        };
        std::process::Command::new("open")
            .arg(format!(
                "x-apple.systempreferences:com.apple.preference.security?{pane}"
            ))
            .spawn()
            .map(|_| ())
            .map_err(|e| {
                ApiError::new(
                    ApiErrorCode::Internal,
                    format!("System Settings did not open: {e}"),
                )
            })
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    use std::time::Duration;

    use super::{Access, Control, MacPermission, MacPermissions};
    use crate::api::{ApiError, ApiErrorCode, ApiResult};

    pub fn control() -> Control {
        Control::Everywhere
    }

    pub fn system_audio_access() -> Access {
        Access::Granted
    }

    pub fn ask_system_audio(_wait: Duration) -> Access {
        Access::Granted
    }

    fn unsupported() -> ApiError {
        ApiError::new(
            ApiErrorCode::Unsupported,
            "macOS permissions exist on macOS only",
        )
    }

    pub fn read() -> MacPermissions {
        MacPermissions {
            supported: false,
            microphone: Access::Granted,
            accessibility: Access::Granted,
            system_audio: Access::Granted,
        }
    }

    pub async fn request(_permission: MacPermission) -> ApiResult<()> {
        Err(unsupported())
    }

    pub fn open_settings(_permission: MacPermission) -> ApiResult<()> {
        Err(unsupported())
    }
}

#[cfg(all(test, not(target_os = "macos")))]
mod tests {
    use super::*;

    #[test]
    fn off_macos_nothing_is_missing_and_nothing_can_be_asked() {
        let read = imp::read();
        assert!(!read.supported);
        assert_eq!(read.microphone, Access::Granted);
        assert_eq!(read.accessibility, Access::Granted);
        assert_eq!(read.system_audio, Access::Granted);
        assert_eq!(control(), Control::Everywhere);
        assert_eq!(system_audio_access(), Access::Granted);
        assert_eq!(ask_system_audio(std::time::Duration::ZERO), Access::Granted);
        let error = imp::open_settings(MacPermission::Microphone).unwrap_err();
        assert_eq!(error.code, crate::api::ApiErrorCode::Unsupported);
    }

    #[test]
    fn the_interface_reads_snake_case() {
        let json = serde_json::to_value(imp::read()).unwrap();
        assert_eq!(json["system_audio"], "granted");
        assert_eq!(
            serde_json::to_value(MacPermission::SystemAudio).unwrap(),
            "system_audio"
        );
        assert_eq!(serde_json::to_value(Access::NotAsked).unwrap(), "not_asked");
    }
}
