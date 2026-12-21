//! Windows reliable paste.
//!
//! Publishes the transcript as a *delayed-render* clipboard format
//! (`SetClipboardData(CF_UNICODETEXT, NULL)`) owned by a hidden message-only
//! window. Windows sends the owner `WM_RENDERFORMAT` when a consumer actually
//! requests the data — that message is the read receipt. The previous
//! clipboard contents (snapshotted with full format fidelity) are restored
//! once receipts go quiet (see `paste_tx::evaluate`), as long as our window
//! still owns the clipboard, so we never clobber a newer user copy.
//!
//! Threading: clipboard ownership and delayed rendering are per-thread and
//! need a message pump, so the whole transaction lives on a dedicated worker
//! thread. The calling (paste) thread only has the main one send the paste
//! chord once the worker signals the transcript is published, then returns; the wait, guarded
//! restore and auto-submit all finish on the worker.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc::Sender, Arc, Mutex, MutexGuard, Once, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use log::{error, info, warn};
use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::{
    SetLastError, ERROR_SUCCESS, HANDLE, HGLOBAL, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM,
};

use super::{
    evaluate, send_chord, tied_to_its_program, worth_saving, NotPasted, Request, TxState,
    WaitDecision,
};
use crate::clipboard::{send_return_key, with_enigo};
use windows::Win32::Foundation::GlobalFree;
use windows::Win32::Graphics::Gdi::{
    CopyEnhMetaFileW, DeleteEnhMetaFile, DeleteObject, HENHMETAFILE, HGDIOBJ,
};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, EnumClipboardFormats, GetClipboardData,
    GetClipboardFormatNameW, GetClipboardOwner, OpenClipboard, RegisterClipboardFormatW,
    SetClipboardData,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Memory::{
    GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE,
};
use windows::Win32::System::Ole::{
    CF_BITMAP, CF_DSPBITMAP, CF_DSPENHMETAFILE, CF_DSPMETAFILEPICT, CF_DSPTEXT, CF_ENHMETAFILE,
    CF_GDIOBJFIRST, CF_GDIOBJLAST, CF_HDROP, CF_METAFILEPICT, CF_OWNERDISPLAY, CF_PALETTE,
    CF_PRIVATEFIRST, CF_PRIVATELAST, CF_UNICODETEXT, CLIPBOARD_FORMAT,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CopyImage, CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW,
    GetWindowLongPtrW, KillTimer, PostQuitMessage, RegisterClassW, SetTimer, SetWindowLongPtrW,
    GDI_IMAGE_TYPE, GWLP_USERDATA, HWND_MESSAGE, IMAGE_FLAGS, MSG, WINDOW_EX_STYLE, WINDOW_STYLE,
    WM_DESTROYCLIPBOARD, WM_RENDERALLFORMATS, WM_RENDERFORMAT, WM_TIMER, WNDCLASSW,
};

const CLASS_NAME: PCWSTR = w!("KlythiPasteTxWindow");
const TIMER_ID: usize = 1;
const TIMER_INTERVAL_MS: u32 = 25;
/// Skip clipboard formats larger than this when snapshotting.
const MAX_FORMAT_BYTES: usize = 64 * 1024 * 1024;

const IMAGE_BITMAP_TYPE: GDI_IMAGE_TYPE = GDI_IMAGE_TYPE(0);
const LR_CREATEDIBSECTION_FLAG: IMAGE_FLAGS = IMAGE_FLAGS(0x2000);

/// The first of the formats programs register by name.
const FIRST_NAMED_FORMAT: u32 = 0xC000;

/// Another program holds the clipboard open for a moment (a clipboard
/// history reads each change): how often and how long to ask again.
const OPEN_TRIES: u32 = 15;
const OPEN_RETRY: Duration = Duration::from_millis(20);

/// What was on the clipboard.
#[derive(Default)]
struct Snapshot {
    /// The formats kept in global memory, in the order they were offered.
    formats: Vec<(u32, Vec<u8>)>,
    /// Our copies of its bitmap and of its metafile, as raw handles, given
    /// back to the clipboard or freed with the snapshot.
    bitmap: Option<usize>,
    metafile: Option<usize>,
}

