# Getting started with Skylight

Start Skylight to open the floating task list. Drag the sky to position it. Click **Compact** to show a small sky with the number of open tasks. Click **Expand** to return.

## Capture and organize

- Type a task and press **Enter**. Try `Read a chapter @5pm`, `Call Sam @17:00`, or `Stretch @2h`. A clock time that has passed means tomorrow. Unrecognized suffixes stay in the title.
- Press **Ctrl+Shift+Space** from another app to open Quick add. Enter saves and closes it. Escape discards the draft. The tray also has **Quick add**.
- Tab to a task’s circle and press **Space** to complete it. **Undo** restores the most recent completion. Expand **Completed** to reopen an older task.
- Select a title to edit its text or due time. Save with the **Save** button, or cancel with **Escape**. Drag rows within their group to reorder, or use **Move up** and **Move down** in the editor.

## Your sky and week

One cloud appears per open task, up to eight. Two overdue tasks bring rain. At night, each completion adds a star. A quiet day has a few ambient stars and light cloud cover. Open **Week** for a seven-day history. Days before you started using Skylight say **No history**.

In **Settings**, choose the hour your day begins and whether unfinished tasks carry forward. At rollover, Skylight archives the completed tasks and saves a daily summary. When carry-over is off, open tasks are archived too. If the app was closed, it catches up next time you open it. Legacy task lists become the first tracked day.

## Desktop controls

Settings also offers a larger widget, always-on-top, launch at sign-in and a configurable quick-add shortcut. The tray has Show, Hide, Settings and Quit. You can also quit directly from Settings. If a shortcut is unavailable, try a different modifier combination or use Quick add from the tray. System reduced motion keeps the scene still and fades clouds.

On Linux, enable an AppIndicator tray host if the icon is missing. Wayland delegates stacking and placement to the compositor. Use its window rules if needed. Native global shortcuts can be unavailable there. The task list and in-widget controls still work.

![Skylight recording showing a task completion and the seven-day view](demo.gif)

## Local data and recovery

Skylight stores its SQLite database, named `skylight.sqlite`, under the application data directory.

| Platform | Default folder |
| --- | --- |
| Windows | `%APPDATA%\app.skylight.widget` |
| Linux | `$XDG_DATA_HOME/app.skylight.widget`, normally `~/.local/share/app.skylight.widget` |

To make a backup, quit Skylight from the tray and copy the application data folder. To restore, quit, keep a copy of the current folder, then replace it with your backup. If a database error appears, check free space and write access before restarting. A database created by a newer Skylight version requires that version or later.

See the [README](../README.md) for source setup and the [releases page](https://github.com/abdulwalidal/skylight/releases) for published packages.
