//! macOS: AppKit (`NSWorkspace`, `NSRunningApplication`) for the apps, Core
//! Audio's process objects for who holds the microphone, the window server
//! (`CGWindowListCopyWindowInfo`) for a call's window, the Accessibility API
//! for the selected text, and `NSPanel` for the small windows.
//!
//! An app is named by its bundle identifier (`us.zoom.xos`), the key
//! `klythi_core::detection` and the modes already know.

use std::ffi::c_void;
use std::time::{Duration, Instant};

use log::{debug, warn};
use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject, NSObjectProtocol};
use objc2::{define_class, msg_send, sel, AnyThread, DefinedClass, MainThreadMarker};
use objc2_app_kit::{
    NSApplicationActivationPolicy, NSEvent, NSFloatingWindowLevel, NSPopUpMenuWindowLevel,
    NSResponder, NSRunningApplication, NSScreen, NSStatusWindowLevel, NSTrackingArea,
    NSTrackingAreaOptions, NSWindow, NSWindowCollectionBehavior, NSWindowSharingType,
    NSWindowStyleMask, NSWorkspace,
};
use objc2_foundation::{NSArray, NSDictionary, NSNumber, NSString};
use tauri::Manager;
use tauri_nspanel::WebviewWindowExt;
use tauri_specta::Event;

use panel::{CarnetPanel, PastillePanel};

use super::{app_name, MicUser, ScreenRect, WindowStyle, MIN_CALL_WINDOW};
use crate::api::modes::AppRef;
use crate::api::windows::{PastilleHover, PASTILLE_LABEL};
use crate::api::{ApiError, ApiErrorCode, ApiResult};
use crate::settings::AutoSubmitKey;

fn failed(what: &str, e: impl std::fmt::Display) -> ApiError {
    ApiError::new(ApiErrorCode::Internal, format!("{what}: {e}"))
}

/* ---------- apps ---------- */

/// The key of a bundle identifier: helper processes count as their app
/// (`com.google.Chrome.helper.renderer`: `com.google.Chrome`).
fn bundle_key(bundle: &str) -> String {
    let bundle = bundle.trim();
    match bundle.to_lowercase().find(".helper") {
        Some(at) if at > 0 => bundle[..at].to_owned(),
        _ => bundle.to_owned(),
    }
}

fn app_of(running: &NSRunningApplication) -> Option<AppRef> {
    let id = bundle_key(&running.bundleIdentifier()?.to_string());
    if id.is_empty() {
        return None;
    }
    let name = running
        .localizedName()
        .map(|name| name.to_string())
        .filter(|name| !name.trim().is_empty())
        .unwrap_or_else(|| app_name(&id));
    Some(AppRef { id, name })
}

fn is_own(running: &NSRunningApplication) -> bool {
    running.processIdentifier() as u32 == std::process::id()
}

pub fn foreground_app() -> ApiResult<Option<AppRef>> {
    let workspace = NSWorkspace::sharedWorkspace();
    Ok(workspace
        .frontmostApplication()
        .filter(|running| !is_own(running))
        .and_then(|running| app_of(&running)))
}

pub fn running_apps() -> ApiResult<Vec<AppRef>> {
    let workspace = NSWorkspace::sharedWorkspace();
    let mut apps: Vec<AppRef> = Vec::new();
    for running in workspace.runningApplications().iter() {
        if running.activationPolicy() != NSApplicationActivationPolicy::Regular
            || running.isTerminated()
            || is_own(&running)
        {
            continue;
        }
        if let Some(app) = app_of(&running) {
            if !apps.iter().any(|known| known.id == app.id) {
                apps.push(app);
            }
        }
    }
    apps.sort_by_key(|app| app.name.to_lowercase());
    Ok(apps)
}

extern "C" {
    // libproc, part of libSystem.
    fn proc_pidpath(pid: i32, buffer: *mut c_void, size: u32) -> i32;
}

