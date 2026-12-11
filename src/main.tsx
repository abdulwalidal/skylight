import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

function App() {
  return (
    <main className="widget">
      <header className="sky" data-tauri-drag-region>
        <h1 data-tauri-drag-region>Skylight</h1>
      </header>
      <section className="tasks" aria-labelledby="tasks-heading">
        <h2 id="tasks-heading">Today</h2>
        <p>Task controls are coming next.</p>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
