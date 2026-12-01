//! Tramo para Android: abre la interfaz web en el WebView y le suma los plugins que el WebView no
//! tiene: HTTP desde Rust (las APIs de viajes no aceptan pedidos de un navegador por CORS) y abrir
//! links en el navegador del celular. Todos los datos siguen en el WebView.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("no se pudo abrir Tramo");
}