impl Drop for Snapshot {
    fn drop(&mut self) {
        // SAFETY: handles of copies made by `snapshot_clipboard`, taken out
        // of here once the clipboard owns them.
        unsafe {
            if let Some(raw) = self.bitmap.take() {
                let _ = DeleteObject(HGDIOBJ(raw as *mut _));
            }
            if let Some(raw) = self.metafile.take() {
                let _ = DeleteEnhMetaFile(Some(HENHMETAFILE(raw as *mut _)));
            }
        }
    }
}

pub(super) struct WinTxShared {
    state: Mutex<TxState>,
    text: String,
    snapshot: Mutex<Snapshot>,
    /// The window that owns the clipboard, as a raw handle.
    owner: Mutex<usize>,
    /// Sends the auto-submit key; taken by the one that sends it.
    submit: Mutex<Option<Box<dyn FnOnce() + Send>>>,
    /// ClipboardHandling::CopyToClipboard — settle by leaving the transcript
    /// on the clipboard as plain text instead of restoring the snapshot.
    keep_transcript: bool,
    /// Someone started to settle this transaction: nobody else does.
    claimed: AtomicBool,
    /// It is settled: its window can go.
    settled: AtomicBool,
}

/// The value, even if a thread panicked while it held the lock.
fn hold<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The transaction currently holding the clipboard, if any. A new
/// transaction settles it before snapshotting (see `flush_pending`).
static PENDING: Mutex<Option<Arc<WinTxShared>>> = Mutex::new(None);

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// Opens the clipboard, asking again while another program holds it.
///
/// # Safety
/// `owner` must be a live window of this thread, or none. The caller closes
/// the clipboard.
unsafe fn open_clipboard(owner: Option<HWND>) -> Result<(), String> {
    let mut tries = 1;
    loop {
        match OpenClipboard(owner) {
            Ok(()) => return Ok(()),
            Err(e) if tries >= OPEN_TRIES => return Err(format!("OpenClipboard failed: {e}")),
            Err(_) => {
                tries += 1;
                thread::sleep(OPEN_RETRY);
            }
        }
    }
}

/// # Safety
/// `hwnd` must be a window of this module's class: its `GWLP_USERDATA` is
/// null or the `Arc<WinTxShared>` pointer `pump_thread` stored there.
unsafe fn shared_ptr(hwnd: HWND) -> *const WinTxShared {
    GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *const WinTxShared
}

/// Sends the auto-submit key, once, if the target read the transcript.
fn submit_if_read(shared: &WinTxShared) {
    if !hold(&shared.state).may_submit() {
        return;
    }
    let submit = hold(&shared.submit).take();
    if let Some(submit) = submit {
        submit();
    }
}

/// Renders the promised transcript into the clipboard, which must already be
/// open: the system opens it on our behalf for WM_RENDERFORMAT; every other
/// caller has to wrap this in OpenClipboard/CloseClipboard itself.
///
/// # Safety
/// The clipboard must be open by this thread; the global memory allocated
/// here is written within its size and handed to the clipboard, or freed.
unsafe fn render_text(shared: &WinTxShared) {
    let wide_text: Vec<u16> = shared
        .text
        .encode_utf16()
        .chain(std::iter::once(0))
        .collect();
    let Ok(hg) = GlobalAlloc(GMEM_MOVEABLE, wide_text.len() * 2) else {
        return;
    };
    let ptr = GlobalLock(hg) as *mut u16;
    if ptr.is_null() {
        let _ = GlobalFree(Some(hg));
        return;
    }
    std::ptr::copy_nonoverlapping(wide_text.as_ptr(), ptr, wide_text.len());
    let _ = GlobalUnlock(hg);
    if SetClipboardData(CF_UNICODETEXT.0 as u32, Some(HANDLE(hg.0))).is_err() {
        let _ = GlobalFree(Some(hg));
    }
}