/// The bundle identifier of a process, or the file name of its executable,
/// lowercase, for one without a bundle.
pub fn process_name(pid: u32) -> ApiResult<Option<String>> {
    if pid == 0 {
        return Ok(None);
    }
    if let Some(running) = NSRunningApplication::runningApplicationWithProcessIdentifier(pid as i32)
    {
        if let Some(bundle) = running.bundleIdentifier() {
            return Ok(Some(bundle_key(&bundle.to_string())));
        }
    }
    let mut buffer = [0u8; 4096];
    // SAFETY: `buffer` outlives the call and its size is passed with it; the
    // call writes at most that many bytes and returns how many.
    let len = unsafe { proc_pidpath(pid as i32, buffer.as_mut_ptr().cast(), buffer.len() as u32) };
    if len <= 0 {
        debug!("Process {pid} has no readable path");
        return Ok(None);
    }
    let path = String::from_utf8_lossy(&buffer[..(len as usize).min(buffer.len())]);
    Ok(path
        .rsplit('/')
        .next()
        .map(|name| name.trim().to_lowercase())
        .filter(|name| !name.is_empty()))
}

/* ---------- Core Foundation ---------- */

type CFTypeRef = *const c_void;

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFRelease(cf: CFTypeRef);
    fn CFRetain(cf: CFTypeRef) -> CFTypeRef;
    fn CFGetTypeID(cf: CFTypeRef) -> usize;
    fn CFStringGetTypeID() -> usize;
    fn CFNumberGetTypeID() -> usize;
    fn CFArrayGetTypeID() -> usize;
    fn CFArrayGetCount(array: CFTypeRef) -> isize;
    fn CFArrayGetValueAtIndex(array: CFTypeRef, index: isize) -> CFTypeRef;
}

/// A Core Foundation object this code owns (a `Copy` or `Create` result),
/// released on drop.
struct Owned(CFTypeRef);

impl Owned {
    /// `None` for a null result.
    fn new(cf: CFTypeRef) -> Option<Self> {
        (!cf.is_null()).then_some(Self(cf))
    }

    /// The object as a string, when it is one.
    fn string(&self) -> Option<String> {
        // SAFETY: `self.0` is a live CF object; the type check makes the
        // toll-free bridge to NSString valid, and the reference is only
        // borrowed for the copy into a Rust string.
        unsafe {
            if CFGetTypeID(self.0) != CFStringGetTypeID() {
                return None;
            }
            let string = &*(self.0 as *const NSString);
            Some(string.to_string())
        }
    }

    /// The object as an integer, when it is a number.
    fn integer(&self) -> Option<i64> {
        // SAFETY: as for `string`, with the bridge from CFNumber to NSNumber.
        unsafe {
            if CFGetTypeID(self.0) != CFNumberGetTypeID() {
                return None;
            }
            let number = &*(self.0 as *const NSNumber);
            Some(number.longLongValue())
        }
    }

    /// What the object holds, when it is an array.
    fn elements(&self) -> Vec<Owned> {
        // SAFETY: `self.0` is a live CF object, checked to be an array; each
        // index is below its count, and each element, owned by the array, is
        // retained for the `Owned` that releases it.
        unsafe {
            if CFGetTypeID(self.0) != CFArrayGetTypeID() {
                return Vec::new();
            }
            (0..CFArrayGetCount(self.0))
                .filter_map(|index| {
                    let element = CFArrayGetValueAtIndex(self.0, index);
                    (!element.is_null()).then(|| Owned(CFRetain(element)))
                })
                .collect()
        }
    }
}

impl Drop for Owned {
    fn drop(&mut self) {
        // SAFETY: `self.0` is non-null and owned (+1) by this value, which
        // releases it once.
        unsafe { CFRelease(self.0) }
    }
}

/// An NSString passed where a CFStringRef is expected (toll-free bridge).
fn cf_string(string: &NSString) -> CFTypeRef {
    (string as *const NSString).cast()
}

/* ---------- microphone ---------- */

#[repr(C)]
struct PropertyAddress {
    selector: u32,
    scope: u32,
    element: u32,
}

// Linked by cpal and weak-linked by build.rs (`-weak_framework CoreAudio`).
extern "C" {
    fn AudioObjectGetPropertyDataSize(
        object: u32,
        address: *const PropertyAddress,
        qualifier_size: u32,
        qualifier: *const c_void,
        size: *mut u32,
    ) -> i32;
    fn AudioObjectGetPropertyData(
        object: u32,
        address: *const PropertyAddress,
        qualifier_size: u32,
        qualifier: *const c_void,
        size: *mut u32,
        data: *mut c_void,
    ) -> i32;
}

const fn four_cc(code: &[u8; 4]) -> u32 {
    u32::from_be_bytes(*code)
}

