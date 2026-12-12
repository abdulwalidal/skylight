use crate::tasks::with_db;
use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[derive(Serialize, Deserialize, Clone)]
pub struct Prefs {
    pub large: bool,
    pub top: bool,
    pub shortcut: String,
}
impl Default for Prefs {
    fn default() -> Self {
        Self {
            large: false,
            top: true,
            shortcut: "Ctrl+Shift+Space".into(),
        }
    }
}

fn store(app: &AppHandle, key: &str, value: Option<String>) -> Result<Option<String>, String> {
    with_db(app, |db| {
        db.execute(
            "CREATE TABLE IF NOT EXISTS preferences(key TEXT PRIMARY KEY,value TEXT NOT NULL)",
            [],
        )
        .map_err(|e| e.to_string())?;
        if let Some(v) = value {
            db.execute(
                "INSERT OR REPLACE INTO preferences VALUES(?1,?2)",
                [key, &v],
            )
            .map_err(|e| e.to_string())?;
        }
        use rusqlite::OptionalExtension;
        db.query_row("SELECT value FROM preferences WHERE key=?1", [key], |r| {
            r.get(0)
        })
        .optional()
        .map_err(|e| e.to_string())
    })
}
fn prefs(app: &AppHandle) -> Result<Prefs, String> {
    match store(app, "desktop", None)? {
        Some(v) => serde_json::from_str(&v).map_err(|e| format!("Desktop settings: {e}")),
        None => Ok(Prefs::default()),
    }
}
fn window(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window("main")
        .ok_or("Widget is unavailable".into())
}
fn wayland() -> bool {
    cfg!(target_os = "linux")
        && std::env::var("WAYLAND_DISPLAY").is_ok()
        && std::env::var("GDK_BACKEND").as_deref() != Ok("x11")
}
fn size(w: &WebviewWindow, large: bool, compact: bool) -> Result<(), String> {
    w.set_size(LogicalSize::new(
        if compact {
            250.
        } else if large {
            380.
        } else {
            300.
        },
        if compact {
            72.
        } else if large {
            460.
        } else {
            360.
        },
    ))
    .map_err(|e| e.to_string())
}
#[tauri::command]
pub fn widget_mode(app: AppHandle, compact: bool) -> Result<(), String> {
    size(&window(&app)?, prefs(&app)?.large, compact)
}

#[tauri::command]
pub fn desktop_settings(app: AppHandle) -> Result<(Prefs, bool, bool, bool), String> {
    let p = prefs(&app)?;
    let registered = !wayland()
        && app
            .try_state::<tauri_plugin_global_shortcut::GlobalShortcut<tauri::Wry>>()
            .is_some()
        && app.global_shortcut().is_registered(p.shortcut.as_str());
    Ok((
        p,
        app.autolaunch().is_enabled().map_err(|e| e.to_string())?,
        registered,
        wayland(),
    ))
}
#[tauri::command]
pub fn startup(app: AppHandle, enabled: bool) -> Result<(), String> {
    if enabled {
        app.autolaunch().enable()
    } else {
        app.autolaunch().disable()
    }
    .map_err(|e| e.to_string())
}
fn register(app: &AppHandle, shortcut: &str) -> Result<(), String> {
    if wayland()
        || app
            .try_state::<tauri_plugin_global_shortcut::GlobalShortcut<tauri::Wry>>()
            .is_none()
    {
        return Err("Global shortcuts are unavailable here. Use Quick add in the tray.".into());
    }
    let key: Shortcut = shortcut
        .parse()
        .map_err(|_| "Use a shortcut such as Ctrl+Shift+Space.")?;
    if key.mods.is_empty() {
        return Err("Include a modifier such as Ctrl or Alt.".into());
    }
    app.global_shortcut()
        .on_shortcut(key, |app, _, event| {
            if event.state == ShortcutState::Pressed {
                request_capture(app);
            }
        })
        .map_err(|e| {
            format!("Shortcut unavailable ({e}). Choose another combination or use the tray.")
        })
}
#[tauri::command]
pub fn save_desktop(
    app: AppHandle,
    next: Prefs,
    retry_shortcut: Option<bool>,
) -> Result<(), String> {
    let old = prefs(&app)?;
    let w = window(&app)?;
    let changed = next.shortcut != old.shortcut;
    let wants_registration = changed
        || (retry_shortcut.unwrap_or(false)
            && (!app
                .try_state::<tauri_plugin_global_shortcut::GlobalShortcut<tauri::Wry>>()
                .is_some_and(|manager| manager.is_registered(next.shortcut.as_str()))));
    if wants_registration {
        register(&app, &next.shortcut)?;
    }
    let apply = || -> Result<(), String> {
        if old.large != next.large {
            size(&w, next.large, false)?;
        }
        if old.top != next.top {
            w.set_always_on_top(next.top).map_err(|e| e.to_string())?;
        }
        store(
            &app,
            "desktop",
            Some(serde_json::to_string(&next).map_err(|e| e.to_string())?),
        )?;
        Ok(())
    };
    if let Err(e) = apply() {
        if wants_registration {
            let _ = app.global_shortcut().unregister(next.shortcut.as_str());
        }
        let _ = size(&w, old.large, false);
        let _ = w.set_always_on_top(old.top);
        return Err(e);
    }
    if changed {
        let _ = app.global_shortcut().unregister(old.shortcut.as_str());
    }
    let _ = w.emit("preferences-changed", ());
    Ok(())
}
pub fn toggle_top(app: &AppHandle) -> Result<(), String> {
    let mut p = prefs(app)?;
    p.top = !p.top;
    save_desktop(app.clone(), p, None)
}
pub fn request_capture(app: &AppHandle) {
    let handle = app.clone();
    // WebView2 window creation must run outside the synchronous menu/shortcut callback.
    std::thread::spawn(move || {
        static OPENING: std::sync::Mutex<()> = std::sync::Mutex::new(());
        if let Ok(_guard) = OPENING.lock() {
            if let Err(e) = quick(&handle) {
                eprintln!("Quick add: {e}");
            }
        }
    });
}
fn quick(app: &AppHandle) -> Result<(), String> {
    let win = match app.get_webview_window("capture") {
        Some(w) => w,
        None => {
            WebviewWindowBuilder::new(app, "capture", WebviewUrl::App("index.html?capture".into()))
                .title("Quick add · Skylight")
                .inner_size(350., 125.)
                .always_on_top(true)
                .resizable(false)
                .build()
                .map_err(|e| e.to_string())?
        }
    };
    win.show()
        .and_then(|_| win.set_focus())
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub fn finish_capture(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("capture") {
        w.close().map_err(|e| e.to_string())?;
    }
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.emit("tasks-changed", ());
    }
    Ok(())
}

