// Filled by workstreams R (pastille, carnet), D (HUD) and the orchestrator (main, panneau).

//! The app's windows and their labels. Each small window is created hidden at
//! startup and shown by Rust (the HUD by the dictation, the pastille by the
//! recording and the detection, the panneau by a click on the tray icon); the
//! commands below are for the interface's own buttons. Every small window is
//! styled by `platform::style_window`: no taskbar button, never takes focus
//! (but the carnet, which takes typing), hidden from screen capture as on the
//! Mac (`sharingType = .none`), the panneau excepted.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use log::{debug, warn};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, PhysicalPosition, Position, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};
use tauri_specta::Event;

use super::modes::AppRef;
use super::recording::{self, PastilleDock, PastilleEdge};
use super::{ApiError, ApiErrorCode, ApiResult};
use crate::meetings::MeetingManager;
use crate::platform::{self, WindowStyle};

pub const MAIN_LABEL: &str = "main";
/// Handy's overlay, kept as the dictation HUD.
pub const HUD_LABEL: &str = "recording_overlay";
pub const PASTILLE_LABEL: &str = "pastille";
pub const CARNET_LABEL: &str = "carnet";
pub const PANNEAU_LABEL: &str = "panneau";

/// The carnet, the pastille's panel of notes and markers, in logical
/// pixels: it opens against the pastille, on the side of the screen's middle.
pub const CARNET_SIZE: (u32, u32) = (372, 480);
/// Space between the pastille and its carnet.
const CARNET_GAP: f64 = 8.0;

/// A window of the app, serialized as its label.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub enum AppWindow {
    #[serde(rename = "main")]
    Main,
    #[serde(rename = "recording_overlay")]
    Hud,
    #[serde(rename = "pastille")]
    Pastille,
    #[serde(rename = "carnet")]
    Carnet,
    #[serde(rename = "panneau")]
    Panneau,
}

/// The screens of the main window.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum MainScreen {
    Dictations,
    Modes,
    Transcriptions,
    Meetings,
    Models,
    Settings,
}

/// Where the main window should go.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct MainRoute {
    pub screen: MainScreen,
    /// A project to open on that screen (the pastille's "Ouvrir").
    pub project_id: Option<String>,
}

/// Sent to the main window when another window or the tray asks it to show
/// a screen.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct NavigateTo {
    pub route: MainRoute,
}

/// Sent to the main window instead of closing it, the first time its close
/// would leave Klythi running: the window says so before it goes
/// (`close_main_window`).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct CloseExplanation {
    /// The tray (macOS menu bar, Windows notification area) holds Klythi's
    /// icon; otherwise the Dock (macOS) or the pastille of a recording.
    pub tray: bool,
}

/// True when closing the main window leaves Klythi running: always on
/// macOS (menu bar or Dock), elsewhere with a tray icon or a recording.
pub fn close_keeps_running(app: &AppHandle) -> bool {
    if cfg!(target_os = "macos") {
        return true;
    }
    tray_visible(app)
        || app
            .try_state::<Arc<MeetingManager>>()
            .is_some_and(|meetings| meetings.is_recording())
}

/// Klythi's icon shows in the tray (macOS menu bar, Windows notification
/// area).
pub fn tray_visible(app: &AppHandle) -> bool {
    crate::settings::get_settings(app).show_tray_icon
        && !app
            .try_state::<crate::CliArgs>()
            .is_some_and(|args| args.no_tray)
}

/// Closes the main window as its close button does, once the window has
/// said that Klythi keeps running: that is not said again.
#[tauri::command]
#[specta::specta]
pub fn close_main_window(app: AppHandle) -> ApiResult<()> {
    {
        let _write = crate::settings::write_lock();
        let mut settings = crate::settings::get_settings(&app);
        if !settings.klythi.close_explained {
            settings.klythi.close_explained = true;
            crate::settings::write_settings(&app, settings);
        }
    }
    let main = app
        .get_webview_window(MAIN_LABEL)
        .ok_or_else(|| ApiError::new(ApiErrorCode::Internal, "No main window"))?;
    main.close()
        .map_err(|e| ApiError::new(ApiErrorCode::Internal, e.to_string()))
}

/// The pastille's window before its page has measured itself. The page then
/// sets the size of what it draws (`set_pastille_size`): the window is
/// exactly that, so it never catches the clicks around it.
pub const PASTILLE_START_SIZE: (u32, u32) = (80, 140);
/// A drop with the cursor this close to the top of the screen (logical
/// pixels) docks the pastille on the top edge.
const TOP_ZONE: f64 = 48.0;
/// The tray panel (`VueMenu.largeur`; height as the page draws it at rest).
pub const PANNEAU_SIZE: (u32, u32) = (308, 434);
/// Space kept to a screen's edge (`Pastille.marge`).
const MARGIN: f64 = 6.0;
/// The pastille is put back in its place this often (a screen may change).
const PLACE_EVERY: Duration = Duration::from_secs(1);
/// A click on the tray icon right after the panneau closed (on that very
/// click) closes it, not opens it again.
const PANNEAU_REOPEN: Duration = Duration::from_millis(300);

/* ---------- placement, in physical pixels, y down ---------- */

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Rect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Rect {
    fn right(&self) -> f64 {
        self.x + self.w
    }
    fn bottom(&self) -> f64 {
        self.y + self.h
    }
    fn center(&self) -> (f64, f64) {
        (self.x + self.w / 2.0, self.y + self.h / 2.0)
    }
    fn contains(&self, (x, y): (f64, f64)) -> bool {
        x >= self.x && x < self.right() && y >= self.y && y < self.bottom()
    }
}

