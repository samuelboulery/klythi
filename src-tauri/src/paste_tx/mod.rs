//! Receipt-sequenced clipboard paste ("reliable paste"): how a paste goes
//! through the clipboard on macOS and Windows, unless it is turned off in the
//! debug page.
//!
//! What the user had copied comes back whole (files, formatted text, images),
//! and the transcript is marked so that clipboard histories leave it out.
//!
//! The legacy clipboard paste (`clipboard::paste_via_clipboard`) does neither,
//! and restores the previous text after a fixed delay. The paste keystroke is only
//! *enqueued* at that point — the target application reads the clipboard
//! whenever its event loop gets to it, so any fixed delay can lose the race
//! and the user gets their old clipboard pasted back (#502).
//!
//! This module instead publishes the transcript as a *lazy promise* and waits
//! for the operating system to tell us that a consumer actually read the
//! clipboard — a "receipt" — before restoring:
//!
//! - Windows: delayed rendering (`SetClipboardData(CF_UNICODETEXT, NULL)`),
//!   the owner window receives `WM_RENDERFORMAT` on read.
//! - macOS: `declareTypes:owner:` with an owner object, the pasteboard calls
//!   `pasteboard:provideDataForType:` on read.
//!
//! Two rules make the receipt trustworthy:
//!
//! 1. Only receipts observed *after* the paste chord was injected count. A
//!    read before that is an eager third party (clipboard manager, antivirus)
//!    reacting to the clipboard change itself.
//! 2. Restoration only happens while we still own the clipboard
//!    (sequence number / changeCount unchanged, no ownership-lost event). If
//!    the user copied something else in the meantime, their action wins.
//!
//! The restore is additionally gated on a short quiet period after the *last*
//! receipt, because some applications read the clipboard several times per
//! paste (Chromium probes, then reads). A bounded timeout caps how long the
//! transcript may occupy the clipboard; the failure mode is always "the
//! transcript stays on the clipboard a bit longer", never "stale content gets
//! pasted".
//!
//! A promise is kept once: when a third party read it before the chord, the
//! target's own read is never reported. Such a paste counts as read, and the
//! clipboard is restored `EARLY_READ_WAIT` after the chord.

// The shared transaction state is compiled on all platforms (for the unit
// tests), but only the macOS/Windows platform modules consume all of it.
#![cfg_attr(not(any(target_os = "macos", target_os = "windows")), allow(dead_code))]

use std::time::{Duration, Instant};

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "windows")]
mod windows;

#[cfg(target_os = "macos")]
use macos as platform;
#[cfg(target_os = "windows")]
use windows as platform;

/// How long after the *last* observed read the transcript stays on the
/// clipboard before restoring. Covers applications that read the clipboard
/// several times per paste (e.g. Chromium probe-then-read).
/// The user's "delay after paste" makes it longer, never shorter.
pub(crate) const QUIET_PERIOD: Duration = Duration::from_millis(200);

/// How long after the chord the clipboard is restored when the target's read
/// can't be seen (a third party had the transcript rendered before).
pub(crate) const EARLY_READ_WAIT: Duration = Duration::from_secs(1);

/// Upper bound on how long the transcript may occupy the clipboard before we
/// restore regardless of receipts. Long enough that a realistically loaded
/// target always gets to read first; short enough that a lost keystroke does
/// not strand the transcript on the clipboard for long.
pub(crate) const RESTORE_TIMEOUT: Duration = Duration::from_secs(8);

/// When the chord could not be injected at all, no legitimate receipt can
/// arrive, so restore quickly instead of waiting out the full timeout.
pub(crate) const FAILED_INJECTION_TIMEOUT: Duration = Duration::from_millis(500);

/// How long saving the previous clipboard may take: the app that holds it
/// writes some formats out only when asked, one by one. Past it, only the
/// `essential` ones are still asked for.
const SNAPSHOT_BUDGET: Duration = Duration::from_millis(1500);

/// Whether to save one more format of the previous clipboard, `elapsed`
/// after the first. `essential`: the plain text and the files.
pub(crate) fn worth_saving(essential: bool, elapsed: Duration) -> bool {
    essential || elapsed < SNAPSHOT_BUDGET
}

