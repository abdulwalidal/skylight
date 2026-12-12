use rusqlite::{params, Connection};
use serde::Serialize;
use tauri::{AppHandle, Manager};

#[derive(Serialize)]
pub struct Task {
    id: i64,
    title: String,
    completed: bool,
    due_at: Option<String>,
}

fn database(app: &AppHandle) -> Result<Connection, String> {
    let directory = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&directory).map_err(|e| e.to_string())?;
    let db = Connection::open(directory.join("skylight.sqlite")).map_err(|e| e.to_string())?;
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY,
            title TEXT NOT NULL,
            completed INTEGER NOT NULL DEFAULT 0,
            due_at TEXT,
            sort_order INTEGER NOT NULL
        );",
    )
    .map_err(|e| e.to_string())?;
    Ok(db)
}

#[tauri::command]
pub fn list_tasks(app: AppHandle) -> Result<Vec<Task>, String> {
    let db = database(&app)?;
    let mut query = db
        .prepare("SELECT id, title, completed, due_at FROM tasks ORDER BY sort_order, id")
        .map_err(|e| e.to_string())?;
    let tasks = query
        .query_map([], |row| {
            Ok(Task {
                id: row.get(0)?,
                title: row.get(1)?,
                completed: row.get(2)?,
                due_at: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;
    tasks
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_task(app: AppHandle, title: String) -> Result<(), String> {
    let title = title.trim();
    if title.is_empty() || title.chars().count() > 200 {
        return Err("Enter a task of up to 200 characters.".into());
    }
    database(&app)?.execute(
        "INSERT INTO tasks (title, sort_order) VALUES (?1, COALESCE((SELECT MAX(sort_order) + 1 FROM tasks), 0))",
        [title],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn update_task(
    app: AppHandle,
    id: i64,
    title: String,
    completed: bool,
    due_at: Option<String>,
) -> Result<(), String> {
    let title = title.trim();
    if title.is_empty() || title.chars().count() > 200 {
        return Err("Enter a task of up to 200 characters.".into());
    }
    database(&app)?
        .execute(
            "UPDATE tasks SET title = ?1, completed = ?2, due_at = ?3 WHERE id = ?4",
            params![title, completed, due_at, id],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn delete_task(app: AppHandle, id: i64) -> Result<(), String> {
    database(&app)?
        .execute("DELETE FROM tasks WHERE id = ?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn reorder_tasks(app: AppHandle, ids: Vec<i64>) -> Result<(), String> {
    let mut db = database(&app)?;
    let transaction = db.transaction().map_err(|e| e.to_string())?;
    for (position, id) in ids.iter().enumerate() {
        transaction
            .execute(
                "UPDATE tasks SET sort_order = ?1 WHERE id = ?2",
                params![position as i64, id],
            )
            .map_err(|e| e.to_string())?;
    }
    transaction.commit().map_err(|e| e.to_string())
}