const SYSTEM_OBJECT: u32 = 1;
const SCOPE_GLOBAL: u32 = four_cc(b"glob");
const ELEMENT_MAIN: u32 = 0;
/// `kAudioHardwarePropertyProcessObjectList`, macOS 14.2 and later.
const PROCESS_OBJECT_LIST: u32 = four_cc(b"prs#");
const PROCESS_PID: u32 = four_cc(b"ppid");
const PROCESS_BUNDLE_ID: u32 = four_cc(b"pbid");
const PROCESS_IS_RUNNING_INPUT: u32 = four_cc(b"piri");

fn address(selector: u32) -> PropertyAddress {
    PropertyAddress {
        selector,
        scope: SCOPE_GLOBAL,
        element: ELEMENT_MAIN,
    }
}

/// One fixed-size property of an audio object.
fn audio_property<T: Copy + Default>(object: u32, selector: u32) -> Option<T> {
    let mut value = T::default();
    let mut size = std::mem::size_of::<T>() as u32;
    // SAFETY: `value` is a plain value of `size` bytes that outlives the
    // call; Core Audio writes at most `size` bytes into it.
    let status = unsafe {
        AudioObjectGetPropertyData(
            object,
            &address(selector),
            0,
            std::ptr::null(),
            &mut size,
            (&mut value as *mut T).cast(),
        )
    };
    (status == 0 && size as usize == std::mem::size_of::<T>()).then_some(value)
}

/// The audio process objects of the system (`kAudioHardwarePropertyProcessObjectList`).
fn audio_processes() -> ApiResult<Vec<u32>> {
    let list = address(PROCESS_OBJECT_LIST);
    let mut size = 0u32;
    // SAFETY: reads the size of a property into `size`; no data pointer.
    let status = unsafe {
        AudioObjectGetPropertyDataSize(SYSTEM_OBJECT, &list, 0, std::ptr::null(), &mut size)
    };
    if status != 0 {
        // Before macOS 14.2 the property does not exist.
        return Err(ApiError::new(
            ApiErrorCode::Unsupported,
            format!("Core Audio does not list processes on this macOS ({status})"),
        ));
    }
    let mut ids = vec![0u32; size as usize / std::mem::size_of::<u32>()];
    let mut size = (ids.len() * std::mem::size_of::<u32>()) as u32;
    // SAFETY: `ids` holds `size` bytes and outlives the call, which writes
    // at most that many and lowers `size` to what it wrote.
    let status = unsafe {
        AudioObjectGetPropertyData(
            SYSTEM_OBJECT,
            &list,
            0,
            std::ptr::null(),
            &mut size,
            ids.as_mut_ptr().cast(),
        )
    };
    if status != 0 {
        return Err(failed("Core Audio's process list", status));
    }
    ids.truncate(size as usize / std::mem::size_of::<u32>());
    Ok(ids)
}

fn audio_bundle_id(object: u32) -> Option<String> {
    let mut value: CFTypeRef = std::ptr::null();
    let mut size = std::mem::size_of::<CFTypeRef>() as u32;
    // SAFETY: the property is one CFStringRef, written into `value`; the
    // caller owns it (released by `Owned`).
    let status = unsafe {
        AudioObjectGetPropertyData(
            object,
            &address(PROCESS_BUNDLE_ID),
            0,
            std::ptr::null(),
            &mut size,
            (&mut value as *mut CFTypeRef).cast(),
        )
    };
    if status != 0 {
        return None;
    }
    Owned::new(value)?
        .string()
        .map(|id| bundle_key(&id))
        .filter(|id| !id.is_empty())
}

pub fn mic_users() -> ApiResult<Vec<MicUser>> {
    let own = std::process::id();
    let mut users: Vec<MicUser> = Vec::new();
    for object in audio_processes()? {
        if audio_property::<u32>(object, PROCESS_IS_RUNNING_INPUT) != Some(1) {
            continue;
        }
        let Some(pid) = audio_property::<i32>(object, PROCESS_PID).map(|pid| pid as u32) else {
            continue;
        };
        if pid == own {
            continue;
        }
        let Some(id) = audio_bundle_id(object).or_else(|| process_name(pid).ok().flatten()) else {
            continue;
        };
        if users.iter().any(|user| user.app.id == id) {
            continue;
        }
        let name = NSRunningApplication::runningApplicationWithProcessIdentifier(pid as i32)
            .and_then(|running| app_of(&running))
            .filter(|app| app.id == id)
            .map(|app| app.name)
            .unwrap_or_else(|| app_name(&id));
        users.push(MicUser {
            pid,
            app: AppRef { id, name },
        });
    }
    Ok(users)
}

