//! Updates from this repository's GitHub releases.

use std::{fs, sync::Mutex};

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Manager, State, Url};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Written by the release workflow, and signed with the key the build trusts.
const MANIFEST: &str =
    "https://github.com/zorigoo0128/seek-chart/releases/latest/download/latest.json";

/// The update found by the last check.
#[derive(Default)]
pub struct Pending(Mutex<Option<Update>>);

#[derive(Serialize)]
pub struct UpdateStatus {
    /// Only release builds signed with an update key can update themselves.
    configured: bool,
}

fn configured(app: &AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|u| u.get("pubkey"))
        .and_then(Value::as_str)
        .is_some_and(|key| !key.is_empty())
}

#[tauri::command]
pub fn update_status(app: AppHandle) -> UpdateStatus {
    UpdateStatus {
        configured: configured(&app),
    }
}

/// Earlier versions saved a GitHub token to read the releases. Nothing needs it now.
pub fn forget_token(app: &AppHandle) {
    if let Ok(dir) = app.path().app_config_dir() {
        let _ = fs::remove_file(dir.join("github-token"));
    }
}

/// The newer version that can be installed, or `None` when up to date.
#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    pending: State<'_, Pending>,
) -> Result<Option<String>, String> {
    if !configured(&app) {
        return Ok(None);
    }
    let manifest = Url::parse(MANIFEST).map_err(|e| e.to_string())?;
    // The manifest points at the GitHub API, which sends a file's contents for this type.
    let update = app
        .updater_builder()
        .endpoints(vec![manifest])
        .and_then(|b| b.header("Accept", "application/octet-stream"))
        .and_then(|b| b.build())
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| format!("Could not check for updates: {e}"))?;
    let version = update.as_ref().map(|u| u.version.clone());
    *pending.0.lock().unwrap() = update;
    Ok(version)
}

/// Download the update found by `check_update`, install it and start the new version.
#[tauri::command]
pub async fn install_update(app: AppHandle, pending: State<'_, Pending>) -> Result<(), String> {
    let update = pending
        .0
        .lock()
        .unwrap()
        .clone()
        .ok_or("No update to install")?;
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| format!("Could not install the update: {e}"))?;
    app.restart()
}