/// The window procedure of this module's class.
///
/// # Safety
/// Called by Windows only, for windows of the class `ensure_window_class`
/// registers, on the thread that created them: `shared_ptr` then holds a
/// live `WinTxShared` until `destroy_window_and_shared`.
unsafe extern "system" fn paste_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let shared = shared_ptr(hwnd);
    match msg {
        WM_RENDERFORMAT => {
            if !shared.is_null() {
                let shared = &*shared;
                if let Ok(mut st) = shared.state.lock() {
                    st.record_receipt(Instant::now());
                }
                if wparam.0 as u32 == CF_UNICODETEXT.0 as u32 {
                    render_text(shared);
                }
            }
            LRESULT(0)
        }
        WM_RENDERALLFORMATS => {
            // Sent when the window is destroyed while an unrendered promise is
            // still on the clipboard — not a consumer read, so no receipt.
            // Unlike WM_RENDERFORMAT the system does not open the clipboard on
            // our behalf here: open it and confirm we still own it first.
            if !shared.is_null() {
                let shared = &*shared;
                if OpenClipboard(Some(hwnd)).is_ok() {
                    if GetClipboardOwner()
                        .map(|owner| owner == hwnd)
                        .unwrap_or(false)
                    {
                        render_text(shared);
                    }
                    let _ = CloseClipboard();
                }
            }
            LRESULT(0)
        }
        WM_DESTROYCLIPBOARD => {
            if !shared.is_null() {
                if let Ok(mut st) = (&*shared).state.lock() {
                    st.ownership_lost = true;
                }
            }
            LRESULT(0)
        }
        WM_TIMER => {
            if !shared.is_null() {
                on_timer(&*shared);
            }
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

fn ensure_window_class(hinstance: HINSTANCE) {
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        let wc = WNDCLASSW {
            lpfnWndProc: Some(paste_wnd_proc),
            hInstance: hinstance,
            lpszClassName: CLASS_NAME,
            ..Default::default()
        };
        // SAFETY: `wc` lives across the call and names a static class name
        // and a window procedure with the right signature.
        unsafe {
            RegisterClassW(&wc);
        }
    });
}

/// If a previous transaction is still holding the clipboard, settle it now so
/// the snapshot below captures the user's original clipboard content.
fn flush_pending() {
    let previous = hold(&PENDING).take();
    let Some(previous) = previous else {
        return;
    };
    hold(&previous.state).cancelled = true;
    if !settle(&previous) {
        // Its own worker is at it: a few milliseconds.
        let started = Instant::now();
        while !previous.settled.load(Ordering::Acquire) && started.elapsed() < RESTORE_WAIT {
            thread::sleep(Duration::from_millis(5));
        }
    }
}

/// How long a new paste waits for the one before to give the clipboard back.
const RESTORE_WAIT: Duration = Duration::from_secs(1);

/// Ends a transaction, once: sends the auto-submit key it owes, then gives
/// the clipboard back if it is still ours. Returns `false` when another
/// thread is ending it.
fn settle(shared: &WinTxShared) -> bool {
    if shared.claimed.swap(true, Ordering::AcqRel) {
        return false;
    }
    submit_if_read(shared);
    // SAFETY: `shared` is a live transaction, and the clipboard is not open
    // on this thread: neither the timer nor `flush_pending` runs inside a
    // clipboard call.
    if let Err(e) = unsafe { give_back(shared) } {
        warn!("[reliable-paste] previous clipboard not restored: {e}");
    }
    shared.settled.store(true, Ordering::Release);
    true
}

/// Settle-time clipboard handling: if we still own the clipboard, restore the
/// snapshot, or — for ClipboardHandling::CopyToClipboard — replace the
/// concealed promise with plain transcript text, so clipboard history and
/// managers record it and it survives this transaction's window going away.
///
/// # Safety
/// The clipboard must not be open by this thread: it is opened and closed
/// here.
unsafe fn give_back(shared: &WinTxShared) -> Result<(), String> {
    open_clipboard(None)?;
    // Asked while it is open: nobody can take it any more.
    let owner = GetClipboardOwner().map_or(0, |owner| owner.0 as usize);
    let still_ours = owner != 0 && owner == *hold(&shared.owner);
    if still_ours && !hold(&shared.state).ownership_lost {
        let _ = EmptyClipboard();
        if shared.keep_transcript {
            render_text(shared);
            info!("[reliable-paste] left transcript on clipboard as plain text");
        } else {
            put_back(&mut hold(&shared.snapshot));
            info!("[reliable-paste] restored previous clipboard");
        }
    } else {
        info!("[reliable-paste] clipboard changed externally; leaving it untouched");
    }
    let _ = CloseClipboard();
    Ok(())
}

