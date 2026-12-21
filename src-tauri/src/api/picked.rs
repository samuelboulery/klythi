//! Paths the webview hands back after a file dialog. The dialog plugin
//! adds each file or folder the person picks to the file system plugin's
//! scope, which starts empty and which no window can otherwise use (the
//! capabilities grant no `fs:` permission). A command that reads or writes
//! where the webview says checks the path is there: a script injected in
//! the window could not name another file of the person's without a dialog
//! they answer. The scope lasts until the app quits.

use std::path::Path;

use tauri::{Manager, Runtime};
use tauri_plugin_fs::FsExt;

use super::{ApiError, ApiErrorCode, ApiResult};

/// `InvalidInput` unless `path` is a file picked in a dialog since the app
/// started, or lies in a folder picked so.
pub(crate) fn picked<R: Runtime, M: Manager<R>>(app: &M, path: &Path) -> ApiResult<()> {
    if app
        .try_fs_scope()
        .is_some_and(|scope| scope.is_allowed(path))
    {
        return Ok(());
    }
    // Not the path: a folder's name can be a person's.
    log::warn!("A path that no dialog gave was refused");
    Err(ApiError::new(
        ApiErrorCode::InvalidInput,
        format!("{} was not picked in a dialog", path.display()),
    ))
}
