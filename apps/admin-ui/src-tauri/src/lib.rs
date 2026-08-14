#[tauri::command]
fn health() -> publiex_server::HealthResponse {
    publiex_server::HealthResponse::scaffold()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![health])
        .run(tauri::generate_context!())
        .expect("error while running Publiex Administrativo");
}