/// `x` for a width `w` centered on `mid`, kept in `zone`.
fn clamp_x(mid: f64, w: f64, zone: &Rect, margin: f64) -> f64 {
    let min = zone.x + margin;
    (mid - w / 2.0).clamp(min, (zone.right() - w - margin).max(min))
}

/// Where the pastille's window goes, against its edge with no margin: the
/// page draws the edge's rounded join. `work` leaves out the taskbar or the
/// menu bar, `full` is the whole screen. `centered_top`: on a Mac, the top
/// edge is the middle of the screen, over the menu bar, around the notch.
pub(crate) fn pastille_origin(
    dock: PastilleDock,
    work: Rect,
    full: Rect,
    (w, h): (f64, f64),
    centered_top: bool,
) -> (f64, f64) {
    let p = if dock.position.is_finite() {
        dock.position.clamp(0.0, 1.0)
    } else {
        0.0
    };
    match dock.edge {
        PastilleEdge::Left | PastilleEdge::Right => {
            let x = if dock.edge == PastilleEdge::Left {
                work.x
            } else {
                work.right() - w
            };
            let y = (work.y + p * work.h).clamp(work.y, (work.bottom() - h).max(work.y));
            (x, y)
        }
        PastilleEdge::Top if centered_top => (full.x + full.w / 2.0 - w / 2.0, full.y),
        PastilleEdge::Top => (clamp_x(work.x + p * work.w, w, &work, 0.0), work.y),
    }
}

/// Where a dropped pastille docks: on the top edge when the cursor is let
/// go near it, else on the nearer side, at the height its window was left.
pub(crate) fn dock_at(cursor: (f64, f64), frame: Rect, work: Rect, top_zone: f64) -> PastilleDock {
    let along = |v: f64, from: f64, size: f64| {
        if size > 0.0 {
            ((v - from) / size).clamp(0.0, 1.0)
        } else {
            0.0
        }
    };
    if cursor.1 < work.y + top_zone {
        return PastilleDock {
            edge: PastilleEdge::Top,
            position: along(frame.center().0, work.x, work.w),
        };
    }
    let edge = if frame.center().0 < work.x + work.w / 2.0 {
        PastilleEdge::Left
    } else {
        PastilleEdge::Right
    };
    PastilleDock {
        edge,
        position: along(frame.y, work.y, work.h),
    }
}

/// The carnet against the pastille, on the side of the screen's middle:
/// beside it on a side, under it on the top edge. `offset`: how far below
/// the window's top the pastille's body starts (the page draws the rounded
/// join above it).
pub(crate) fn carnet_origin(
    pastille: Rect,
    edge: PastilleEdge,
    zone: Rect,
    (w, h): (f64, f64),
    gap: f64,
    offset: f64,
) -> (f64, f64) {
    let max_y = (zone.bottom() - h).max(zone.y);
    match edge {
        PastilleEdge::Left => (
            pastille.right() + gap,
            (pastille.y + offset).clamp(zone.y, max_y),
        ),
        PastilleEdge::Right => (
            pastille.x - w - gap,
            (pastille.y + offset).clamp(zone.y, max_y),
        ),
        PastilleEdge::Top => (
            clamp_x(pastille.center().0, w, &zone, gap),
            (pastille.bottom() + gap).clamp(zone.y, max_y),
        ),
    }
}

/// The panneau against the tray icon: above it when the taskbar is at the
/// bottom, below it otherwise (`PanneauMenu.origine`).
pub(crate) fn panel_origin(icon: Rect, zone: Rect, (w, h): (f64, f64), margin: f64) -> (f64, f64) {
    let x = clamp_x(icon.x + icon.w / 2.0, w, &zone, margin);
    let above = icon.y.min(zone.bottom()) - h - margin;
    let y = if above >= zone.y + margin {
        above
    } else {
        icon.bottom().max(zone.y) + margin
    };
    (
        x,
        y.clamp(
            zone.y + margin,
            (zone.bottom() - h - margin).max(zone.y + margin),
        ),
    )
}

/// A screen: its work area (without the taskbar or the menu bar), the
/// whole screen, and its scale.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Screen {
    pub work: Rect,
    pub full: Rect,
    pub scale: f64,
}

/* ---------- the windows ---------- */

#[derive(Default)]
struct Shown {
    pastille: bool,
    carnet: bool,
    last_place: Option<Instant>,
    /// Where the pastille was dropped, for this session (`ecranAncre`).
    dropped_on: Option<Rect>,
    /// The size the pastille's page draws, in logical pixels.
    pastille_size: Option<(f64, f64)>,
    /// The drag that moves it now (`DRAGS`): until it ends, nothing else
    /// places the window.
    drag: Option<u64>,
    /// What the pastille's page was last told about its place.
    layout: Option<PastilleLayout>,
    /// The tray icon, from its last click.
    tray_icon: Option<Rect>,
    panneau_hidden_at: Option<Instant>,
}

static SHOWN: Mutex<Option<Shown>> = Mutex::new(None);

/// Never held across a window call: those may wait for the main thread.
fn shown() -> MutexGuard<'static, Option<Shown>> {
    SHOWN.lock().unwrap_or_else(|e| e.into_inner())
}

fn with_shown<T>(f: impl FnOnce(&mut Shown) -> T) -> T {
    f(shown().get_or_insert_with(Shown::default))
}