/// Puts the snapshot on the clipboard, which must be open and empty.
///
/// # Safety
/// The clipboard must be open by this thread. Each global memory block is
/// written within the size it was allocated with, and the clipboard takes
/// ownership of a handle only when it accepts it.
unsafe fn put_back(snapshot: &mut Snapshot) {
    for (format, data) in &snapshot.formats {
        let Ok(hg) = GlobalAlloc(GMEM_MOVEABLE, data.len()) else {
            continue;
        };
        let ptr = GlobalLock(hg) as *mut u8;
        if ptr.is_null() {
            let _ = GlobalFree(Some(hg));
            continue;
        }
        std::ptr::copy_nonoverlapping(data.as_ptr(), ptr, data.len());
        let _ = GlobalUnlock(hg);
        if SetClipboardData(*format, Some(HANDLE(hg.0))).is_err() {
            let _ = GlobalFree(Some(hg));
        }
    }
    for (format, slot) in [
        (CF_BITMAP, &mut snapshot.bitmap),
        (CF_ENHMETAFILE, &mut snapshot.metafile),
    ] {
        if let Some(raw) = *slot {
            // Refused, it stays in the snapshot, which frees it.
            if SetClipboardData(format.0 as u32, Some(HANDLE(raw as *mut _))).is_ok() {
                *slot = None;
            }
        }
    }
}

/// Whether a format's handle is something else than global memory, or means
/// nothing without the program that copied: it can't be copied byte by byte.
/// The two that matter, the bitmap and the metafile, are copied apart;
/// Windows makes a `CF_METAFILEPICT` from the metafile.
fn not_plain_memory(format: u32) -> bool {
    let is = |f: CLIPBOARD_FORMAT| format == u32::from(f.0);
    let within = |first: windows::Win32::System::Ole::CLIPBOARD_FORMAT, last: CLIPBOARD_FORMAT| {
        (u32::from(first.0)..=u32::from(last.0)).contains(&format)
    };
    [
        CF_METAFILEPICT,
        CF_PALETTE,
        CF_OWNERDISPLAY,
        CF_DSPTEXT,
        CF_DSPBITMAP,
        CF_DSPMETAFILEPICT,
        CF_DSPENHMETAFILE,
    ]
    .into_iter()
    .any(is)
        || within(CF_PRIVATEFIRST, CF_PRIVATELAST)
        || within(CF_GDIOBJFIRST, CF_GDIOBJLAST)
}

/// The name of a format a program registered; empty for the others.
fn format_name(format: u32) -> String {
    if format < FIRST_NAMED_FORMAT {
        return String::new();
    }
    let mut name = [0u16; 256];
    // SAFETY: writes at most `name.len()` characters into `name`.
    let length = unsafe { GetClipboardFormatNameW(format, &mut name) };
    String::from_utf16_lossy(&name[..usize::try_from(length).unwrap_or(0)])
}

