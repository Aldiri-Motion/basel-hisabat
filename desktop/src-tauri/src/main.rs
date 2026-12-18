// بيّاع للكمبيوتر: نافذة بتفتح الموقع الحقيقي، فكل تحديث بنرفعه بيوصل لحاله
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("ما قدر بيّاع يفتح");
}
