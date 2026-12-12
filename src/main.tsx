import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke } from '@tauri-apps/api/core';
import './styles.css';

type Task = { id: number; title: string; completed: boolean; due_at: string | null };

function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');

  async function refresh() {
    setTasks(await invoke<Task[]>('list_tasks'));
  }

  useEffect(() => {
    refresh().catch((reason) => setError(String(reason)));
  }, []);

  async function run(command: string, args: Record<string, unknown>) {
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
      setBusy(false);
    }
  }

  function save(task: Task, changes: Partial<Task>) {
    const next = { ...task, ...changes };
    return run('update_task', { id: next.id, title: next.title, completed: next.completed, dueAt: next.due_at });
  }

  return (
    <main className="widget">
      <header className="sky" data-tauri-drag-region>
        <h1 data-tauri-drag-region>Skylight</h1>
      </header>
      <section className="tasks" aria-labelledby="tasks-heading">
        <h2 id="tasks-heading">Tasks</h2>
        <form onSubmit={async (event) => {
          event.preventDefault();
          if (await run('add_task', { title })) setTitle('');
        }}>
          <input aria-label="New task" maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add a task" />
          <button disabled={busy || !title.trim()} type="submit">Add</button>
        </form>
        {error && <p role="alert">{error}</p>}
        <ul>
          {tasks.map((task, index) => (
            <li key={task.id}>
              <input type="checkbox" aria-label={`Complete ${task.title}`} checked={task.completed} disabled={busy} onChange={(event) => void save(task, { completed: event.target.checked })} />
              {editing === task.id ? (
                <form onSubmit={async (event) => {
                  event.preventDefault();
                  if (await save(task, { title: draft })) setEditing(null);
                }}>
                  <input aria-label="Edit task" value={draft} maxLength={200} onChange={(event) => setDraft(event.target.value)} autoFocus />
                  <button disabled={busy}>Save</button>
                  <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                </form>
              ) : <span className={task.completed ? 'done' : ''} onDoubleClick={() => { setDraft(task.title); setEditing(task.id); }}>{task.title}</span>}
              <div className="task-actions">
                <button disabled={busy} onClick={() => { setDraft(task.title); setEditing(task.id); }}>Edit</button>
                <input type="datetime-local" aria-label={`Due time for ${task.title}`} value={task.due_at ?? ''} disabled={busy} onChange={(event) => void save(task, { due_at: event.target.value || null })} />
                <button disabled={busy || index === 0} aria-label={`Move ${task.title} up`} onClick={() => {
                  const ids = tasks.map((item) => item.id);
                  [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
                  void run('reorder_tasks', { ids });
                }}>↑</button>
                <button disabled={busy} onClick={() => void run('delete_task', { id: task.id })}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
