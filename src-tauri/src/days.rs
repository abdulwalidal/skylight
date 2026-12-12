use rusqlite::{params, Connection};
use serde::Serialize;

#[derive(Serialize)]
pub struct Day {
    day: String,
    open: i64,
    completed: i64,
}

pub fn migrate(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS calendar (
        id INTEGER PRIMARY KEY CHECK(id=1), day TEXT, hour INTEGER NOT NULL DEFAULT 0,
        carry INTEGER NOT NULL DEFAULT 1);
        INSERT OR IGNORE INTO calendar(id) VALUES(1);
        CREATE TABLE IF NOT EXISTS history(day TEXT PRIMARY KEY, open INTEGER NOT NULL, completed INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS archive(day TEXT NOT NULL, title TEXT NOT NULL, completed INTEGER NOT NULL,
          due_at TEXT, sort_order INTEGER NOT NULL);")
}

pub fn today(db: &Connection) -> rusqlite::Result<String> {
    db.query_row(
        "SELECT date('now','localtime',printf('-%d hours',hour)) FROM calendar WHERE id=1",
        [],
        |row| row.get(0),
    )
}

// The caller holds an immediate transaction covering rollover and the task command.
pub fn advance(db: &Connection, today: &str) -> rusqlite::Result<()> {
    let (last, carry): (Option<String>, bool) =
        db.query_row("SELECT day, carry FROM calendar WHERE id=1", [], |r| {
            Ok((r.get(0)?, r.get(1)?))
        })?;
    if let Some(mut day) = last {
        if day.as_str() >= today {
            return Ok(());
        }
        while day.as_str() < today {
            db.execute(
                "INSERT INTO history SELECT ?1, COUNT(*) FILTER (WHERE completed=0),
                COUNT(*) FILTER (WHERE completed<>0) FROM tasks",
                [&day],
            )?;
            db.execute(
                "INSERT INTO archive SELECT ?1,title,completed,due_at,sort_order FROM tasks
                WHERE completed<>0 OR NOT ?2",
                params![day, carry],
            )?;
            db.execute("DELETE FROM tasks WHERE completed<>0 OR NOT ?1", [carry])?;
            day = db.query_row("SELECT date(?1,'+1 day')", [&day], |r| r.get(0))?;
        }
    }
    db.execute("UPDATE calendar SET day=?1 WHERE id=1", [today])?;
    Ok(())
}

pub fn week(db: &Connection) -> rusqlite::Result<Vec<Day>> {
    let mut query = db.prepare(
        "SELECT day, open, completed FROM history
        WHERE day >= date((SELECT day FROM calendar),'-6 days')
        UNION ALL SELECT (SELECT day FROM calendar), COUNT(*) FILTER (WHERE completed=0),
        COUNT(*) FILTER (WHERE completed<>0) FROM tasks ORDER BY day",
    )?;
    let rows = query.query_map([], |r| {
        Ok(Day {
            day: r.get(0)?,
            open: r.get(1)?,
            completed: r.get(2)?,
        })
    })?;
    rows.collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn legacy_rows_roll_over_once_and_keep_order_across_absent_days() {
        let db = Connection::open_in_memory().unwrap();
        super::super::tasks::initialize(&db).unwrap();
        db.execute_batch(
            "INSERT INTO tasks VALUES(2,'B',0,NULL,1),(1,'A',0,NULL,0),(3,'Done',1,NULL,2)",
        )
        .unwrap();
        migrate(&db).unwrap();
        advance(&db, "2026-01-31").unwrap();
        advance(&db, "2026-02-03").unwrap();
        advance(&db, "2026-02-03").unwrap();
        let week = week(&db).unwrap();
        assert_eq!(week.len(), 4);
        assert_eq!((week[0].open, week[0].completed), (2, 1));
        assert_eq!((week[2].open, week[2].completed), (2, 0));
        let titles: String = db
            .query_row(
                "SELECT group_concat(title) FROM (SELECT title FROM tasks ORDER BY sort_order)",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(titles, "A,B");
        db.execute("UPDATE calendar SET carry=0", []).unwrap();
        advance(&db, "2026-02-05").unwrap();
        assert_eq!(
            db.query_row("SELECT count(*) FROM archive", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            3
        );
        assert_eq!(self::week(&db).unwrap().last().unwrap().open, 0);
    }
}