fn constrain(value: i32, origin: i32, extent: u32, length: u32, snap: i32) -> i32 {
    let end = origin.saturating_add(extent.saturating_sub(length) as i32);
    let value = value.clamp(origin, end);
    if value - origin <= snap {
        origin
    } else if end - value <= snap {
        end
    } else {
        value
    }
}
fn place(w: &WebviewWindow, p: PhysicalPosition<i32>) -> Result<PhysicalPosition<i32>, String> {
    let sz = w.outer_size().map_err(|e| e.to_string())?;
    let mon = w
        .monitor_from_point(
            p.x as f64 + sz.width as f64 / 2.,
            p.y as f64 + sz.height as f64 / 2.,
        )
        .map_err(|e| e.to_string())?
        .or(w.primary_monitor().map_err(|e| e.to_string())?)
        .ok_or("No monitor")?;
    let area = mon.work_area();
    let snap = (12. * mon.scale_factor()) as i32;
    let next = PhysicalPosition::new(
        constrain(p.x, area.position.x, area.size.width, sz.width, snap),
        constrain(p.y, area.position.y, area.size.height, sz.height, snap),
    );
    if w.outer_position().ok() != Some(next) {
        w.set_position(next).map_err(|e| e.to_string())?;
    }
    Ok(next)
}
pub fn setup(app: &AppHandle) -> Result<(), String> {
    let w = window(app)?;
    let p = prefs(app)?;
    size(&w, p.large, false)?;
    let _ = w.set_always_on_top(p.top);
    if !wayland() {
        let plugin = tauri_plugin_global_shortcut::Builder::new().build();
        if app.plugin(plugin).is_ok() {
            if let Err(e) = register(app, &p.shortcut) {
                eprintln!("{e}");
            }
        }
        if let Some(raw) = store(app, "position", None)? {
            if let Ok((x, y)) = serde_json::from_str::<(i32, i32)>(&raw) {
                let _ = place(&w, PhysicalPosition::new(x, y));
            }
        }
        let (tx, rx) = std::sync::mpsc::channel();
        w.on_window_event(move |event| {
            if let tauri::WindowEvent::Moved(p) = event {
                let _ = tx.send(*p);
            }
        });
        let handle = app.clone();
        std::thread::spawn(move || {
            while let Ok(mut point) = rx.recv() {
                while let Ok(p) = rx.recv_timeout(std::time::Duration::from_millis(350)) {
                    point = p;
                }
                if let Ok(p) = place(&w, point) {
                    let _ = store(&handle, "position", Some(format!("[{},{}]", p.x, p.y)));
                }
            }
        });
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn snaps_inside_work_area_after_monitor_or_scale_changes() {
        assert_eq!(constrain(-1915, -1920, 1920, 300, 12), -1920);
        assert_eq!(constrain(2500, 0, 1600, 600, 24), 1000);
        assert_eq!(constrain(500, 0, 1600, 600, 24), 500);
        assert_eq!(constrain(50, 0, 300, 600, 24), 0);
    }
}