fn internal(context: &str, e: impl std::fmt::Display) -> ApiError {
    warn!("{context}: {e}");
    ApiError::new(ApiErrorCode::Internal, format!("{context}: {e}"))
}

fn screens(app: &AppHandle) -> Vec<Screen> {
    match app.available_monitors() {
        Ok(monitors) => monitors
            .iter()
            .map(|m| {
                let area = m.work_area();
                Screen {
                    work: Rect {
                        x: area.position.x as f64,
                        y: area.position.y as f64,
                        w: area.size.width as f64,
                        h: area.size.height as f64,
                    },
                    full: Rect {
                        x: m.position().x as f64,
                        y: m.position().y as f64,
                        w: m.size().width as f64,
                        h: m.size().height as f64,
                    },
                    scale: m.scale_factor(),
                }
            })
            .collect(),
        Err(e) => {
            warn!("The screens could not be listed: {e}");
            Vec::new()
        }
    }
}

/// The screen under a point, else the one under the cursor, else the first.
fn screen_at(app: &AppHandle, point: Option<(f64, f64)>) -> Option<Screen> {
    let all = screens(app);
    let cursor = app.cursor_position().ok().map(|p| (p.x, p.y));
    point
        .and_then(|p| all.iter().find(|s| s.work.contains(p)))
        .or_else(|| cursor.and_then(|p| all.iter().find(|s| s.work.contains(p))))
        .or(all.first())
        .copied()
}

/// The screen of the tray icon. The icon sits in the taskbar or the menu bar,
/// outside every work area, so the screen whose columns hold it comes next,
/// the nearest one in height when screens are stacked.
fn icon_screen(app: &AppHandle, icon: Option<Rect>) -> Option<Screen> {
    let Some(icon) = icon else {
        return screen_at(app, None);
    };
    let (x, y) = icon.center();
    let all = screens(app);
    all.iter()
        .find(|s| s.work.contains((x, y)))
        .or_else(|| {
            all.iter()
                .filter(|s| x >= s.work.x && x < s.work.right())
                .min_by(|a, b| distance_y(a.work, y).total_cmp(&distance_y(b.work, y)))
        })
        .copied()
        .or_else(|| screen_at(app, Some((x, y))))
}

/// How far `y` is from `zone` in height, 0 inside it.
fn distance_y(zone: Rect, y: f64) -> f64 {
    if y < zone.y {
        zone.y - y
    } else if y > zone.bottom() {
        y - zone.bottom()
    } else {
        0.0
    }
}

/// The small window `label`, created hidden the first time.
fn ensure(app: &AppHandle, label: &str) -> ApiResult<WebviewWindow> {
    if let Some(window) = app.get_webview_window(label) {
        return Ok(window);
    }
    let url = WebviewUrl::App(format!("index.html?fenetre={label}").into());
    let mut builder = WebviewWindowBuilder::new(app, label, url)
        .title("Klythi")
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .maximizable(false)
        .minimizable(false)
        // Hidden from screen capture, as on the Mac (`sharingType = .none`),
        // but the panneau, kept in screen shares and captures on purpose to
        // show a problem, though it lists the last dictations.
        .content_protected(label != PANNEAU_LABEL)
        // On a Mac, a click in a window that is not the key one is
        // otherwise swallowed: the pastille never becomes key, so without
        // this neither its rail (moving it) nor its buttons get the click.
        .accept_first_mouse(true)
        .visible(false);
    let style = match label {
        PASTILLE_LABEL => {
            builder = builder
                .inner_size(PASTILLE_START_SIZE.0 as f64, PASTILLE_START_SIZE.1 as f64)
                .resizable(false)
                .shadow(false)
                .focusable(false)
                .focused(false);
            WindowStyle::Pastille
        }
        CARNET_LABEL => {
            builder = builder
                .inner_size(CARNET_SIZE.0 as f64, CARNET_SIZE.1 as f64)
                .resizable(false)
                .shadow(false);
            WindowStyle::Carnet
        }
        PANNEAU_LABEL => {
            builder = builder
                .inner_size(PANNEAU_SIZE.0 as f64, PANNEAU_SIZE.1 as f64)
                .resizable(false)
                .shadow(false);
            WindowStyle::Panneau
        }
        other => {
            return Err(ApiError::new(
                ApiErrorCode::InvalidInput,
                format!("{other} is not a window klythi creates here"),
            ))
        }
    };
    if let Some(data) = crate::portable::data_dir() {
        builder = builder.data_directory(data.join("webview"));
    }
    let window = builder
        .build()
        .map_err(|e| internal(&format!("The {label} window could not open"), e))?;
    if let Err(e) = platform::style_window(&window, style) {
        if e.code == ApiErrorCode::Unsupported {
            debug!("The {label} window keeps Tauri's style: {e}");
        } else {
            warn!("The {label} window could not be styled: {e}");
        }
    }
    Ok(window)
}

fn move_to(window: &WebviewWindow, (x, y): (f64, f64)) {
    let target = PhysicalPosition::new(x.round() as i32, y.round() as i32);
    // Only a real move: the page reads its window's moves.
    if window.outer_position().ok() != Some(target) {
        if let Err(e) = window.set_position(target) {
            warn!("The {} window could not move: {e}", window.label());
        }
    }
}

fn hide(window: &WebviewWindow) {
    if let Err(e) = window.hide() {
        warn!("The {} window could not hide: {e}", window.label());
    }
}

