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

pub fn with_db<T>(
    app: &AppHandle,
    action: impl FnOnce(&Connection) -> Result<T, String>,
) -> Result<T, String> {
    let directory = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&directory).map_err(|e| e.to_string())?;
    let mut db = Connection::open(directory.join("skylight.sqlite")).map_err(|e| e.to_string())?;
    let tx = db
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    initialize(&tx)?;
    super::days::migrate(&tx).map_err(|e| e.to_string())?;
    let today = super::days::today(&tx).map_err(|e| e.to_string())?;
    super::days::advance(&tx, &today).map_err(|e| e.to_string())?;
    let value = action(&tx)?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(value)
}

pub fn initialize(db: &Connection) -> Result<(), String> {
    let version: i64 = db
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if version > 1 {
        return Err("This task database needs a newer version of Skylight.".into());
    }
    if version == 1 {
        return Ok(());
    }
    // Preserve legacy IDs and prevent archived IDs being reassigned to new tasks.
    db.execute_batch("CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY, title TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0,
        due_at TEXT, sort_order INTEGER NOT NULL);
        CREATE TABLE tasks_v1 (
        id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0,
        due_at TEXT, sort_order INTEGER NOT NULL);
        INSERT INTO tasks_v1(id,title,completed,due_at,sort_order)
          SELECT id,title,completed,due_at,sort_order FROM tasks;
        DROP TABLE tasks;
        ALTER TABLE tasks_v1 RENAME TO tasks;
        PRAGMA user_version=1;").map_err(|e|e.to_string())
}

#[tauri::command]
pub fn list_tasks(app: AppHandle) -> Result<Vec<Task>, String> {
    with_db(&app, read_tasks)
}

fn read_tasks(db: &Connection) -> Result<Vec<Task>, String> {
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
pub fn add_task(app: AppHandle, title: String, due_at: Option<String>) -> Result<(), String> {
    with_db(&app, |db| insert_task(db, &title, due_at.as_deref()))
}

fn insert_task(db: &Connection, title: &str, due_at: Option<&str>) -> Result<(), String> {
    let title = title.trim();
    if title.is_empty() || title.chars().count() > 200 {
        return Err("Enter a task of up to 200 characters.".into());
    }
    db.execute(
        "INSERT INTO tasks (title, due_at, sort_order) VALUES (?1, ?2, COALESCE((SELECT MAX(sort_order) + 1 FROM tasks), 0))",
        params![title, due_at],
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
    with_db(&app, |db| {
        update_row(db, id, title, completed, due_at.as_deref())
    })
}

fn update_row(
    db: &Connection,
    id: i64,
    title: &str,
    completed: bool,
    due_at: Option<&str>,
) -> Result<(), String> {
    let changed = db
        .execute(
            "UPDATE tasks SET title = ?1, completed = ?2, due_at = ?3 WHERE id = ?4",
            params![title, completed, due_at, id],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("Task no longer exists.".into());
    }
    Ok(())
}

#[tauri::command]
pub fn delete_task(app: AppHandle, id: i64) -> Result<(), String> {
    with_db(&app, |db| {
        db.execute("DELETE FROM tasks WHERE id = ?1", [id])
            .map_err(|e| e.to_string())?;
        Ok(())
    })
}

#[tauri::command]
pub fn reorder_tasks(app: AppHandle, ids: Vec<i64>) -> Result<(), String> {
    with_db(&app, |db| reorder_rows(db, &ids))
}

fn reorder_rows(db: &Connection, ids: &[i64]) -> Result<(), String> {
    let current = read_tasks(db)?;
    let unique: std::collections::HashSet<_> = ids.iter().copied().collect();
    if ids.len() != current.len()
        || unique.len() != ids.len()
        || current.iter().any(|t| !unique.contains(&t.id))
    {
        return Err("The list changed. Reopen the task to reorder it.".into());
    }
    for (position, id) in ids.iter().enumerate() {
        db.execute(
            "UPDATE tasks SET sort_order = ?1 WHERE id = ?2",
            params![position as i64, id],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn existing_database_survives_restart_and_preserves_tasks() {
        let path = std::env::temp_dir().join(format!(
            "skylight-test-{}-{}.sqlite",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        {
            let db = Connection::open(&path).unwrap();
            db.execute_batch("CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0, due_at TEXT, sort_order INTEGER NOT NULL); INSERT INTO tasks VALUES (1, 'Existing task', 0, NULL, 0);").unwrap();
            initialize(&db).unwrap();
            insert_task(&db, "  Another task  ", None).unwrap();
            assert!(insert_task(&db, "   ", None).is_err());
            assert!(insert_task(&db, &"x".repeat(201), None).is_err());
            update_row(&db, 1, "Existing task", true, Some("2026-12-13T17:00")).unwrap();
        }
        {
            let mut db = Connection::open(&path).unwrap();
            initialize(&db).unwrap();
            let tasks = read_tasks(&db).unwrap();
            assert_eq!(tasks.len(), 2);
            assert_eq!(tasks[0].title, "Existing task");
            assert!(tasks[0].completed);
            assert_eq!(tasks[0].due_at.as_deref(), Some("2026-12-13T17:00"));
            assert_eq!(tasks[1].title, "Another task");
            assert!(update_row(&db, 1234, "Missing", false, None).is_err());
            reorder_rows(&mut db, &[tasks[1].id, tasks[0].id]).unwrap();
            assert_eq!(read_tasks(&db).unwrap()[0].title, "Another task");
            db.execute("DELETE FROM tasks WHERE id = ?1", [tasks[1].id])
                .unwrap();
            assert_eq!(read_tasks(&db).unwrap().len(), 1);
        }
        std::fs::remove_file(path).unwrap();
    }
}
