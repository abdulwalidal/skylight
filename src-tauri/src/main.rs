#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod tasks;

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager,
};

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            tasks::list_tasks,
            tasks::add_task,
            tasks::update_task,
            tasks::delete_task,
            tasks::reorder_tasks
        ])
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Show Skylight", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "Hide Skylight", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &hide, &quit])?;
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