/// Windows formats of OLE that are left out of a snapshot: they describe a
/// link to the program that copied, which a copy of their bytes doesn't
/// restore, and asking Office for some of them can hang.
#[cfg(any(target_os = "windows", test))]
pub(crate) fn tied_to_its_program(format_name: &str) -> bool {
    [
        "DataObject",
        "Ole Private Data",
        "Link Source",
        "Link Source Descriptor",
        "ObjectLink",
        "OwnerLink",
        "Native",
        "Embed Source",
    ]
    .iter()
    .any(|name| name.eq_ignore_ascii_case(format_name))
}

/// One paste to make.
pub(crate) struct Request {
    pub text: String,
    pub paste_method: crate::settings::PasteMethod,
    /// The key to send once the target read the transcript, if any.
    pub submit: Option<crate::settings::AutoSubmitKey>,
    /// Leave the transcript on the clipboard as plain text instead of
    /// restoring what was there (`ClipboardHandling::CopyToClipboard`).
    pub keep_transcript: bool,
    /// Between the transcript being on the clipboard and the chord.
    pub delay_before: Duration,
    /// The least time the transcript stays after its last read.
    pub delay_after: Duration,
    /// The app to paste into, by process, when macOS only lets klythi control
    /// apps chosen one by one: keys sent to the whole Mac are dropped then.
    #[cfg(target_os = "macos")]
    pub chosen_app: Option<i32>,
}

/// Why nothing was pasted.
#[derive(Debug)]
pub(crate) enum NotPasted {
    /// The clipboard is as it was: another way of pasting can be tried.
    NotStarted(String),
    /// The paste keys could not be sent, or a chosen app read nothing. The
    /// clipboard is being restored.
    KeysNotSent(String),
}

/// Shared, cross-thread record of one paste transaction.
#[derive(Debug)]
pub(crate) struct TxState {
    /// When the transcript was published to the clipboard.
    pub published_at: Instant,
    /// When the paste chord was injected. Only receipts *after* this count as
    /// evidence the target read the transcript — earlier reads are eager third
    /// parties reacting to the clipboard change itself.
    pub injected_at: Option<Instant>,
    /// The chord could not be sent; short-circuit the wait.
    pub injection_failed: bool,
    /// How long after the last read to restore.
    pub quiet: Duration,
    /// Times at which a consumer requested the clipboard data.
    pub receipts: Vec<Instant>,
    /// Someone else took clipboard ownership (user copied elsewhere, ...).
    pub ownership_lost: bool,
    /// Being settled, by its own wait or by a newer paste (see flush logic
    /// in the platform modules).
    pub cancelled: bool,
    /// First post-injection receipt has been logged.
    pub logged_receipt: bool,
}

impl TxState {
    pub fn new(delay_after: Duration) -> Self {
        Self {
            published_at: Instant::now(),
            injected_at: None,
            injection_failed: false,
            quiet: QUIET_PERIOD.max(delay_after),
            receipts: Vec::new(),
            ownership_lost: false,
            cancelled: false,
            logged_receipt: false,
        }
    }

    /// Notes that the chord is about to be sent. Refused once the clipboard
    /// was given back (the main thread was busy that long): the chord would
    /// paste what the user had copied.
    pub fn begin_injection(&mut self) -> Result<(), String> {
        if self.cancelled {
            return Err("the paste keys came too late".to_string());
        }
        self.injected_at = Some(Instant::now());
        Ok(())
    }

    /// Records a read receipt, logging the first one that counts as evidence.
    pub fn record_receipt(&mut self, at: Instant) {
        self.receipts.push(at);
        if !self.logged_receipt {
            if let Some(injected) = self.injected_at {
                if at >= injected {
                    self.logged_receipt = true;
                    log::info!(
                        "[reliable-paste] clipboard read {}ms after chord",
                        at.duration_since(injected).as_millis()
                    );
                }
            }
        }
    }

    pub fn last_receipt_after_injection(&self) -> Option<Instant> {
        let injected = self.injected_at?;
        self.receipts.iter().copied().rev().find(|t| *t >= injected)
    }

    pub fn any_receipt_after_injection(&self) -> bool {
        self.last_receipt_after_injection().is_some()
    }

    /// The transcript was read before the chord, and the chord was sent: no
    /// receipt can come any more.
    fn read_early(&self) -> bool {
        !self.receipts.is_empty()
            && self.injected_at.is_some()
            && !self.injection_failed
            && !self.any_receipt_after_injection()
    }