/// Copies what the clipboard holds.
///
/// # Safety
/// `hwnd` must be a live window of this thread. Each handle is read within
/// `GlobalSize` bytes while locked, and the clipboard is closed on return.
unsafe fn snapshot_clipboard(hwnd: HWND) -> Result<Snapshot, String> {
    open_clipboard(Some(hwnd))?;
    let started = Instant::now();
    let mut snapshot = Snapshot::default();
    let mut left_out = 0;
    let mut format = 0u32;
    loop {
        format = EnumClipboardFormats(format);
        if format == 0 {
            break;
        }
        let essential = [CF_UNICODETEXT, CF_HDROP]
            .iter()
            .any(|f| u32::from(f.0) == format);
        if not_plain_memory(format)
            || tied_to_its_program(&format_name(format))
            || !worth_saving(essential, started.elapsed())
        {
            left_out += 1;
            continue;
        }
        let Ok(handle) = GetClipboardData(format) else {
            continue;
        };
        // GDI objects, not global memory: duplicate them instead.
        if format == u32::from(CF_BITMAP.0) {
            snapshot.bitmap = CopyImage(handle, IMAGE_BITMAP_TYPE, 0, 0, LR_CREATEDIBSECTION_FLAG)
                .ok()
                .map(|copy| copy.0 as usize);
            continue;
        }
        if format == u32::from(CF_ENHMETAFILE.0) {
            let copy = CopyEnhMetaFileW(HENHMETAFILE(handle.0), PCWSTR::null());
            snapshot.metafile = (!copy.is_invalid()).then_some(copy.0 as usize);
            continue;
        }
        let hg = HGLOBAL(handle.0);
        let size = GlobalSize(hg);
        if size == 0 || size > MAX_FORMAT_BYTES {
            left_out += 1;
            continue;
        }
        let ptr = GlobalLock(hg) as *const u8;
        if ptr.is_null() {
            continue;
        }
        let data = std::slice::from_raw_parts(ptr, size).to_vec();
        let _ = GlobalUnlock(hg);
        snapshot.formats.push((format, data));
    }
    let _ = CloseClipboard();
    info!(
        "[reliable-paste] saved the clipboard in {:?}: {} formats, {left_out} left out",
        started.elapsed(),
        snapshot.formats.len()
    );
    Ok(snapshot)
}

/// Publishes the transcript as a delayed-render promise plus clipboard
/// history / cloud / monitoring opt-out markers (the same formats Chrome uses
/// for Incognito copies).
///
/// # Safety
/// `hwnd` must be a live window of this thread, the owner the system will
/// ask to render the promise (`paste_wnd_proc`).
unsafe fn publish(hwnd: HWND) -> Result<(), String> {
    open_clipboard(Some(hwnd))?;
    let published = publish_formats();
    let closed = CloseClipboard();
    published?;
    closed.map_err(|e| format!("CloseClipboard failed: {e}"))
}

/// Everything `publish` does while the clipboard is open, split out so
/// `publish` closes the clipboard on every path — bailing out while holding it
/// open (and possibly already emptied) would strand the clipboard and leave
/// the legacy fallback snapshotting nothing.
///
/// # Safety
/// The clipboard must be open by this thread (`publish`).
unsafe fn publish_formats() -> Result<(), String> {
    EmptyClipboard().map_err(|e| format!("EmptyClipboard failed: {e}"))?;

    for (name, value) in [
        ("ExcludeClipboardContentFromMonitorProcessing", 1u32),
        ("CanIncludeInClipboardHistory", 0u32),
        ("CanUploadToCloudClipboard", 0u32),
    ] {
        let name_wide = wide(name);
        let format = RegisterClipboardFormatW(PCWSTR(name_wide.as_ptr()));
        if format == 0 {
            continue;
        }
        if let Ok(hg) = GlobalAlloc(GMEM_MOVEABLE, std::mem::size_of::<u32>()) {
            let ptr = GlobalLock(hg) as *mut u32;
            if !ptr.is_null() {
                *ptr = value;
                let _ = GlobalUnlock(hg);
                if SetClipboardData(format, Some(HANDLE(hg.0))).is_err() {
                    let _ = GlobalFree(Some(hg));
                }
            } else {
                let _ = GlobalFree(Some(hg));
            }
        }
    }

    // NULL handle = delayed rendering: we are only asked for the data (via
    // WM_RENDERFORMAT) when a consumer actually reads it. SetClipboardData
    // returns the handle it was given, so for delayed rendering success is
    // also NULL and the windows crate reports it as an Err carrying
    // GetLastError(). Only a nonzero thread error is a real failure, and the
    // thread error must be cleared first so a stale value from an earlier
    // call can't masquerade as one.
    SetLastError(ERROR_SUCCESS);
    if let Err(e) = SetClipboardData(CF_UNICODETEXT.0 as u32, None) {
        if e.code().is_err() {
            return Err(format!("SetClipboardData failed: {e}"));
        }
    }
    Ok(())
}

