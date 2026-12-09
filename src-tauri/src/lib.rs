//! Native shell for Timber. All timer logic and the pixel-art scene live in ../ui;
//! this side only provides what a web page can't do on its own:
//! system notifications, the window title, and (on macOS) a menu-bar countdown.

use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) {
    if let Err(e) = app.notification().builder().title(title).body(body).show() {
        eprintln!("notification failed: {e}");
    }
}

/// Called by the UI about once a second with the current countdown.
#[tauri::command]
fn set_status(app: AppHandle, title: String, menubar: String) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.set_title(&title);
    }
    #[cfg(target_os = "macos")]
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_title(if menubar.is_empty() { None } else { Some(menubar) });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = menubar;
}

// ---- dev helper: `TIMBER_SNAPSHOT=/some/dir timber` renders test scenes to PNGs and quits ----

#[tauri::command]
fn snapshot_dir() -> Option<String> {
    std::env::var("TIMBER_SNAPSHOT").ok().filter(|s| !s.is_empty())
}

/// `TIMBER_PREVIEW=<module>`: open the module preview page instead of the app (see ui/preview.js).
#[tauri::command]
fn preview_target() -> Option<String> {
    std::env::var("TIMBER_PREVIEW").ok().filter(|s| !s.is_empty())
}

#[tauri::command]
fn save_snapshot(name: String, bytes: Vec<u8>) -> Result<(), String> {
    let dir = snapshot_dir().ok_or("TIMBER_SNAPSHOT not set")?;
    let safe: String = name.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.')).collect();
    let safe = safe.trim_start_matches('.');
    let file = if safe.ends_with("-log") || safe.starts_with("error-") { format!("{safe}.txt") } else { format!("{safe}.png") };
    std::fs::write(std::path::Path::new(&dir).join(file), bytes).map_err(|e| e.to_string())
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[cfg(target_os = "macos")]
fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
    use tauri::tray::TrayIconBuilder;
    use tauri::Emitter;

    let show = MenuItem::with_id(app, "show", "Show Timber", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", "Pause / Resume", true, None::<&str>)?;
    let stop = MenuItem::with_id(app, "stop", "Stop", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Timber", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &pause, &stop, &sep, &quit])?;

    let mut tray = TrayIconBuilder::with_id("main")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main(app),
            "quit" => app.exit(0),
            other => {
                let _ = app.emit("tray-action", other.to_string());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![notify, set_status, snapshot_dir, preview_target, save_snapshot, quit])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            build_tray(app)?;
            if snapshot_dir().is_some() {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // On macOS closing the window keeps Timber running in the menu bar.
            #[cfg(target_os = "macos")]
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
            let _ = (window, event);
        })
        .build(tauri::generate_context!())
        .expect("error while building Timber");

    app.run(|app, event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen { .. } = event {
            show_main(app);
        }
        let _ = (app, event);
    });
}