/* ---------- windows of other apps ---------- */

#[repr(C)]
#[derive(Clone, Copy)]
struct CGPoint {
    x: f64,
    y: f64,
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGWindowListCopyWindowInfo(option: u32, relative_to: u32) -> CFTypeRef;
    fn CGGetDisplaysWithPoint(point: CGPoint, max: u32, displays: *mut u32, count: *mut u32)
        -> i32;
    fn CGDisplayCopyDisplayMode(display: u32) -> CFTypeRef;
    fn CGDisplayModeGetWidth(mode: CFTypeRef) -> usize;
    fn CGDisplayModeGetPixelWidth(mode: CFTypeRef) -> usize;
    fn CGEventCreateKeyboardEvent(source: CFTypeRef, keycode: u16, down: bool) -> CFTypeRef;
    fn CGEventSetFlags(event: CFTypeRef, flags: u64);
    fn CGEventPostToPid(pid: i32, event: CFTypeRef);
}

const ON_SCREEN_ONLY: u32 = 1 << 0;
const EXCLUDE_DESKTOP: u32 = 1 << 4;

/// A dictionary of the window server, keyed by strings.
type Info = NSDictionary<AnyObject, AnyObject>;

fn entry(info: &Info, key: &str) -> Option<Retained<AnyObject>> {
    let key = NSString::from_str(key);
    info.objectForKey(&key)
}

fn number(info: &Info, key: &str) -> Option<f64> {
    let value = entry(info, key)?;
    value.downcast_ref::<NSNumber>().map(|n| n.doubleValue())
}

/// Pixels per point of the display under `point` (2 on a Retina screen),
/// the factor Tauri uses for physical positions on macOS.
fn scale_at(point: CGPoint) -> f64 {
    let mut display = 0u32;
    let mut count = 0u32;
    // SAFETY: room for one display id; `count` says whether it was written.
    let status = unsafe { CGGetDisplaysWithPoint(point, 1, &mut display, &mut count) };
    if status != 0 || count == 0 {
        return 1.0;
    }
    // SAFETY: `display` is a live display id; the mode is owned and released.
    let Some(mode) = Owned::new(unsafe { CGDisplayCopyDisplayMode(display) }) else {
        return 1.0;
    };
    // SAFETY: `mode` is a live CGDisplayMode.
    let (points, pixels) = unsafe {
        (
            CGDisplayModeGetWidth(mode.0),
            CGDisplayModeGetPixelWidth(mode.0),
        )
    };
    if points == 0 || pixels == 0 {
        1.0
    } else {
        pixels as f64 / points as f64
    }
}

pub fn window_rect(app_id: &str) -> ApiResult<Option<ScreenRect>> {
    let key = bundle_key(app_id).to_lowercase();
    let pids: Vec<i64> = NSWorkspace::sharedWorkspace()
        .runningApplications()
        .iter()
        .filter(|running| {
            running
                .bundleIdentifier()
                .is_some_and(|bundle| bundle_key(&bundle.to_string()).to_lowercase() == key)
        })
        .map(|running| running.processIdentifier() as i64)
        .collect();
    if pids.is_empty() {
        return Ok(None);
    }
    // SAFETY: a Copy call; the array is owned (+1) and handed to `Retained`,
    // which releases it. A CFArray of CFDictionary is toll-free bridged.
    let windows: Retained<NSArray<Info>> = unsafe {
        let list = CGWindowListCopyWindowInfo(ON_SCREEN_ONLY | EXCLUDE_DESKTOP, 0);
        Retained::from_raw(list as *mut NSArray<Info>)
    }
    .ok_or_else(|| failed("The window server", "no window list"))?;
    let mut best: Option<(f64, ScreenRect)> = None;
    for info in windows.iter() {
        let owner = number(&info, "kCGWindowOwnerPID").map(|pid| pid as i64);
        if !owner.is_some_and(|pid| pids.contains(&pid)) {
            continue;
        }
        // Layer 0: ordinary windows, not menus or status items.
        if number(&info, "kCGWindowLayer").is_some_and(|layer| layer != 0.0) {
            continue;
        }
        let Some(bounds) = entry(&info, "kCGWindowBounds") else {
            continue;
        };
        let Some(bounds) = bounds.downcast_ref::<Info>() else {
            continue;
        };
        let (Some(x), Some(y), Some(w), Some(h)) = (
            number(bounds, "X"),
            number(bounds, "Y"),
            number(bounds, "Width"),
            number(bounds, "Height"),
        ) else {
            continue;
        };
        if w < MIN_CALL_WINDOW.0 as f64 || h < MIN_CALL_WINDOW.1 as f64 {
            continue;
        }
        let area = w * h;
        if best.as_ref().is_some_and(|(largest, _)| *largest >= area) {
            continue;
        }
        let scale = scale_at(CGPoint {
            x: x + w / 2.0,
            y: y + h / 2.0,
        });
        let rect = (
            (x * scale).round() as i32,
            (y * scale).round() as i32,
            (w * scale).round() as i32,
            (h * scale).round() as i32,
        );
        best = Some((area, rect));
    }
    Ok(best.map(|(_, rect)| rect))
}

