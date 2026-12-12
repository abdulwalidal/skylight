import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

type Desktop = { top: boolean; large: boolean; shortcut: string };
type Snapshot = [Desktop, boolean, boolean, boolean];
export function Preferences() {
  const [desktop, setDesktop] = useState<Snapshot>();
  const [calendar, setCalendar] = useState<[number, boolean]>();
  const [shortcut, setShortcut] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    const [d, c] = await Promise.all([
      invoke<Snapshot>("desktop_settings"),
      invoke<[number, boolean]>("calendar_settings"),
    ]);
    setDesktop(d);
    setCalendar(c);
    setShortcut(d[0].shortcut);
  }
  useEffect(() => {
    void load().catch((e) => setError(String(e)));
    const stop = listen(
      "preferences-changed",
      () => void load().catch((e) => setError(String(e))),
    );
    return () => {
      void stop.then((fn) => fn()).catch(() => {});
    };
  }, []);
  async function change(command: string, args: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await invoke(command, args);
      await load();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  if (!desktop || !calendar)
    return <p role="status">{error || "Loading settings…"}</p>;
  const [prefs, startup, registered, wayland] = desktop;
  const save = (update: Partial<Desktop>) =>
    change("save_desktop", {
      next: { ...prefs, ...update },
      retryShortcut: update.shortcut !== undefined,
    });
  return (
    <fieldset className="preferences" disabled={busy}>
      <legend className="sr-only">Widget preferences</legend>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <label>
        Large widget
        <input
          type="checkbox"
          checked={prefs.large}
          onChange={(e) => void save({ large: e.target.checked })}
        />
      </label>
      <label>
        Always on top
        <input
          type="checkbox"
          disabled={wayland}
          checked={prefs.top}
          onChange={(e) => void save({ top: e.target.checked })}
        />
      </label>
      <label>
        Launch at sign-in
        <input
          type="checkbox"
          checked={startup}
          onChange={(e) =>
            void change("startup", { enabled: e.target.checked })
          }
        />
      </label>
      <label>
        Day starts at
        <select
          value={calendar[0]}
          onChange={(e) =>
            void change("set_calendar", {
              hour: Number(e.target.value),
              carry: calendar[1],
            })
          }
        >
          {Array.from({ length: 24 }, (_, i) => (
            <option key={i} value={i}>
              {String(i).padStart(2, "0")}:00
            </option>
          ))}
        </select>
      </label>
      <label>
        Carry open tasks forward
        <input
          type="checkbox"
          checked={calendar[1]}
          onChange={(e) =>
            void change("set_calendar", {
              hour: calendar[0],
              carry: e.target.checked,
            })
          }
        />
      </label>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save({ shortcut: shortcut.trim() });
        }}
      >
        <label>
          Quick-add shortcut
          <input
            value={shortcut}
            disabled={wayland}
            onChange={(e) => setShortcut(e.target.value)}
          />
        </label>
        <button disabled={wayland || !shortcut.trim()}>Set shortcut</button>
      </form>
      {!registered && (
        <p>Use Quick add in the tray while the shortcut is unavailable.</p>
      )}
      {wayland && (
        <p>
          Your compositor controls window placement and stacking on Wayland.
        </p>
      )}
      <button
        type="button"
        onClick={() =>
          void invoke("quit_widget").catch((e) => setError(String(e)))
        }
      >
        Quit Skylight
      </button>
    </fieldset>
  );
}
