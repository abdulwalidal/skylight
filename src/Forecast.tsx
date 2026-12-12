import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { dayKeyAt } from "./sky-state";

type Day = { day: string; open: number; completed: number };
export function Forecast() {
  const [days, setDays] = useState<Day[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden)
        void invoke<Day[]>("weekly_forecast")
          .then((next) => {
            setDays(next);
            setError("");
          })
          .catch((e) => setError(String(e)));
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!days.length) return <p>Loading week…</p>;
  const today = days[days.length - 1].day;
  return (
    <ol className="week">
      {Array.from({ length: 7 }, (_, i) => {
        const date = new Date(today + "T12:00");
        date.setDate(date.getDate() - 6 + i);
        const day = days.find((d) => d.day === dayKeyAt(date, 0));
        const label = !day
          ? "No history"
          : day.open
            ? day.open + " open"
            : day.completed
              ? "All clear"
              : "Quiet day";
        return (
          <li key={i}>
            <time>
              {date.toLocaleDateString(undefined, {
                weekday: "short",
                day: "numeric",
              })}
            </time>
            <span>
              <i aria-hidden="true">
                {!day ? "–" : day.open ? "☁" : day.completed ? "☀" : "◌"}
              </i>{" "}
              {label}
              {day && day.completed > 0 && " · " + day.completed + " done"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
