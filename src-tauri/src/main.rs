#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod days;
mod desktop;
mod tasks;

#[tauri::command]
fn weekly_forecast(app: tauri::AppHandle) -> Result<Vec<days::Day>, String> {
    tasks::with_db(&app, |db| days::week(db).map_err(|e| e.to_string()))
}

#[tauri::command]
fn calendar_settings(app: tauri::AppHandle) -> Result<(u8, bool), String> {
    tasks::with_db(&app, |db| {
        db.query_row("SELECT hour, carry FROM calendar", [], |r| {
            Ok((r.get(0)?, r.get(1)?))
        })
        .map_err(|e| e.to_string())
    })
}

#[tauri::command]
fn set_calendar(app: tauri::AppHandle, hour: u8, carry: bool) -> Result<(), String> {
    if hour > 23 {
        return Err("Day start must be between 0 and 23.".into());
    }
    tasks::with_db(&app, |db| {
        db.execute(
            "UPDATE calendar SET hour=?1,carry=?2",
            rusqlite::params![hour, carry],
        )
        .map(|_| ())
        .map_err(|e| e.to_string())
    })
}

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager,
};

#[tauri::command]
fn quit_widget(app: tauri::AppHandle) {
    app.exit(0);
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            quit_widget,
            desktop::finish_capture,
            desktop::save_desktop,
            desktop::startup,
            desktop::desktop_settings,
            desktop::widget_mode,
            weekly_forecast,
            calendar_settings,
            set_calendar,
            tasks::list_tasks,
            tasks::add_task,
            tasks::update_task,
            tasks::delete_task,
            tasks::reorder_tasks
        ])
        .setup(|app| {
            if let Err(e) = desktop::setup(app.handle()) {
                eprintln!("Desktop preferences: {e}");
            }
            let settings = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
            let quick = MenuItem::with_id(app, "capture", "Quick add", true, None::<&str>)?;
            let top = MenuItem::with_id(app, "top", "Toggle always on top", true, None::<&str>)?;
            let show = MenuItem::with_id(app, "show", "Show Skylight", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "Hide Skylight", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&quick, &show, &hide, &settings, &top, &quit])?;
            let icon = app
                .default_window_icon()
                .ok_or_else(|| std::io::Error::other("Missing Skylight tray icon"))?;

            TrayIconBuilder::new()
                .icon(icon.clone())
                .tooltip("Skylight")
                .menu(&menu)
                .on_menu_event(|app, event| {
                    if event.id().as_ref() == "quit" {
                        app.exit(0);
                        return;
                    }

                    let Some(window) = app.get_webview_window("main") else {
                        return;
                    };

                    let result = match event.id().as_ref() {
                        "show" => window.show().and_then(|()| window.set_focus()),
                        "hide" => window.hide(),
                        "settings" => window
                            .show()
                            .and_then(|_| window.set_focus())
                            .and_then(|_| window.emit("open-settings", ())),
                        "capture" => {
                            desktop::request_capture(app);
                            return;
                        }
                        "top" => {
                            if let Err(e) = desktop::toggle_top(app) {
                                eprintln!("{e}");
                            }
                            return;
                        }
                        _ => return,
                    };

                    if let Err(error) = result {
                        eprintln!("Could not change Skylight window visibility: {error}");
                    }
                })
                .build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("could not run Skylight");
}
