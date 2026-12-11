# Skylight

Skylight is a planned desktop to-do widget for Windows and Linux. It pairs a small task list with an animated sky that follows your local time. Open tasks bring clouds, completing tasks clears them, and two or more overdue tasks bring a light drizzle.

The first release is designed to work offline, with tasks stored locally and a global shortcut for adding them.

## Run the desktop shell

Install Node.js 20.19+ (or 22.12+) and stable Rust. On Windows, install the MSVC C++ Build Tools and WebView2. On Linux, install WebKitGTK 4.1, the AppIndicator development library, and the other packages for your distribution. [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)

```sh
npm ci
npm run tauri dev
```

Drag the sky header to move the widget. Use the tray icon to show, hide, or quit Skylight. Your Linux desktop needs AppIndicator support to show the tray icon. On Wayland, the compositor controls whether the widget can stay above other windows.