fn dock(app: &AppHandle) -> PastilleDock {
    crate::settings::get_settings(app)
        .klythi
        .meeting
        .pastille_dock
}

/// The pastille's place on the screen, as its page draws it.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Type, Event)]
pub struct PastilleLayout {
    pub edge: PastilleEdge,
    /// On a Mac docked on top of a screen with a notch: the notch's width
    /// in logical pixels, which the page leaves empty in its middle.
    pub notch_width: Option<f64>,
}

/// The cursor came over the pastille or left it, to its window only. Sent on
/// a Mac, where WebKit sees the cursor pass in the key window alone.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct PastilleHover {
    pub inside: bool,
}

/// How far below the pastille window's top its body starts on a side: the
/// page draws the rounded join to the screen's edge above it.
const JOIN: f64 = 18.0;

/// On a Mac, the top edge is the middle of the screen, around the notch.
const CENTERED_TOP: bool = cfg!(target_os = "macos");

/// Tells the pastille's page where it sits, when that changed.
fn tell_layout(app: &AppHandle, dock: PastilleDock, screen: &Screen) {
    let notch_width = if dock.edge == PastilleEdge::Top && CENTERED_TOP {
        platform::notch_width(
            app,
            (screen.full.w / screen.scale, screen.full.h / screen.scale),
        )
    } else {
        None
    };
    let layout = PastilleLayout {
        edge: dock.edge,
        notch_width,
    };
    if with_shown(|s| s.layout.replace(layout)) != Some(layout) {
        if let Err(e) = layout.emit(app) {
            warn!("Failed to emit PastilleLayout: {e}");
        }
    }
}

/// Puts the pastille where it belongs. Returns its frame and its screen.
fn place_pastille(app: &AppHandle, window: &WebviewWindow) -> Option<(Rect, Screen)> {
    let dock = dock(app);
    let (dropped, size) = with_shown(|s| (s.dropped_on, s.pastille_size));
    let all = screens(app);
    let screen = dropped
        .and_then(|full| all.iter().find(|s| s.full == full).copied())
        .or_else(|| screen_at(app, None))?;
    tell_layout(app, dock, &screen);
    let (lw, lh) = size.unwrap_or((PASTILLE_START_SIZE.0 as f64, PASTILLE_START_SIZE.1 as f64));
    let wanted = LogicalSize::new(lw, lh).to_physical::<u32>(screen.scale);
    if window.inner_size().ok() != Some(wanted) {
        if let Err(e) = window.set_size(wanted) {
            warn!("The pastille could not take its size: {e}");
        }
    }
    let size = (wanted.width as f64, wanted.height as f64);
    let (x, y) = pastille_origin(dock, screen.work, screen.full, size, CENTERED_TOP);
    move_to(window, (x, y));
    Some((
        Rect {
            x,
            y,
            w: size.0,
            h: size.1,
        },
        screen,
    ))
}

/// The carnet against the pastille's body.
fn place_carnet(app: &AppHandle, carnet: &WebviewWindow) {
    let Some((pastille, screen)) = app
        .get_webview_window(PASTILLE_LABEL)
        .and_then(|p| Some((p.outer_position().ok()?, p.outer_size().ok()?)))
        .and_then(|(p, s)| {
            let frame = Rect {
                x: p.x as f64,
                y: p.y as f64,
                w: s.width as f64,
                h: s.height as f64,
            };
            Some((frame, screen_at(app, Some(frame.center()))?))
        })
    else {
        return;
    };
    let edge = dock(app).edge;
    let size = (
        CARNET_SIZE.0 as f64 * screen.scale,
        CARNET_SIZE.1 as f64 * screen.scale,
    );
    let offset = if edge == PastilleEdge::Top {
        0.0
    } else {
        JOIN * screen.scale
    };
    let origin = carnet_origin(
        pastille,
        edge,
        screen.work,
        size,
        CARNET_GAP * screen.scale,
        offset,
    );
    move_to(carnet, origin);
}

fn show_carnet(app: &AppHandle) -> ApiResult<()> {
    let carnet = ensure(app, CARNET_LABEL)?;
    place_carnet(app, &carnet);
    platform::show_with_keyboard(&carnet)?;
    with_shown(|s| s.carnet = true);
    Ok(())
}

fn hide_carnet(app: &AppHandle) {
    if let Some(carnet) = app.get_webview_window(CARNET_LABEL) {
        hide(&carnet);
    }
    with_shown(|s| s.carnet = false);
}

/// Called by the meeting watch, off the main thread, four times a second:
/// shows, places and hides the pastille and the carnet as their state says.
/// The pastille no longer follows the call's window (`_target`): it stays on
/// the edge where it was dropped.
pub(crate) fn sync_meeting_windows(
    app: &AppHandle,
    visible: bool,
    _target: Option<&AppRef>,
    carnet_open: bool,
) {
    let (was_shown, carnet_shown, place_due, dragging) = with_shown(|s| {
        (
            s.pastille,
            s.carnet,
            s.last_place.is_none_or(|at| at.elapsed() >= PLACE_EVERY),
            s.drag.is_some(),
        )
    });
    if !visible {
        if was_shown {
            if let Some(window) = app.get_webview_window(PASTILLE_LABEL) {
                hide(&window);
            }
            with_shown(|s| s.pastille = false);
        }
        if carnet_shown {
            hide_carnet(app);
        }
        return;
    }
    let window = match ensure(app, PASTILLE_LABEL) {
        Ok(window) => window,
        Err(e) => {
            warn!("No pastille: {e}");
            return;
        }
    };
    if (place_due || !was_shown) && !dragging {
        place_pastille(app, &window);
        with_shown(|s| s.last_place = Some(Instant::now()));
    }
    if !was_shown {
        // Never takes the focus: the call keeps the keyboard.
        if let Err(e) = window.show() {
            warn!("The pastille could not show: {e}");
        }
        with_shown(|s| s.pastille = true);
    }
    if carnet_shown && !carnet_open {
        hide_carnet(app);
    } else if carnet_open && !carnet_shown {
        if let Err(e) = show_carnet(app) {
            warn!("{e}");
        }
    } else if carnet_shown && place_due && !dragging {
        if let Some(carnet) = app.get_webview_window(CARNET_LABEL) {
            place_carnet(app, &carnet);
        }
    }
}

