import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke } from '@tauri-apps/api/core';
import './styles.css';

type Task = { id: number; title: string; completed: boolean; due_at: string | null };

function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [due, setDue] = useState('');
  const operation = useRef(false);

  async function refresh() {
    setTasks(await invoke<Task[]>('list_tasks'));
  }

  useEffect(() => {
    void refresh().catch((reason) => setError(String(reason)));
  }, []);

  async function run(command: string, args: Record<string, unknown>) {
    if (operation.current) return false;
    operation.current = true;
    setBusy(true);
    setError('');
    try {
      await invoke(command, args);
      await refresh();
      return true;
    } catch (reason) {
      setError(String(reason));
      return false;
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  function save(task: Task, changes: Partial<Task>) {
    const next = { ...task, ...changes };
    return run('update_task', { id: next.id, title: next.title, completed: next.completed, dueAt: next.due_at });
  }

  function openDetails(task: Task) {
    setSelected(task.id);
    setDraft(task.title);
    setDue(task.due_at ?? '');
  }

  const current = tasks.find((task) => task.id === selected);
  const open = tasks.filter((task) => !task.completed);
  const completed = tasks.filter((task) => task.completed);

  function move(task: Task, direction: number) {
    const ids = tasks.map((item) => item.id);
    const index = ids.indexOf(task.id);
    const other = index + direction;
    if (other < 0 || other >= ids.length) return;
    [ids[index], ids[other]] = [ids[other], ids[index]];
    void run('reorder_tasks', { ids });
  }

  function row(task: Task) {
    return (
      <li key={task.id} className="task-row">
        <input type="checkbox" aria-label={`${task.completed ? 'Reopen' : 'Complete'} ${task.title}`} checked={task.completed} disabled={busy} onChange={(event) => void save(task, { completed: event.target.checked })} />
        <button className={`task-title ${task.completed ? 'done' : ''}`} type="button" onClick={() => openDetails(task)} aria-label={`Edit ${task.title}`}>
          <span>{task.title}</span>
          {task.due_at && <small>{new Date(task.due_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small>}
        </button>
      </li>
    );
  }

  return (
    <main className="widget">
      <header className="sky" data-tauri-drag-region>
        <h1 data-tauri-drag-region>Skylight</h1>
        <span className="sky-caption" data-tauri-drag-region>A little space for your day</span>
      </header>
      <section className="tasks" aria-labelledby="tasks-heading">
        <div className="section-heading"><h2 id="tasks-heading">Your tasks</h2><span>{open.length} open</span></div>
        {error && <p role="alert" className="error">{error}</p>}
        {current ? (
          <form className="editor" onSubmit={async (event) => {
            event.preventDefault();
            if (await save(current, { title: draft, due_at: due || null })) setSelected(null);
          }} onKeyDown={(event) => { if (event.key === 'Escape') setSelected(null); }}>
            <label>Task<input value={draft} maxLength={200} onChange={(event) => setDraft(event.target.value)} autoFocus /></label>
            <label>Due date and time<input type="datetime-local" value={due} onChange={(event) => setDue(event.target.value)} /></label>
            <div className="editor-actions">
              <button type="button" disabled={busy || tasks[0]?.id === current.id} onClick={() => move(current, -1)}>Move up</button>
              <button type="button" disabled={busy || tasks[tasks.length - 1]?.id === current.id} onClick={() => move(current, 1)}>Move down</button>
              <button type="button" disabled={busy} onClick={async () => { if (await run('delete_task', { id: current.id })) setSelected(null); }}>Delete</button>
              <button type="button" onClick={() => setSelected(null)}>Cancel</button>
              <button className="primary" disabled={busy || !draft.trim()}>Save</button>
            </div>
          </form>
        ) : (
          <>
            <div className="task-list">
              {tasks.length === 0 && <p className="empty">A clear space. Add your first task below.</p>}
              <ul>{open.map(row)}</ul>
              {completed.length > 0 && <details><summary>Completed ({completed.length})</summary><ul>{completed.map(row)}</ul></details>}
            </div>
            <form className="add-form" onSubmit={async (event) => {
              event.preventDefault();
              if (await run('add_task', { title })) setTitle('');
            }}>
              <input aria-label="New task" maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add a task…" />
              <button type="submit" className="primary" disabled={busy || !title.trim()} aria-label="Add task">+</button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
