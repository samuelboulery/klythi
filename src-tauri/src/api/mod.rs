//! klythi: the contract between the interface and the core.
//!
//! Every command, type and event the screens need lives here, one file per
//! domain. `docs/contrat.md` is the readable version of this module and says
//! which screen calls what.
//!
//! Rules:
//! - Do not change a signature, a type or an event without changing
//!   `docs/contrat.md` and regenerating `src/bindings.ts` in the same commit.
//! - Add the state a command needs (`AppHandle`, `State<...>`) as parameters:
//!   they do not show in the bindings.
//! - Return [`ApiError`], never a bare `String`.

use serde::{Deserialize, Serialize};
use specta::Type;

pub mod aux_models;
pub mod dictation;
pub mod export;
pub mod files;
pub mod history;
pub mod library;
pub mod modes;
pub mod notifications;
pub mod packs;
pub mod permissions;
pub(crate) mod picked;
mod questions;
pub mod recording;
pub mod replacements;
pub mod settings;
pub mod text_model;
pub mod updates;
pub mod vocabulary;
pub mod vocabulary_file;
pub mod voices;
pub mod windows;

/// Folder names under the app's data folder (`portable::app_data_dir`).
/// The library and the recordings keep the names the fork already uses, which
/// are the Mac app's.
pub const LIBRARY_DIR: &str = "bibliotheque";
/// Text models (GGUF) and the two voice models (ONNX). Apart from Handy's
/// `models` folder, which the transcription model manager scans.
pub const MODELS_DIR: &str = "modeles";

/// What a failed command is about. The interface branches on this, never on
/// the message.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum ApiErrorCode {
    /// No such command in this build (kept for the interface's fallbacks).
    NotImplemented,
    /// The id names nothing: a mode, a dictation, a project, a job, a model.
    NotFound,
    /// The arguments are refused; the message says which and why.
    InvalidInput,
    /// Something else holds what the command needs: a recording is running,
    /// a download is under way, the project is being transcribed.
    Busy,
    /// No text model is usable: none chosen, not downloaded, no key.
    NoTextModel,
    /// No transcription model is chosen or loaded.
    NoTranscriptionModel,
    /// A voice model is not downloaded.
    MissingModel,
    /// A helper binary (`llama-server`, `klythi-voix`) is not in the bundle.
    MissingTool,
    /// The bundled text engine (`llama-server`) stopped while starting or did
    /// not answer. Its log (`text_engine_log`) says why.
    TextEngineFailed,
    /// The system refused: microphone, accessibility, file access.
    PermissionDenied,
    /// The platform cannot do this (yet).
    Unsupported,
    /// The user cancelled the work.
    Cancelled,
    /// A file could not be read or written.
    Io,
    /// A download or a model server could not be reached.
    Network,
    /// Anything else. The message carries the detail.
    Internal,
}

/// The one error every command of this module returns.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct ApiError {
    pub code: ApiErrorCode,
    /// English, for the log and for a detail line. The interface shows its own
    /// translated text for the code.
    pub message: String,
}

impl ApiError {
    pub fn new(code: ApiErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

impl std::fmt::Display for ApiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:?}: {}", self.code, self.message)
    }
}

impl std::error::Error for ApiError {}

pub type ApiResult<T> = Result<T, ApiError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_error_reaches_the_interface_as_a_code_and_a_message() {
        let error = ApiError::new(ApiErrorCode::NotFound, "no mode m1");
        let json = serde_json::to_value(&error).unwrap();
        assert_eq!(json["code"], "not_found");
        assert_eq!(json["message"], "no mode m1");
    }
}