/* ---------- selected text ---------- */

#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn AXIsProcessTrusted() -> bool;
    fn AXUIElementCreateSystemWide() -> CFTypeRef;
    fn AXUIElementCreateApplication(pid: i32) -> CFTypeRef;
    fn AXUIElementCopyAttributeValue(
        element: CFTypeRef,
        attribute: CFTypeRef,
        value: *mut CFTypeRef,
    ) -> i32;
    fn AXUIElementSetMessagingTimeout(element: CFTypeRef, seconds: f32) -> i32;
    fn AXUIElementPerformAction(element: CFTypeRef, action: CFTypeRef) -> i32;
}

/// How long an app may take to answer, so a hung app never holds a dictation.
const AX_TIMEOUT_SECS: f32 = 0.25;

fn ax_attribute(element: &Owned, name: &str) -> Option<Owned> {
    let name = NSString::from_str(name);
    let mut value: CFTypeRef = std::ptr::null();
    // SAFETY: `element` is a live AXUIElement, `name` a live CFString for
    // the calls; the copied value is owned and released by `Owned`.
    let status = unsafe {
        AXUIElementSetMessagingTimeout(element.0, AX_TIMEOUT_SECS);
        AXUIElementCopyAttributeValue(element.0, cf_string(&name), &mut value)
    };
    if status != 0 {
        return None;
    }
    Owned::new(value)
}

pub fn selected_text() -> ApiResult<Option<String>> {
    // SAFETY: plain call, no argument.
    if !unsafe { AXIsProcessTrusted() } {
        debug!("No accessibility permission: the selected text is not read");
        return Ok(None);
    }
    // SAFETY: a Create call; the element is owned and released by `Owned`.
    let Some(system) = Owned::new(unsafe { AXUIElementCreateSystemWide() }) else {
        return Ok(None);
    };
    // SAFETY: `system` is a live AXUIElement; the timeout also applies to the
    // elements read through it.
    unsafe { AXUIElementSetMessagingTimeout(system.0, AX_TIMEOUT_SECS) };
    let Some(focused) = ax_attribute(&system, "AXFocusedUIElement") else {
        return Ok(None);
    };
    Ok(ax_attribute(&focused, "AXSelectedText")
        .and_then(|value| value.string())
        .filter(|text| !text.trim().is_empty()))
}

/* ---------- pasting into the apps chosen one by one ---------- */

/// `kAXErrorAPIDisabled`: macOS does not let klythi control that app.
const AX_NOT_ALLOWED: i32 = -25211;
/// `kAXErrorCannotComplete`: the app did not answer in time. It may still
/// act on what it was asked.
const AX_NO_ANSWER: i32 = -25204;

/// How long the app may take to run its Paste command.
const PRESS_TIMEOUT_SECS: f32 = 1.0;
/// How long the Paste command is looked for in the menus.
const MENU_SEARCH: Duration = Duration::from_secs(1);

const FLAG_SHIFT: u64 = 1 << 17;
const FLAG_CONTROL: u64 = 1 << 18;
const FLAG_COMMAND: u64 = 1 << 20;
const RETURN_KEYCODE: u16 = 36;

fn ax_app(pid: i32) -> Option<Owned> {
    // SAFETY: a Create call with a plain pid; the element is owned and
    // released by `Owned`.
    let app = Owned::new(unsafe { AXUIElementCreateApplication(pid) })?;
    // SAFETY: `app` is a live AXUIElement.
    unsafe { AXUIElementSetMessagingTimeout(app.0, AX_TIMEOUT_SECS) };
    Some(app)
}