/// The pastille's page changed size: the window follows at once, still
/// against its edge, and the carnet with it.
fn replace_now(app: &AppHandle) {
    if with_shown(|s| s.drag.is_some() || !s.pastille) {
        return;
    }
    if let Some(window) = app.get_webview_window(PASTILLE_LABEL) {
        place_pastille(app, &window);
    }
    if with_shown(|s| s.carnet) {
        if let Some(carnet) = app.get_webview_window(CARNET_LABEL) {
            place_carnet(app, &carnet);
        }
    }
}

/// The tray icon was clicked: the panneau opens next to it, or closes.
pub(crate) fn toggle_panneau(app: &AppHandle, icon: Option<Rect>) {
    let (just_hidden, icon) = with_shown(|s| {
        if icon.is_some() {
            s.tray_icon = icon;
        }
        (
            s.panneau_hidden_at
                .is_some_and(|at| at.elapsed() < PANNEAU_REOPEN),
            s.tray_icon,
        )
    });
    if let Some(window) = app.get_webview_window(PANNEAU_LABEL) {
        if window.is_visible().unwrap_or(false) {
            hide_panneau(app);
            return;
        }
    }
    if just_hidden {
        return;
    }
    if let Err(e) = show_panneau(app, icon) {
        warn!("{e}");
    }
}

fn show_panneau(app: &AppHandle, icon: Option<Rect>) -> ApiResult<()> {
    let window = ensure(app, PANNEAU_LABEL)?;
    if let Some(screen) = icon_screen(app, icon) {
        let size = (
            PANNEAU_SIZE.0 as f64 * screen.scale,
            PANNEAU_SIZE.1 as f64 * screen.scale,
        );
        // Without the icon's place: the corner of the clock, bottom right.
        let icon = icon.unwrap_or(Rect {
            x: screen.work.right() - size.0 / 2.0,
            y: screen.work.bottom(),
            w: 0.0,
            h: 0.0,
        });
        move_to(
            &window,
            panel_origin(icon, screen.work, size, MARGIN * screen.scale),
        );
    }
    window
        .show()
        .map_err(|e| internal("The panneau could not show", e))?;
    if let Err(e) = window.set_focus() {
        warn!("The panneau did not take the focus: {e}");
    }
    Ok(())
}

fn hide_panneau(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(PANNEAU_LABEL) {
        hide(&window);
    }
    with_shown(|s| s.panneau_hidden_at = Some(Instant::now()));
}

fn show_main(app: &AppHandle) -> ApiResult<()> {
    let main = app
        .get_webview_window(MAIN_LABEL)
        .ok_or_else(|| ApiError::new(ApiErrorCode::Internal, "The main window is missing"))?;
    if let Err(e) = main.unminimize() {
        warn!("The main window could not unminimize: {e}");
    }
    main.show()
        .map_err(|e| internal("The main window could not show", e))?;
    if let Err(e) = main.set_focus() {
        warn!("The main window did not take the focus: {e}");
    }
    #[cfg(target_os = "macos")]
    if let Err(e) = app.set_activation_policy(tauri::ActivationPolicy::Regular) {
        warn!("Failed to set the activation policy to Regular: {e}");
    }
    Ok(())
}

/// Shows the main window in front and, with a route, emits `NavigateTo`.
/// Closes the panneau when it is open.
#[tauri::command]
#[specta::specta]
pub async fn open_main_window(app: AppHandle, route: Option<MainRoute>) -> ApiResult<()> {
    hide_panneau(&app);
    show_main(&app)?;
    if let Some(route) = route {
        if let Err(e) = (NavigateTo { route }).emit(&app) {
            warn!("Failed to emit NavigateTo: {e}");
        }
    }
    Ok(())
}

/// Shows a small window. `Carnet`: only while recording (`InvalidInput`
/// otherwise), and emits `PastilleState` (`notebook_open`). `Hud` and
/// `Pastille` are driven by Rust: `InvalidInput`. `Main`: as
/// `open_main_window(None)`.
#[tauri::command]
#[specta::specta]
pub async fn open_window(app: AppHandle, window: AppWindow) -> ApiResult<()> {
    match window {
        AppWindow::Main => open_main_window(app, None).await,
        AppWindow::Hud | AppWindow::Pastille => Err(ApiError::new(
            ApiErrorCode::InvalidInput,
            "This window is shown by klythi itself",
        )),
        AppWindow::Carnet => {
            recording::set_notebook_open(&app, true)?;
            show_carnet(&app)
        }
        AppWindow::Panneau => {
            let icon = with_shown(|s| s.tray_icon);
            show_panneau(&app, icon)
        }
    }
}