fn on_timer(shared: &WinTxShared) {
    // While a newer paste settles this one, the window stays: it owns the
    // clipboard until then, and answers the messages that come of it.
    if !shared.claimed.load(Ordering::Acquire) {
        let outcome = {
            let mut st = hold(&shared.state);
            match evaluate(&st, Instant::now()) {
                WaitDecision::KeepWaiting => return,
                WaitDecision::Finish => {
                    st.cancelled = true;
                    st.outcome()
                }
            }
        };
        info!("[reliable-paste] settling: {outcome}");
        settle(shared);
    }
    if !shared.settled.load(Ordering::Acquire) {
        return;
    }

    let mut slot = hold(&PENDING);
    if slot
        .as_ref()
        .is_some_and(|pending| std::ptr::eq(Arc::as_ptr(pending), shared))
    {
        *slot = None;
    }
    drop(slot);

    // SAFETY: ends this thread's message loop; no argument but an exit code.
    unsafe {
        PostQuitMessage(0);
    }
}

/// # Safety
/// `hwnd` must be a window of this module's class whose `GWLP_USERDATA`
/// holds the pointer of an `Arc::into_raw`, released here exactly once.
unsafe fn destroy_window_and_shared(hwnd: HWND) {
    let ptr = shared_ptr(hwnd);
    let _ = DestroyWindow(hwnd);
    if !ptr.is_null() {
        drop(Arc::from_raw(ptr));
    }
}

fn pump_thread(shared: Arc<WinTxShared>, ready: Sender<Result<(), String>>) {
    // SAFETY: the window, its user data and the message loop all live and
    // die on this thread; the `Arc` given to the window is taken back once,
    // by `destroy_window_and_shared`, after the loop ends.
    unsafe {
        // Settle any previous transaction first so the snapshot captures the
        // user's original clipboard, not the previous transcript.
        flush_pending();

        let hinstance = match GetModuleHandleW(PCWSTR::null()) {
            Ok(hmodule) => HINSTANCE(hmodule.0),
            Err(e) => {
                let _ = ready.send(Err(format!("GetModuleHandle failed: {e}")));
                return;
            }
        };
        ensure_window_class(hinstance);

        let hwnd = match CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            CLASS_NAME,
            w!("KlythiPasteTx"),
            WINDOW_STYLE::default(),
            0,
            0,
            0,
            0,
            Some(HWND_MESSAGE),
            None,
            Some(hinstance),
            None,
        ) {
            Ok(hwnd) => hwnd,
            Err(e) => {
                let _ = ready.send(Err(format!("CreateWindowEx failed: {e}")));
                return;
            }
        };
        SetWindowLongPtrW(
            hwnd,
            GWLP_USERDATA,
            Arc::into_raw(shared.clone()) as *const _ as isize,
        );

        *hold(&shared.owner) = hwnd.0 as usize;
        let published = snapshot_clipboard(hwnd).and_then(|snapshot| {
            *hold(&shared.snapshot) = snapshot;
            publish(hwnd).inspect_err(|_| {
                // publish may have emptied the clipboard before failing;
                // put the snapshot back so the legacy fallback's own
                // snapshot captures the user's clipboard, not an empty one.
                if let Err(e) = give_back(&shared) {
                    warn!("[reliable-paste] previous clipboard not restored: {e}");
                }
            })
        });
        if let Err(e) = published {
            destroy_window_and_shared(hwnd);
            let _ = ready.send(Err(e));
            return;
        }
        hold(&shared.state).published_at = Instant::now();
        *hold(&PENDING) = Some(shared.clone());
        let _ = SetTimer(Some(hwnd), TIMER_ID, TIMER_INTERVAL_MS, None);
        let _ = ready.send(Ok(()));

        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = DispatchMessageW(&msg);
        }

        let _ = KillTimer(Some(hwnd), TIMER_ID);
        destroy_window_and_shared(hwnd);
    }
}