/// The app in front, when the user chose klythi's apps one by one (macOS
/// 27.3) and it is one of them. `AXIsProcessTrusted` answers for any of them,
/// so the app itself is asked. For one set to "Ask First", this is also what
/// makes macOS ask.
pub fn chosen_front_app() -> Option<i32> {
    let pid = NSWorkspace::sharedWorkspace()
        .frontmostApplication()?
        .processIdentifier();
    let app = ax_app(pid)?;
    let role = NSString::from_str("AXRole");
    let mut value: CFTypeRef = std::ptr::null();
    // SAFETY: `app` is a live AXUIElement, `role` a live CFString for the
    // call; the copied value is owned and released by `Owned`.
    let status = unsafe { AXUIElementCopyAttributeValue(app.0, cf_string(&role), &mut value) };
    drop(Owned::new(value));
    (status != AX_NOT_ALLOWED).then_some(pid)
}

/// The app's menu command whose shortcut is ⌘V, whatever its language.
fn paste_command(app: &Owned) -> Option<Owned> {
    let started = Instant::now();
    let bar = ax_attribute(app, "AXMenuBar")?;
    for title in ax_attribute(&bar, "AXChildren")?.elements() {
        for menu in ax_attribute(&title, "AXChildren")
            .map(|menus| menus.elements())
            .unwrap_or_default()
        {
            for item in ax_attribute(&menu, "AXChildren")
                .map(|items| items.elements())
                .unwrap_or_default()
            {
                if started.elapsed() >= MENU_SEARCH {
                    return None;
                }
                // 0: ⌘ alone.
                if ax_attribute(&item, "AXMenuItemCmdChar")
                    .and_then(|key| key.string())
                    .is_some_and(|key| key.eq_ignore_ascii_case("v"))
                    && ax_attribute(&item, "AXMenuItemCmdModifiers")
                        .and_then(|modifiers| modifiers.integer())
                        == Some(0)
                {
                    return Some(item);
                }
            }
        }
    }
    None
}

/// Runs the app's own Paste command. `false` when it has none or refused:
/// nothing was asked of it. Never on the main thread, which has to hand the
/// text over while the app pastes.
pub fn press_paste(pid: i32) -> bool {
    let Some(item) = ax_app(pid).and_then(|app| paste_command(&app)) else {
        debug!("No Paste command found in the app's menus");
        return false;
    };
    let press = NSString::from_str("AXPress");
    // SAFETY: `item` is a live AXUIElement and `press` a live CFString for
    // both calls.
    let status = unsafe {
        AXUIElementSetMessagingTimeout(item.0, PRESS_TIMEOUT_SECS);
        AXUIElementPerformAction(item.0, cf_string(&press))
    };
    debug!("Paste command pressed: {status}");
    status == 0 || status == AX_NO_ANSWER
}

/// One key sent to one process. macOS drops the keys sent to the whole Mac
/// when klythi's apps were chosen one by one.
fn post_key(pid: i32, keycode: u16, flags: u64) -> Result<(), String> {
    for down in [true, false] {
        // SAFETY: a Create call, a null source is allowed; the event is owned
        // and released by `Owned`.
        let event =
            Owned::new(unsafe { CGEventCreateKeyboardEvent(std::ptr::null(), keycode, down) })
                .ok_or("macOS made no keyboard event")?;
        // SAFETY: `event` is a live CGEvent for both calls.
        unsafe {
            CGEventSetFlags(event.0, flags);
            CGEventPostToPid(pid, event.0);
        }
    }
    Ok(())
}

/// ⌘V, or ⇧⌘V, for one app.
pub fn post_paste(pid: i32, keycode: u16, shift: bool) -> Result<(), String> {
    let shift = if shift { FLAG_SHIFT } else { 0 };
    post_key(pid, keycode, FLAG_COMMAND | shift)
}

/// The key that sends the text, for one app.
pub fn post_return(pid: i32, key: AutoSubmitKey) -> Result<(), String> {
    let flags = match key {
        AutoSubmitKey::Enter => 0,
        AutoSubmitKey::CtrlEnter => FLAG_CONTROL,
        AutoSubmitKey::CmdEnter => FLAG_COMMAND,
    };
    post_key(pid, RETURN_KEYCODE, flags)
}

