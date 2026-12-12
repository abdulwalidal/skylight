# Skylight

A small desktop to-do widget for Windows and Linux, designed to bring a little calm to your day.

![The Skylight widget with sample tasks](docs/widget.png)

Skylight is in early development. You can add, edit, complete, reorder and delete tasks, set due times, and keep your list locally between launches. The sky and quick-add shortcut are planned features.

## Try it

Install Node.js 20.19+ or 22.12+ and stable Rust, then install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
npm ci
npm run tauri dev
```

Drag the sky to move the widget. Use the system tray to show, hide or quit it. On Linux, the tray needs AppIndicator support and Wayland may limit window positioning and always-on-top behavior.

Follow the [roadmap](https://github.com/abdulwalidal/skylight/issues) or try the [website preview](https://awstudios.dev/skylight).
