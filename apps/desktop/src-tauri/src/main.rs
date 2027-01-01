#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod desktop;

use desktop::{Reply, Service};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};
use tauri::{Manager, State};

type LocalService = Arc<Mutex<Option<Service>>>;

async fn with_service<T: Send + 'static>(
    state: State<'_, LocalService>,
    operation: impl FnOnce(&mut Option<Service>) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = shared.lock().map_err(|_| "本地服务状态异常")?;
        operation(&mut guard)
    })
    .await
    .map_err(|_| "本地旅行服务无法响应")?
}

fn ensure_running(state: &mut Option<Service>) -> Result<Value, String> {
    if !state.as_ref().is_some_and(Service::healthy) {
        state.take();
        let exe = std::env::current_exe().map_err(|_| "无法定位应用目录")?;
        *state = Some(Service::start(&exe.with_file_name("travelverse-api.exe"))?);
    }
    Ok(json!({"status":"ok"}))
}

#[tauri::command]
async fn api_status(state: State<'_, LocalService>) -> Result<Value, String> {
    with_service(state, ensure_running).await
}

#[tauri::command]
async fn restart_api(state: State<'_, LocalService>) -> Result<Value, String> {
    with_service(state, ensure_running).await
}

#[tauri::command]
async fn api_request(
    state: State<'_, LocalService>,
    method: String,
    path: String,
    body: Option<Value>,
    headers: Option<HashMap<String, String>>,
) -> Result<Reply, String> {
    with_service(state, move |slot| {
        let service = slot.as_ref().ok_or("本地旅行服务未启动")?;
        service.request(&method, &path, body, headers.unwrap_or_default())
    })
    .await
}

fn main() {
    tauri::Builder::default()
        .manage(LocalService::default())
        .invoke_handler(tauri::generate_handler![
            api_status,
            restart_api,
            api_request
        ])
        .build(tauri::generate_context!())
        .expect("无法启动行迹桌面应用")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                if let Ok(mut slot) = app.state::<LocalService>().lock() {
                    slot.take();
                }
            }
        });
}