/* ---------- small windows ---------- */

/// The panels: both float and answer without activating Klythi. The
/// pastille never becomes the key window, the carnet does, to take typing.
/// Apart, because the macro brings its own imports.
mod panel {
    #[allow(unused_imports)]
    use tauri::Manager;

    tauri_nspanel::tauri_panel! {
        panel!(PastillePanel {
            config: {
                can_become_key_window: false,
                is_floating_panel: true
            }
        })
        panel!(CarnetPanel {
            config: {
                can_become_key_window: true,
                can_become_main_window: false,
                is_floating_panel: true
            }
        })
    }
}

/// Tells the window server that a click on this panel leaves Klythi
/// inactive. AppKit only does so for a panel born with
/// `NonactivatingPanel`: set later, on a window turned into a panel, the
/// style alone lets the click activate the app, and macOS then goes to the
/// desktop of its main window. tauri-nspanel does the same from 2.1.1.
fn keep_app_inactive(ns_window: &NSWindow) {
    if !ns_window.respondsToSelector(sel!(_setPreventsActivation:)) {
        warn!("This macOS cannot keep Klythi inactive on a panel's click");
        return;
    }
    // SAFETY: on the main thread, the window answers this selector, which
    // takes one BOOL and returns nothing.
    let _: () = unsafe { msg_send![ns_window, _setPreventsActivation: true] };
}

define_class!(
    // SAFETY: NSObject has no subclassing requirements; the class only
    // holds the app's handle.
    #[unsafe(super(NSObject))]
    #[name = "KlythiPastilleHover"]
    #[ivars = tauri::AppHandle]
    struct HoverWatcher;

    impl HoverWatcher {
        #[unsafe(method(mouseEntered:))]
        fn entered(&self, _event: &NSEvent) {
            self.tell(true);
        }

        #[unsafe(method(mouseExited:))]
        fn exited(&self, _event: &NSEvent) {
            self.tell(false);
        }
    }
);

impl HoverWatcher {
    fn tell(&self, inside: bool) {
        if let Err(e) = (PastilleHover { inside }).emit_to(self.ivars(), PASTILLE_LABEL) {
            debug!("Failed to emit PastilleHover: {e}");
        }
    }
}

/// Runs on the main thread: follows the cursor over the pastille even
/// though it is never the key window, which WebKit's own tracking needs.
fn watch_hover(app: &tauri::AppHandle, ns_window: &NSWindow) {
    let Some(view) = ns_window.contentView() else {
        warn!("The pastille has no view: it will not unfold under the cursor");
        return;
    };
    let watcher = HoverWatcher::alloc().set_ivars(app.clone());
    // SAFETY: `init` is NSObject's, the superclass of this class.
    let watcher: Retained<HoverWatcher> = unsafe { msg_send![super(watcher), init] };
    // SAFETY: the owner answers mouseEntered: and mouseExited:, and lives as
    // long as the app (kept below; the area does not hold it).
    let area = unsafe {
        NSTrackingArea::initWithRect_options_owner_userInfo(
            NSTrackingArea::alloc(),
            view.bounds(),
            NSTrackingAreaOptions::MouseEnteredAndExited
                | NSTrackingAreaOptions::ActiveAlways
                | NSTrackingAreaOptions::InVisibleRect,
            Some(&watcher),
            None,
        )
    };
    view.addTrackingArea(&area);
    std::mem::forget(watcher);
}

pub fn style_window(window: &tauri::WebviewWindow, style: WindowStyle) -> ApiResult<()> {
    if style == WindowStyle::Hud {
        // The HUD is an NSPanel made by `overlay::create_recording_overlay`.
        return Ok(());
    }
    let window = window.clone();
    let label = window.label().to_owned();
    window
        .clone()
        .run_on_main_thread(move || {
            if let Err(e) = dress(&window, style) {
                warn!("The {label} window could not be styled: {e}");
            }
        })
        .map_err(|e| failed("The main thread", e))
}

const PANEL_MASK: NSWindowStyleMask =
    NSWindowStyleMask::Borderless.union(NSWindowStyleMask::NonactivatingPanel);