/// Hides a window (Esc in the carnet and the panneau). Hiding `Main` keeps
/// the app in the tray. Hiding the pastille while recording is
/// `InvalidInput`.
#[tauri::command]
#[specta::specta]
pub async fn close_window(app: AppHandle, window: AppWindow) -> ApiResult<()> {
    match window {
        AppWindow::Main => {
            if let Some(main) = app.get_webview_window(MAIN_LABEL) {
                hide(&main);
            }
            Ok(())
        }
        AppWindow::Hud => Err(ApiError::new(
            ApiErrorCode::InvalidInput,
            "The dictation HUD is shown and hidden by the dictation",
        )),
        AppWindow::Pastille => {
            let recording = app
                .try_state::<Arc<MeetingManager>>()
                .is_some_and(|m| m.is_recording());
            if recording {
                return Err(ApiError::new(
                    ApiErrorCode::InvalidInput,
                    "The pastille stays while recording",
                ));
            }
            // What it announced is put away; the watch then hides it.
            recording::dismiss_pastille(app)
        }
        AppWindow::Carnet => {
            hide_carnet(&app);
            recording::set_notebook_open(&app, false)
        }
        AppWindow::Panneau => {
            hide_panneau(&app);
            Ok(())
        }
    }
}

/// The pastille is pulled: its window follows the cursor until the button
/// is let go, then glides (`glide`: false under reduced motion) to the
/// nearest edge (`dock_at`), saved in `MeetingSettings::pastille_dock`.
/// Returns once it is there, or once another drag has taken it up.
/// Emits `PastilleLayout` and `KlythiSettingsChanged`.
#[tauri::command]
#[specta::specta]
pub async fn drag_pastille(app: AppHandle, glide: bool) -> ApiResult<()> {
    tauri::async_runtime::spawn_blocking(move || drag(&app, glide))
        .await
        .map_err(|e| internal("The pastille's drag stopped", e))?
}

/// How often a dragged pastille joins the cursor.
const DRAG_TICK: Duration = Duration::from_millis(8);
/// How long it takes to reach its edge once let go.
const GLIDE: Duration = Duration::from_millis(220);
/// Numbers the drags: the last one holds the pastille.
static DRAGS: AtomicU64 = AtomicU64::new(0);

/// How many of a screen's physical pixels make a unit of the desktop, the
/// one plane that all the screens share: points on a Mac, where each screen
/// has its own pixels, and pixels elsewhere.
fn desk_unit(scale: f64) -> f64 {
    if cfg!(target_os = "macos") {
        scale
    } else {
        1.0
    }
}

fn on_desk(rect: Rect, scale: f64) -> Rect {
    let unit = desk_unit(scale);
    Rect {
        x: rect.x / unit,
        y: rect.y / unit,
        w: rect.w / unit,
        h: rect.h / unit,
    }
}

fn desk_cursor(app: &AppHandle) -> ApiResult<(f64, f64)> {
    let cursor = app
        .cursor_position()
        .map_err(|e| internal("The cursor could not be read", e))?;
    // tao gives a Mac's cursor in the pixels of the primary screen.
    let unit = app
        .primary_monitor()
        .ok()
        .flatten()
        .map_or(1.0, |m| desk_unit(m.scale_factor()));
    Ok((cursor.x / unit, cursor.y / unit))
}

/// Eased way from `from` to `to`, `t` from 0 to 1: fast, then settling.
fn glide_at(from: (f64, f64), to: (f64, f64), t: f64) -> (f64, f64) {
    let k = 1.0 - (1.0 - t.clamp(0.0, 1.0)).powi(3);
    (from.0 + (to.0 - from.0) * k, from.1 + (to.1 - from.1) * k)
}

/// The pastille's window under the cursor, on the desktop.
struct Dragged<'a> {
    window: &'a WebviewWindow,
    at: (f64, f64),
    /// The page's size, in logical pixels, once it was given to the window.
    drawn: Option<(f64, f64)>,
    size: (f64, f64),
}

impl Dragged<'_> {
    fn move_to(&mut self, to: (f64, f64)) {
        if to == self.at {
            return;
        }
        let position: Position = if cfg!(target_os = "macos") {
            LogicalPosition::new(to.0, to.1).into()
        } else {
            PhysicalPosition::new(to.0.round() as i32, to.1.round() as i32).into()
        };
        if let Err(e) = self.window.set_position(position) {
            warn!("The pastille could not follow the cursor: {e}");
        }
        self.at = to;
    }

    /// The page may change while it moves (a marker, its other edge).
    fn take_page_size(&mut self) {
        let page = with_shown(|s| s.pastille_size);
        let Some((w, h)) = page.filter(|_| page != self.drawn) else {
            return;
        };
        self.drawn = page;
        let scale = self.window.scale_factor().unwrap_or(1.0);
        let unit = scale / desk_unit(scale);
        let size = (w * unit, h * unit);
        if size == self.size {
            return;
        }
        if let Err(e) = self.window.set_size(LogicalSize::new(w, h)) {
            warn!("The pastille could not take its size: {e}");
        }
        self.size = size;
        // A Mac's window grows from its bottom: placed again at once.
        let at = std::mem::replace(&mut self.at, (f64::NAN, f64::NAN));
        self.move_to(at);
    }
}

