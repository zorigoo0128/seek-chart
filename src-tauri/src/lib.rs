mod demo;
mod model;
mod oanda;
mod storage;
mod updates;

#[cfg(test)]
mod tests;

use std::{
    fs,
    path::PathBuf,
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri_plugin_window_state::StateFlags;

use serde::Serialize;
use tauri::{async_runtime::JoinHandle, AppHandle, Emitter, Manager, State};

use model::{Candle, Environment, Instrument, Price};
use oanda::Oanda;
use storage::{check_instrument, write_atomic, Settings};

/// `None` means demo mode.
#[derive(Clone)]
struct Session {
    client: Oanda,
    account: String,
}

#[derive(Default)]
struct AppState {
    session: tokio::sync::Mutex<Option<Session>>,
    settings: Mutex<Settings>,
    stream: Mutex<Option<JoinHandle<()>>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SettingsView {
    environment: Environment,
    has_token: bool,
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64)
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?
        .join("settings.json"))
}

fn drawings_path(app: &AppHandle, instrument: &str) -> Result<PathBuf, String> {
    check_instrument(instrument)?;
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("drawings").join(format!("{instrument}.json")))
}

/// Connect lazily so that starting offline does not lose the saved token.
async fn session(state: &AppState) -> Result<Option<Session>, String> {
    let settings = state.settings.lock().unwrap().clone();
    if settings.token.is_empty() {
        return Ok(None);
    }
    let mut session = state.session.lock().await;
    if session.is_none() {
        let client = Oanda::new(settings.environment, settings.token);
        let account = client.account_id().await?;
        *session = Some(Session { client, account });
    }
    Ok(session.clone())
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> SettingsView {
    let s = state.settings.lock().unwrap();
    SettingsView {
        environment: s.environment,
        has_token: !s.token.is_empty(),
    }
}

/// An empty token switches back to demo data. `None` keeps the saved token.
#[tauri::command]
async fn save_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    token: Option<String>,
    environment: Environment,
) -> Result<(), String> {
    let token = token.map_or_else(
        || state.settings.lock().unwrap().token.clone(),
        |t| t.trim().to_string(),
    );
    let next = if token.is_empty() {
        None
    } else {
        // Check the token before saving it.
        let client = Oanda::new(environment, token.clone());
        let account = client.account_id().await?;
        Some(Session { client, account })
    };
    let settings = Settings { token, environment };
    let json = serde_json::to_vec(&settings).map_err(|e| e.to_string())?;
    write_atomic(&settings_path(&app)?, &json)?;
    let mut session = state.session.lock().await;
    stop(&state);
    *state.settings.lock().unwrap() = settings;
    *session = next;
    Ok(())
}

#[tauri::command]
async fn list_instruments(state: State<'_, AppState>) -> Result<Vec<Instrument>, String> {
    match session(&state).await? {
        Some(s) => s.client.instruments(&s.account).await,
        None => Ok(demo::instruments()),
    }
}

fn step_seconds(granularity: &str) -> Result<i64, String> {
    Ok(match granularity {
        "M1" => 60,
        "M2" => 120,
        "M4" => 240,
        "M5" => 300,
        "M10" => 600,
        "M15" => 900,
        "M30" => 1800,
        "H1" => 3600,
        "H2" => 7200,
        "H3" => 10800,
        "H4" => 14400,
        "H6" => 21600,
        "H8" => 28800,
        "H12" => 43200,
        "D" => 86400,
        "W" => 7 * 86400,
        "M" => 30 * 86400,
        _ => return Err("Unknown timeframe".into()),
    })
}

#[tauri::command]
async fn get_candles(
    state: State<'_, AppState>,
    instrument: String,
    granularity: String,
    to: Option<i64>,
    from: Option<i64>,
    count: usize,
) -> Result<Vec<Candle>, String> {
    check_instrument(&instrument)?;
    let step = step_seconds(&granularity)?;
    let count = count.clamp(1, 5000);
    match session(&state).await? {
        Some(s) => {
            s.client
                .candles(&instrument, &granularity, to, from, count)
                .await
        }
        None => {
            let now = now();
            Ok(match from {
                Some(from) => demo::candles_from(&instrument, step, from, count, now),
                None => demo::candles(&instrument, step, to.unwrap_or(now + 1), count, now),
            })
        }
    }
}

fn stop(state: &AppState) {
    if let Some(task) = state.stream.lock().unwrap().take() {
        task.abort();
    }
}

fn status(app: &AppHandle, instrument: &str, state: &str) {
    let _ = app.emit(
        "stream-status",
        serde_json::json!({ "instrument": instrument, "state": state }),
    );
}

async fn demo_stream(app: AppHandle, instrument: String) {
    status(&app, &instrument, "demo");
    loop {
        let time = now();
        let mid = demo::price_at(&instrument, time);
        let half = mid * 0.00004;
        let _ = app.emit(
            "price",
            Price {
                instrument: instrument.clone(),
                time,
                bid: mid - half,
                ask: mid + half,
            },
        );
        tokio::time::sleep(Duration::from_millis(1000)).await;
    }
}

