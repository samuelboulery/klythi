Windows other than the main one: dictation HUD, meeting pill, notebook, panel; texts in the `fenetres` namespace.

These windows may only call the commands listed in
`src-tauri/src/window_access.rs` (`SMALL_WINDOW_COMMANDS`): a new call from
here goes on that list too, or Rust refuses it. A test reads the calls of
this folder and fails on one the list forgot.