    /// Whether to press the auto-submit key. Not after a paste nothing shows
    /// the target read: it could submit stale content.
    pub fn may_submit(&self) -> bool {
        self.any_receipt_after_injection() || self.read_early()
    }

    /// Why the wait ended, for the log.
    pub fn outcome(&self) -> &'static str {
        if self.ownership_lost {
            "clipboard ownership lost"
        } else if self.any_receipt_after_injection() {
            "reads went quiet"
        } else if self.injection_failed {
            "chord injection failed, restoring quickly"
        } else if self.read_early() {
            "read before the chord, restoring after a delay"
        } else {
            "no read within timeout, restoring anyway"
        }
    }
}

pub(crate) enum WaitDecision {
    KeepWaiting,
    /// Stop waiting; settle the transaction (auto-submit + guarded restore).
    Finish,
}

/// Pure decision: given the current transaction state, keep waiting for the
/// target to read, or finish now. Both platform event loops call this.
pub(crate) fn evaluate(state: &TxState, now: Instant) -> WaitDecision {
    if state.ownership_lost || state.cancelled {
        return WaitDecision::Finish;
    }
    if let Some(last) = state.last_receipt_after_injection() {
        if now.duration_since(last) >= state.quiet {
            return WaitDecision::Finish;
        }
    } else if let Some(injected) = state.injected_at.filter(|_| state.read_early()) {
        if now.duration_since(injected) >= EARLY_READ_WAIT.max(state.quiet) {
            return WaitDecision::Finish;
        }
    }
    let deadline = if state.injection_failed {
        FAILED_INJECTION_TIMEOUT
    } else {
        RESTORE_TIMEOUT
    };
    if now.duration_since(state.published_at) >= deadline {
        return WaitDecision::Finish;
    }
    WaitDecision::KeepWaiting
}

/// Modifier hold for the receipt-sequenced chord, kept at parity with the
/// legacy path (100ms) for the beta: that hold was added in #165 because real
/// users' systems dropped chords released too quickly, and the beta should
/// validate the receipt mechanism without changing a second variable.
///
/// Once receipts are proven in the field this becomes a safe tuning knob — a
/// chord the target never recognizes produces no receipt and is logged ("no
/// read within timeout") rather than failing silently, so a shorter hold
/// (measured working at 10ms on a fast machine, cutting visible latency from
/// ~110ms to ~20ms) can be tried as its own experiment later.
const CHORD_HOLD_MS: u64 = 100;

/// Sends the platform paste chord for the configured method.
pub(crate) fn send_chord(
    enigo: &mut enigo::Enigo,
    paste_method: &crate::settings::PasteMethod,
) -> Result<(), String> {
    use crate::settings::PasteMethod;
    match paste_method {
        PasteMethod::CtrlV => crate::input::send_paste_ctrl_v(enigo, CHORD_HOLD_MS),
        PasteMethod::CtrlShiftV => crate::input::send_paste_ctrl_shift_v(enigo, CHORD_HOLD_MS),
        PasteMethod::ShiftInsert => crate::input::send_paste_shift_insert(enigo, CHORD_HOLD_MS),
        other => Err(format!(
            "Invalid paste method for clipboard paste: {:?}",
            other
        )),
    }
}

