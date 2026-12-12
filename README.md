# Skylight

Skylight is a little desktop task list with a view. A lake and hills sit above your tasks. The light follows your local clock, from dawn through sunset to a starry night.

![Skylight running on Linux with a landscape above a sample task list](docs/widget.png)

**Try it.** Add a task and a cloud drifts into view. Check it off and the cloud fades away. Click Undo to bring the task back. Two overdue tasks bring light rain. Skylight shows up to eight clouds and respects your system’s reduced-motion preference.

**Capture a task from anywhere.** Press **Ctrl+Shift+Space** and type something like `Stretch @2h`. Use **Week** to look back over the last seven days, or **Compact** to keep just the sky and open count on screen.

**Make it yours.** Click a task title to rename it, set a due time, change its order, or delete it. Your list stays on your computer between launches. Drag the sky to move the widget, or use the tray to hide and reopen it.

[Watch the short desktop demo](docs/demo.gif)

## Run the desktop app

Skylight is in development for Windows and Linux. To run it from this checkout, install Node.js 22.12+ and stable Rust, then follow the [Tauri setup guide for your OS](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run tauri dev
```

On Linux, the tray needs AppIndicator support. Wayland compositors may limit window placement and always-on-top behavior.

[Read the short guide](docs/guide.md) · [Try the website preview](https://awstudios.dev/skylight) · [See what’s being built](https://github.com/abdulwalidal/skylight/issues)