fn drag(app: &AppHandle, glide: bool) -> ApiResult<()> {
    let drag = DRAGS.fetch_add(1, Ordering::Relaxed) + 1;
    with_shown(|s| s.drag = Some(drag));
    let result = follow_cursor(app, drag, glide);
    let mine = with_shown(|s| {
        let mine = s.drag == Some(drag);
        if mine {
            s.drag = None;
            s.last_place = None;
        }
        mine
    });
    if mine {
        replace_now(app);
    }
    result
}

fn follow_cursor(app: &AppHandle, drag: u64, glide: bool) -> ApiResult<()> {
    let taken_up = || with_shown(|s| s.drag != Some(drag));
    let window = app
        .get_webview_window(PASTILLE_LABEL)
        .ok_or_else(|| ApiError::new(ApiErrorCode::Internal, "No pastille to drag"))?;
    let frame = {
        let position = window
            .outer_position()
            .map_err(|e| internal("The pastille's place could not be read", e))?;
        let size = window
            .outer_size()
            .map_err(|e| internal("The pastille's size could not be read", e))?;
        let scale = window
            .scale_factor()
            .map_err(|e| internal("The pastille's scale could not be read", e))?;
        on_desk(
            Rect {
                x: position.x as f64,
                y: position.y as f64,
                w: size.width as f64,
                h: size.height as f64,
            },
            scale,
        )
    };
    let mut cursor = desk_cursor(app)?;
    let held = (cursor.0 - frame.x, cursor.1 - frame.y);
    let mut pastille = Dragged {
        window: &window,
        at: (frame.x, frame.y),
        drawn: with_shown(|s| s.pastille_size),
        size: (frame.w, frame.h),
    };
    while platform::primary_button_down() {
        if taken_up() {
            return Ok(());
        }
        cursor = desk_cursor(app)?;
        pastille.take_page_size();
        pastille.move_to((cursor.0 - held.0, cursor.1 - held.1));
        std::thread::sleep(DRAG_TICK);
    }

    // Let go: the menu bar is outside the work area, a drop on it is on its
    // screen.
    let all = screens(app);
    let screen = all
        .iter()
        .find(|s| on_desk(s.full, s.scale).contains(cursor))
        .or(all.first())
        .copied()
        .ok_or_else(|| ApiError::new(ApiErrorCode::Internal, "No screen"))?;
    let (work, full) = (
        on_desk(screen.work, screen.scale),
        on_desk(screen.full, screen.scale),
    );
    let frame = Rect {
        x: pastille.at.0,
        y: pastille.at.1,
        w: pastille.size.0,
        h: pastille.size.1,
    };
    let zone = TOP_ZONE * screen.scale / desk_unit(screen.scale);
    let dock = dock_at(cursor, frame, work, zone);
    recording::update_meeting_settings(app, |meeting| meeting.pastille_dock = dock);
    with_shown(|s| s.dropped_on = Some(screen.full));
    tell_layout(app, dock, &screen);

    let (from, began) = (pastille.at, Instant::now());
    loop {
        if taken_up() {
            return Ok(());
        }
        let t = if glide {
            began.elapsed().as_secs_f64() / GLIDE.as_secs_f64()
        } else {
            1.0
        };
        pastille.take_page_size();
        let to = pastille_origin(dock, work, full, pastille.size, CENTERED_TOP);
        pastille.move_to(glide_at(from, to, t));
        if t >= 1.0 {
            return Ok(());
        }
        std::thread::sleep(DRAG_TICK);
    }
}

/// The size of what the pastille's page draws, in logical pixels: the
/// window takes it, against its edge.
#[tauri::command]
#[specta::specta]
pub async fn set_pastille_size(app: AppHandle, width: f64, height: f64) -> ApiResult<()> {
    if !(width.is_finite() && height.is_finite()) || width < 1.0 || height < 1.0 {
        return Err(ApiError::new(
            ApiErrorCode::InvalidInput,
            "The pastille's size must be positive",
        ));
    }
    let size = (width.min(1200.0), height.min(1200.0));
    if with_shown(|s| s.pastille_size.replace(size)) != Some(size) {
        replace_now(&app);
    }
    Ok(())
}

/// Where the pastille sits, for its page (then `PastilleLayout` events).
#[tauri::command]
#[specta::specta]
pub fn get_pastille_layout(app: AppHandle) -> ApiResult<PastilleLayout> {
    Ok(with_shown(|s| s.layout).unwrap_or(PastilleLayout {
        edge: dock(&app).edge,
        notch_width: None,
    }))
}