/// Read the price stream and reconnect whenever it drops.
async fn live_stream(app: AppHandle, s: Session, instrument: String) {
    let mut delay = 1;
    loop {
        if let Ok(mut res) = s.client.open_stream(&s.account, &instrument).await {
            status(&app, &instrument, "live");
            let mut buffer = Vec::new();
            // OANDA sends a heartbeat every 5 seconds; silence means a dead link.
            while let Ok(Ok(Some(chunk))) =
                tokio::time::timeout(Duration::from_secs(15), res.chunk()).await
            {
                delay = 1;
                buffer.extend_from_slice(&chunk);
                while let Some(end) = buffer.iter().position(|&b| b == b'\n') {
                    let line: Vec<u8> = buffer.drain(..=end).collect();
                    if let Some(price) = oanda::parse_stream_line(&line) {
                        let _ = app.emit("price", price);
                    }
                }
            }
        }
        status(&app, &instrument, "reconnecting");
        tokio::time::sleep(Duration::from_secs(delay)).await;
        delay = (delay * 2).min(30);
    }
}

#[tauri::command]
async fn start_stream(
    app: AppHandle,
    state: State<'_, AppState>,
    instrument: String,
) -> Result<(), String> {
    check_instrument(&instrument)?;
    let session = session(&state).await?;
    let mut slot = state.stream.lock().unwrap();
    if let Some(task) = slot.take() {
        task.abort();
    }
    *slot = Some(match session {
        Some(s) => tauri::async_runtime::spawn(live_stream(app, s, instrument)),
        None => tauri::async_runtime::spawn(demo_stream(app, instrument)),
    });
    Ok(())
}

#[tauri::command]
fn load_drawings(app: AppHandle, instrument: String) -> Result<serde_json::Value, String> {
    let path = drawings_path(&app, &instrument)?;
    match fs::read(&path) {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map_err(|e| format!("Drawings file {} is damaged: {e}", path.display())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(serde_json::json!([])),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn save_drawings(
    app: AppHandle,
    instrument: String,
    drawings: serde_json::Value,
) -> Result<(), String> {
    let json = serde_json::to_vec(&drawings).map_err(|e| e.to_string())?;
    write_atomic(&drawings_path(&app, &instrument)?, &json)
}

fn preferences_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?
        .join("preferences.json"))
}

#[tauri::command]
fn load_preferences(app: AppHandle) -> Result<serde_json::Value, String> {
    let path = preferences_path(&app)?;
    match fs::read(&path) {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map_err(|e| format!("Preferences file {} is damaged: {e}", path.display())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(serde_json::Value::Null),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn save_preferences(app: AppHandle, preferences: serde_json::Value) -> Result<(), String> {
    let json = serde_json::to_vec_pretty(&preferences).map_err(|e| e.to_string())?;
    write_atomic(&preferences_path(&app)?, &json)
}

/// The page chooses only a plain file name; the folder is fixed.
fn screenshot_path(dir: &std::path::Path, name: &str) -> Result<PathBuf, String> {
    let plain = |c: char| c.is_ascii_alphanumeric() || "-_ ".contains(c);
    if name.is_empty() || name.len() > 80 || !name.chars().all(plain) {
        return Err("Bad screenshot name".into());
    }
    // Never write over an earlier shot.
    (1..1000)
        .map(|n| match n {
            1 => dir.join(format!("{name}.png")),
            n => dir.join(format!("{name} {n}.png")),
        })
        .find(|path| !path.exists())
        .ok_or_else(|| "Too many screenshots with this name".into())
}

#[tauri::command]
fn save_screenshot(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(png) = request.body() else {
        return Err("Expected image data".into());
    };
    if !png.starts_with(b"\x89PNG") {
        return Err("Expected a PNG image".into());
    }
    let name = request
        .headers()
        .get("x-name")
        .and_then(|v| v.to_str().ok())
        .ok_or("Missing screenshot name")?;
    let dir = app
        .path()
        .picture_dir()
        .or_else(|_| app.path().download_dir())
        .map_err(|e| e.to_string())?
        .join("SeekChart");
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    let path = screenshot_path(&dir, name)?;
    fs::write(&path, png).map_err(|e| format!("Could not save {}: {e}", path.display()))?;
    Ok(path.display().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updates::Pending::default())
        // Opens the window as it was closed: fullscreen, size and position.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    StateFlags::FULLSCREEN
                        | StateFlags::MAXIMIZED
                        | StateFlags::SIZE
                        | StateFlags::POSITION,
                )
                .build(),
        )
        .setup(|app| {
            updates::forget_token(app.handle());
            let state = AppState::default();
            if let Ok(bytes) = fs::read(settings_path(app.handle())?) {
                if let Ok(settings) = serde_json::from_slice(&bytes) {
                    *state.settings.lock().unwrap() = settings;
                }
            }
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            save_settings,
            list_instruments,
            get_candles,
            start_stream,
            load_preferences,
            save_preferences,
            load_drawings,
            save_screenshot,
            save_drawings,
            updates::update_status,
            updates::check_update,
            updates::install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running SeekChart");
}