/// Runs on the main thread.
fn dress(window: &tauri::WebviewWindow, style: WindowStyle) -> ApiResult<()> {
    let level = match style {
        WindowStyle::Hud => return Ok(()),
        // Never focused: a non-activating panel, as the Mac's `Pastille`.
        WindowStyle::Pastille => {
            let panel = window
                .to_panel::<PastillePanel>()
                .map_err(|e| failed("The pastille panel", e))?;
            panel.set_style_mask(PANEL_MASK);
            panel.set_hides_on_deactivate(false);
            // Over the menu bar, where the notch is, and over the floating
            // windows of the call apps.
            NSStatusWindowLevel
        }
        WindowStyle::Carnet => {
            let panel = window
                .to_panel::<CarnetPanel>()
                .map_err(|e| failed("The carnet panel", e))?;
            panel.set_style_mask(PANEL_MASK);
            panel.set_hides_on_deactivate(false);
            NSFloatingWindowLevel
        }
        WindowStyle::Panneau => NSPopUpMenuWindowLevel,
    };
    let pointer = window
        .ns_window()
        .map_err(|e| failed("The window has no handle", e))?;
    // SAFETY: on the main thread, `pointer` is this app's live NSWindow
    // (or the NSPanel it became), owned by Tauri for the window's life.
    let ns_window = unsafe { &*(pointer as *const NSWindow) };
    ns_window.setLevel(level);
    // Hidden from screen sharing, as on the Mac (`sharingType = .none`).
    if style.hidden_from_capture() {
        ns_window.setSharingType(NSWindowSharingType::None);
    }
    ns_window.setCollectionBehavior(
        NSWindowCollectionBehavior::CanJoinAllSpaces
            | NSWindowCollectionBehavior::FullScreenAuxiliary,
    );
    if matches!(style, WindowStyle::Pastille | WindowStyle::Carnet) {
        keep_app_inactive(ns_window);
    }
    if style == WindowStyle::Pastille {
        ns_window.setHasShadow(false);
        watch_hover(window.app_handle(), ns_window);
    }
    Ok(())
}

/* ---------- the notch ---------- */

/// How long `notch_width` waits for the main thread.
const NOTCH_WAIT: std::time::Duration = std::time::Duration::from_millis(500);

pub fn notch_width(app: &tauri::AppHandle, (w, h): (f64, f64)) -> Option<f64> {
    let (tx, rx) = std::sync::mpsc::channel();
    if let Err(e) = app.run_on_main_thread(move || {
        let _ = tx.send(read_notch(w, h));
    }) {
        warn!("The notch could not be read: {e}");
        return None;
    }
    rx.recv_timeout(NOTCH_WAIT).ok().flatten()
}

/// Runs on the main thread: the screen of that size, its notch between the
/// two areas left of it and right of it in the menu bar.
fn read_notch(w: f64, h: f64) -> Option<f64> {
    let mtm = MainThreadMarker::new()?;
    let screens = NSScreen::screens(mtm);
    let screen = screens.iter().find(|s| {
        let size = s.frame().size;
        (size.width - w).abs() < 1.0 && (size.height - h).abs() < 1.0
    })?;
    if screen.safeAreaInsets().top <= 0.0 {
        return None;
    }
    let width = screen.frame().size.width
        - screen.auxiliaryTopLeftArea().size.width
        - screen.auxiliaryTopRightArea().size.width;
    (width > 0.0).then_some(width)
}

pub fn show_with_keyboard(window: &tauri::WebviewWindow) -> ApiResult<()> {
    window
        .with_webview(|webview| {
            // SAFETY: Tauri calls this on the main thread with this window's
            // live NSWindow and WKWebView, an NSResponder.
            let (ns_window, view) = unsafe {
                (
                    &*(webview.ns_window() as *const NSWindow),
                    &*(webview.inner() as *const NSResponder),
                )
            };
            ns_window.orderFrontRegardless();
            ns_window.makeKeyWindow();
            ns_window.makeFirstResponder(Some(view));
        })
        .map_err(|e| failed("The window did not show", e))
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventSourceButtonState(state: i32, button: u32) -> bool;
}

pub fn primary_button_down() -> bool {
    /// `kCGEventSourceStateCombinedSessionState`.
    const SESSION: i32 = 0;
    /// `kCGMouseButtonLeft`: the main button, swapped or not.
    const LEFT: u32 = 0;
    // SAFETY: takes plain values and reads the session's input state.
    unsafe { CGEventSourceButtonState(SESSION, LEFT) }
}

/// No Store package on macOS: Klythi updates itself there (`api::updates`).
pub fn store_package() -> bool {
    false
}