/// Saves the clipboard and promises `text` in its place. The worker gives
/// the clipboard back by itself.
fn begin(
    text: String,
    keep_transcript: bool,
    delay_after: Duration,
    submit: Option<Box<dyn FnOnce() + Send>>,
) -> Result<Arc<WinTxShared>, String> {
    let shared = Arc::new(WinTxShared {
        state: Mutex::new(TxState::new(delay_after)),
        text,
        snapshot: Mutex::new(Snapshot::default()),
        owner: Mutex::new(0),
        submit: Mutex::new(submit),
        keep_transcript,
        claimed: AtomicBool::new(false),
        settled: AtomicBool::new(false),
    });

    let (ready_tx, ready_rx) = std::sync::mpsc::channel();
    let shared_for_pump = shared.clone();
    thread::Builder::new()
        .name("paste-clipboard".into())
        .spawn(move || pump_thread(shared_for_pump, ready_tx))
        .map_err(|e| format!("no paste worker: {e}"))?;

    // Wait until the transcript is actually published (or the worker reports
    // why it could not) before injecting the chord.
    match ready_rx.recv() {
        Ok(published) => published?,
        Err(_) => return Err("reliable paste worker died before publishing".to_string()),
    }
    info!("[reliable-paste] published transcript (delayed render)");
    Ok(shared)
}