/// Attempts the receipt-sequenced paste, from a worker thread. On `Ok`, the
/// transcript is on the clipboard and the chord was sent; the guarded restore
/// (plus auto-submit) finishes asynchronously.
#[cfg(any(target_os = "macos", target_os = "windows"))]
pub(crate) fn try_reliable_paste(
    app_handle: &tauri::AppHandle,
    request: Request,
) -> Result<(), NotPasted> {
    platform::run(app_handle, request)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn state_after_publish(published_ago: Duration) -> TxState {
        let mut s = TxState::new(Duration::ZERO);
        s.published_at = Instant::now() - published_ago;
        s
    }

    #[test]
    fn keeps_waiting_without_receipt_within_timeout() {
        let s = state_after_publish(Duration::from_millis(100));
        assert!(matches!(
            evaluate(&s, Instant::now()),
            WaitDecision::KeepWaiting
        ));
    }

    #[test]
    fn finishes_after_quiet_period_once_read() {
        let mut s = state_after_publish(Duration::from_millis(300));
        s.injected_at = Some(Instant::now() - Duration::from_millis(250));
        s.receipts.push(Instant::now() - QUIET_PERIOD);
        assert!(matches!(evaluate(&s, Instant::now()), WaitDecision::Finish));
    }

    #[test]
    fn waits_through_quiet_period_after_recent_read() {
        let mut s = state_after_publish(Duration::from_millis(300));
        s.injected_at = Some(Instant::now() - Duration::from_millis(100));
        s.receipts.push(Instant::now() - Duration::from_millis(50));
        assert!(matches!(
            evaluate(&s, Instant::now()),
            WaitDecision::KeepWaiting
        ));
    }

    #[test]
    fn pre_injection_receipt_does_not_count() {
        let mut s = state_after_publish(Duration::from_millis(300));
        s.receipts.push(Instant::now() - Duration::from_millis(200));
        s.injected_at = Some(Instant::now() - Duration::from_millis(100));
        assert!(!s.any_receipt_after_injection());
        assert!(matches!(
            evaluate(&s, Instant::now()),
            WaitDecision::KeepWaiting
        ));
    }

    #[test]
    fn finishes_on_timeout_without_receipt() {
        let s = state_after_publish(RESTORE_TIMEOUT);
        assert!(matches!(evaluate(&s, Instant::now()), WaitDecision::Finish));
    }

    #[test]
    fn failed_injection_uses_short_timeout() {
        let mut s = state_after_publish(FAILED_INJECTION_TIMEOUT);
        s.injection_failed = true;
        assert!(matches!(evaluate(&s, Instant::now()), WaitDecision::Finish));
    }

    #[test]
    fn ownership_loss_finishes_immediately() {
        let mut s = state_after_publish(Duration::from_millis(10));
        s.ownership_lost = true;
        assert!(matches!(evaluate(&s, Instant::now()), WaitDecision::Finish));
    }

    #[test]
    fn a_transcript_read_before_the_chord_is_not_waited_for_in_vain() {
        let now = Instant::now();
        let mut s = state_after_publish(Duration::from_secs(2));
        s.receipts.push(now - Duration::from_millis(1500));
        // The chord is not sent yet: nothing to conclude.
        assert!(!s.may_submit());
        assert!(matches!(evaluate(&s, now), WaitDecision::KeepWaiting));

        s.injected_at = Some(now - EARLY_READ_WAIT);
        assert!(s.may_submit());
        assert!(matches!(evaluate(&s, now), WaitDecision::Finish));
        s.injected_at = Some(now - EARLY_READ_WAIT / 2);
        assert!(matches!(evaluate(&s, now), WaitDecision::KeepWaiting));

        s.injection_failed = true;
        assert!(!s.may_submit());
    }

    #[test]
    fn the_delay_after_paste_only_lengthens_the_wait() {
        assert_eq!(TxState::new(Duration::from_millis(60)).quiet, QUIET_PERIOD);
        let long = Duration::from_secs(3);
        let mut s = TxState::new(long);
        let now = Instant::now();
        s.published_at = now - Duration::from_secs(4);
        s.injected_at = Some(now - Duration::from_secs(4));
        s.receipts.push(now - Duration::from_secs(2));
        assert!(matches!(evaluate(&s, now), WaitDecision::KeepWaiting));
        assert!(matches!(
            evaluate(&s, now + Duration::from_secs(1)),
            WaitDecision::Finish
        ));
    }

    #[test]
    fn no_chord_once_the_clipboard_was_given_back() {
        let mut s = state_after_publish(RESTORE_TIMEOUT);
        s.cancelled = true;
        assert!(s.begin_injection().is_err());
        assert!(s.injected_at.is_none());
    }

    #[test]
    fn a_slow_snapshot_still_takes_the_text_and_the_files() {
        assert!(worth_saving(false, Duration::ZERO));
        assert!(!worth_saving(false, SNAPSHOT_BUDGET));
        assert!(worth_saving(true, SNAPSHOT_BUDGET * 2));
    }

    #[test]
    fn only_the_links_to_a_program_are_left_out() {
        assert!(tied_to_its_program("Ole Private Data"));
        for kept in [
            "HTML Format",
            "Rich Text Format",
            "Shell IDList Array",
            "Preferred DropEffect",
            "PNG",
        ] {
            assert!(!tied_to_its_program(kept), "{kept}");
        }
    }
}
