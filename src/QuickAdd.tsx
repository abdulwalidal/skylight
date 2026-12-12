import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { parseCapture } from "./capture";

export function QuickAdd() {
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () =>
    invoke("finish_capture").catch((e) => setError(String(e)));
  return (
    <main className="capture">
      <h1>Quick add</h1>
      <form
        className="add-form"
        onKeyDown={(e) => {
          if (e.key === "Escape" && !busy) void close();
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !title.trim()) return;
          setBusy(true);
          try {
            await invoke("add_task", parseCapture(title));
            setTitle("");
            await close();
          } catch (reason) {
            setError(String(reason));
          } finally {
            setBusy(false);
          }
        }}
      >
        <input
          autoFocus
          aria-label="New task"
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Task name or task @5pm"
        />
        <button
          className="primary"
          disabled={busy || !title.trim()}
          aria-label="Add task"
        >
          +
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