pub(super) fn run(app_handle: &tauri::AppHandle, request: Request) -> Result<(), NotPasted> {
    let Request {
        text,
        paste_method,
        submit,
        keep_transcript,
        delay_before,
        delay_after,
    } = request;
    let submit = submit.map(|key| -> Box<dyn FnOnce() + Send> {
        let app = app_handle.clone();
        Box::new(move || {
            if let Err(e) = with_enigo(&app, move |enigo| send_return_key(enigo, key)) {
                warn!("[reliable-paste] auto-submit failed: {e}");
            }
        })
    });
    let shared =
        begin(text, keep_transcript, delay_after, submit).map_err(NotPasted::NotStarted)?;

    thread::sleep(delay_before);
    let for_chord = shared.clone();
    let sent = with_enigo(app_handle, move |enigo| {
        // Mark injection *before* sending: enigo holds the chord for ~100ms
        // and a fast target may legitimately read while it is still held.
        hold(&for_chord.state).begin_injection()?;
        send_chord(enigo, &paste_method)
    });
    match sent {
        Ok(()) => {
            info!("[reliable-paste] paste chord sent ({paste_method:?})");
            Ok(())
        }
        Err(e) => {
            // Keep the transaction alive: the worker restores the clipboard
            // after the short failed-injection timeout.
            hold(&shared.state).injection_failed = true;
            error!("[reliable-paste] failed to send paste chord: {e}");
            Err(NotPasted::KeysNotSent(e))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The tests share the machine's clipboard.
    static CLIPBOARD: Mutex<()> = Mutex::new(());

    fn named(name: &str) -> u32 {
        let name = wide(name);
        // SAFETY: `name` ends with a zero and lives across the call.
        unsafe { RegisterClipboardFormatW(PCWSTR(name.as_ptr())) }
    }

    fn utf16(text: &str) -> Vec<u8> {
        wide(text).iter().flat_map(|c| c.to_le_bytes()).collect()
    }

    /// The bytes `CF_HDROP` holds for one file.
    fn one_file(path: &str) -> Vec<u8> {
        // DROPFILES: offset of the names, a point, two flags (wide names).
        let mut bytes = Vec::new();
        for field in [20u32, 0, 0, 0, 1] {
            bytes.extend(field.to_le_bytes());
        }
        bytes.extend(utf16(path));
        bytes.extend([0, 0]);
        bytes
    }

    fn copy(formats: Vec<(u32, Vec<u8>)>) {
        let mut copied = Snapshot {
            formats,
            ..Snapshot::default()
        };
        // SAFETY: the clipboard is opened and closed here.
        unsafe {
            open_clipboard(None).unwrap();
            EmptyClipboard().unwrap();
            put_back(&mut copied);
            CloseClipboard().unwrap();
        }
    }

    fn read(format: u32) -> Option<Vec<u8>> {
        // SAFETY: the clipboard is opened and closed here, and the memory is
        // read within its size while locked.
        unsafe {
            open_clipboard(None).unwrap();
            let bytes = GetClipboardData(format).ok().map(|handle| {
                let hg = HGLOBAL(handle.0);
                let ptr = GlobalLock(hg) as *const u8;
                let bytes = std::slice::from_raw_parts(ptr, GlobalSize(hg)).to_vec();
                let _ = GlobalUnlock(hg);
                bytes
            });
            CloseClipboard().unwrap();
            bytes
        }
    }

    fn starts_with(format: u32, expected: &[u8]) -> bool {
        // The memory may be rounded up.
        read(format).is_some_and(|bytes| bytes.starts_with(expected))
    }

    fn wait_settled(shared: &WinTxShared) {
        let started = Instant::now();
        while !shared.settled.load(Ordering::Acquire) {
            assert!(started.elapsed() < Duration::from_secs(20), "not settled");
            thread::sleep(Duration::from_millis(10));
        }
    }

    fn text() -> u32 {
        u32::from(CF_UNICODETEXT.0)
    }

    #[test]
    fn copied_files_and_formatted_text_come_back_whole() {
        let _one = hold(&CLIPBOARD);
        let html = named("HTML Format");
        for copied in [
            vec![(u32::from(CF_HDROP.0), one_file(r"C:\exemple\un.txt"))],
            vec![(text(), utf16("gras")), (html, b"<b>gras</b>".to_vec())],
        ] {
            copy(copied.clone());
            let shared = begin("la dictée".into(), false, Duration::ZERO, None).unwrap();
            // The clipboard history is told to leave the transcript out.
            assert!(starts_with(named("CanIncludeInClipboardHistory"), &[0; 4]));
            assert!(starts_with(named("CanUploadToCloudClipboard"), &[0; 4]));
            assert!(read(named("ExcludeClipboardContentFromMonitorProcessing")).is_some());

            hold(&shared.state).begin_injection().unwrap();
            assert!(starts_with(text(), &utf16("la dictée")));
            wait_settled(&shared);
            assert!(hold(&shared.state).may_submit());
            for (format, bytes) in &copied {
                assert!(starts_with(*format, bytes), "format {format} is lost");
            }
            assert!(read(named("CanIncludeInClipboardHistory")).is_none());
        }
    }

    #[test]
    fn a_copy_made_meanwhile_wins() {
        let _one = hold(&CLIPBOARD);
        copy(vec![(text(), utf16("avant"))]);
        let shared = begin("la dictée".into(), false, Duration::ZERO, None).unwrap();
        hold(&shared.state).begin_injection().unwrap();
        copy(vec![(text(), utf16("copié entre-temps"))]);
        wait_settled(&shared);
        assert!(starts_with(text(), &utf16("copié entre-temps")));
    }

    #[test]
    fn two_pastes_in_a_row_give_back_the_first_clipboard() {
        let _one = hold(&CLIPBOARD);
        copy(vec![(text(), utf16("avant"))]);
        let submitted = Arc::new(AtomicBool::new(false));
        let submit = {
            let submitted = submitted.clone();
            Box::new(move || submitted.store(true, Ordering::Release))
        };
        let first = begin("une".into(), false, Duration::ZERO, Some(submit)).unwrap();
        hold(&first.state).begin_injection().unwrap();
        assert!(starts_with(text(), &utf16("une")));
        let second = begin("deux".into(), false, Duration::ZERO, None).unwrap();
        assert!(first.settled.load(Ordering::Acquire));
        assert!(submitted.load(Ordering::Acquire));
        hold(&second.state).begin_injection().unwrap();
        assert!(starts_with(text(), &utf16("deux")));
        wait_settled(&second);
        assert!(starts_with(text(), &utf16("avant")));
    }

    #[test]
    fn the_transcript_can_be_left_on_the_clipboard() {
        let _one = hold(&CLIPBOARD);
        copy(vec![(text(), utf16("avant"))]);
        let shared = begin("la dictée".into(), true, Duration::ZERO, None).unwrap();
        hold(&shared.state).begin_injection().unwrap();
        assert!(starts_with(text(), &utf16("la dictée")));
        wait_settled(&shared);
        assert!(starts_with(text(), &utf16("la dictée")));
        assert!(read(named("CanIncludeInClipboardHistory")).is_none());
    }
}