#[tauri::command]
#[specta::specta]
pub fn quit_app(app: AppHandle) -> ApiResult<()> {
    if let Some(meetings) = app.try_state::<Arc<MeetingManager>>() {
        meetings.close();
    }
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const ZONE: Rect = Rect {
        x: 0.0,
        y: 0.0,
        w: 1440.0,
        h: 875.0,
    };
    fn rect(x: f64, y: f64, w: f64, h: f64) -> Rect {
        Rect { x, y, w, h }
    }

    // The Mac's cases (`Pastille.verifier`), y counted from the top here.
    const FULL: Rect = Rect {
        x: 0.0,
        y: -25.0,
        w: 1440.0,
        h: 900.0,
    };

    fn dock(edge: PastilleEdge, position: f64) -> PastilleDock {
        PastilleDock { edge, position }
    }

    #[test]
    fn the_pastille_sits_against_its_edge() {
        let size = (56.0, 120.0);
        assert_eq!(
            pastille_origin(dock(PastilleEdge::Right, 0.0), ZONE, FULL, size, false),
            (1384.0, 0.0)
        );
        assert_eq!(
            pastille_origin(dock(PastilleEdge::Left, 0.5), ZONE, FULL, size, false),
            (0.0, 437.5)
        );
        // Never past the bottom, whatever the kept position.
        assert_eq!(
            pastille_origin(dock(PastilleEdge::Right, 1.0), ZONE, FULL, size, false).1,
            755.0
        );
        assert_eq!(
            pastille_origin(dock(PastilleEdge::Left, f64::NAN), ZONE, FULL, size, false),
            (0.0, 0.0)
        );
        // Top: where it was dropped on Windows, the middle of the whole
        // screen (over the menu bar) on a Mac.
        let wide = (300.0, 58.0);
        assert_eq!(
            pastille_origin(dock(PastilleEdge::Top, 0.25), ZONE, FULL, wide, false),
            (210.0, 0.0)
        );
        assert_eq!(
            pastille_origin(dock(PastilleEdge::Top, 0.0), ZONE, FULL, wide, false).0,
            0.0
        );
        assert_eq!(
            pastille_origin(dock(PastilleEdge::Top, 0.25), ZONE, FULL, wide, true),
            (570.0, -25.0)
        );
    }

    #[test]
    fn a_dropped_pastille_docks_on_the_nearest_edge() {
        let frame = rect(300.0, 200.0, 56.0, 120.0);
        assert_eq!(
            dock_at((320.0, 260.0), frame, ZONE, 48.0),
            dock(PastilleEdge::Left, 200.0 / 875.0)
        );
        let right = rect(1000.0, 437.5, 56.0, 120.0);
        assert_eq!(
            dock_at((1020.0, 500.0), right, ZONE, 48.0),
            dock(PastilleEdge::Right, 0.5)
        );
        // Let go near the top: on the top edge, where its middle was.
        assert_eq!(
            dock_at((380.0, 20.0), rect(312.0, 0.0, 96.0, 120.0), ZONE, 48.0),
            dock(PastilleEdge::Top, 0.25)
        );
        // On a Mac's menu bar, above the work area: on top too.
        assert_eq!(
            dock_at((720.0, -10.0), rect(672.0, -20.0, 96.0, 58.0), ZONE, 48.0).edge,
            PastilleEdge::Top
        );
        // Kept positions put it back where it was dropped.
        for d in [
            dock(PastilleEdge::Left, 0.25),
            dock(PastilleEdge::Right, 0.5),
        ] {
            let size = (56.0, 120.0);
            let (x, y) = pastille_origin(d, ZONE, FULL, size, false);
            let frame = rect(x, y, size.0, size.1);
            assert_eq!(dock_at(frame.center(), frame, ZONE, 48.0), d);
        }
    }

    #[test]
    fn a_dropped_pastille_glides_to_its_edge() {
        let (from, to) = ((100.0, 200.0), (0.0, 260.0));
        assert_eq!(glide_at(from, to, 0.0), from);
        assert_eq!(glide_at(from, to, 1.0), to);
        assert_eq!(glide_at(from, to, 3.0), to, "a late tick stops there");
        let (x, _) = glide_at(from, to, 0.5);
        assert!(x < 50.0, "more than half the way at half the time: {x}");
    }

    #[test]
    fn the_carnet_opens_against_the_pastille_and_the_panneau_by_the_tray() {
        let size = (372.0, 480.0);
        let right = rect(1384.0, 200.0, 56.0, 156.0);
        assert_eq!(
            carnet_origin(right, PastilleEdge::Right, ZONE, size, 8.0, 18.0),
            (1004.0, 218.0)
        );
        let left = rect(0.0, 200.0, 56.0, 156.0);
        assert_eq!(
            carnet_origin(left, PastilleEdge::Left, ZONE, size, 8.0, 18.0),
            (64.0, 218.0)
        );
        // Low on the screen: raised to fit.
        let low = rect(0.0, 700.0, 56.0, 156.0);
        assert_eq!(
            carnet_origin(low, PastilleEdge::Left, ZONE, size, 8.0, 18.0).1,
            395.0
        );
        // On top: under it, centered, kept on the screen.
        let top = rect(570.0, 0.0, 300.0, 58.0);
        assert_eq!(
            carnet_origin(top, PastilleEdge::Top, ZONE, size, 8.0, 0.0),
            (534.0, 66.0)
        );
        let corner = rect(0.0, 0.0, 100.0, 58.0);
        assert_eq!(
            carnet_origin(corner, PastilleEdge::Top, ZONE, size, 8.0, 0.0).0,
            8.0
        );
        // Taskbar at the bottom: above the icon; at the top: below.
        let zone = rect(0.0, 0.0, 1920.0, 1040.0);
        let icon = rect(1700.0, 1048.0, 24.0, 24.0);
        assert_eq!(
            panel_origin(icon, zone, (308.0, 434.0), 6.0),
            (1558.0, 600.0)
        );
        let zone_top = rect(0.0, 40.0, 1920.0, 1040.0);
        let icon_top = rect(1900.0, 8.0, 24.0, 24.0);
        assert_eq!(
            panel_origin(icon_top, zone_top, (308.0, 434.0), 6.0),
            (1606.0, 46.0)
        );
    }

    #[test]
    fn a_window_reaches_the_interface_as_its_label() {
        assert_eq!(serde_json::to_value(AppWindow::Hud).unwrap(), HUD_LABEL);
        assert_eq!(
            serde_json::to_value(AppWindow::Carnet).unwrap(),
            CARNET_LABEL
        );
    }
}
