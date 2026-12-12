import { useEffect, useRef, useState } from "react";
import { phaseAt, phases, currentWeather } from "./sky-state";

const palettes = {
  night: ["#172747", "#8885aa", "#596587", "#374a65", "#637992", "#243d4c"],
  dawn: ["#9696c7", "#ffd3ac", "#bb98a4", "#897e95", "#c4aaa8", "#566d77"],
  day: ["#68a5ca", "#e3eee1", "#98b9bb", "#749999", "#a9ccd0", "#426d70"],
  "golden-hour": [
    "#95b8c6",
    "#ffe2a2",
    "#c2ae99",
    "#969b83",
    "#c7c7a3",
    "#616f61",
  ],
  sunset: ["#81799e", "#ffbc91", "#bd8b94", "#8e7488", "#ba969c", "#535e72"],
};

function draw(canvas: HTMLCanvasElement, now: Date, completed: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
  ctx.scale(canvas.width / 300, canvas.height / 150);
  const minute = now.getHours() * 60 + now.getMinutes();
  const index = phases.reduce(
    (last, phase, i) => (phase.minute <= minute ? i : last),
    0,
  );
  const phase = phases[index];
  const previous = phases[Math.max(0, index - 1)];
  const mix = Math.min(1, (minute - phase.minute) / 20);
  const colors = palettes[phase.name].map((color, i) => {
    const from = palettes[previous.name][i];
    const channels = [1, 3, 5].map((offset) => {
      const a = parseInt(from.slice(offset, offset + 2), 16);
      return Math.round(
        a + (parseInt(color.slice(offset, offset + 2), 16) - a) * mix,
      );
    });
    return "rgb(" + channels.join(",") + ")";
  });
  const gradient = ctx.createLinearGradient(0, 0, 0, 112);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(1, colors[1]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 300, 150);
  const night =
    (previous.name === "night" ? 1 - mix : 0) +
    (phase.name === "night" ? mix : 0);
  ctx.globalAlpha = night;
  ctx.fillStyle = "#fff5da";
  for (let i = 0; i < (completed || 8); i++)
    ctx.fillRect((i * 79.37 + 13) % 297, (i * 37 + 6) % 76, 1, 1);
  ctx.globalAlpha = 1;
  const height = 48 + 18 * Math.cos(((minute - 360) * Math.PI) / 720);
  ctx.beginPath();
  ctx.arc(233, height, 13, 0, Math.PI * 2);
  ctx.fillStyle = "#fff0cb";
  ctx.fill();
  ctx.globalAlpha = night * 0.35;
  ctx.fillStyle = "#a0a8ae";
  for (const [dx, dy, radius] of [
    [-4, 4, 3],
    [4, -5, 2.5],
    [6, 3, 1.5],
  ]) {
    ctx.beginPath();
    ctx.arc(233 + dx, height + dy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  function shape(path: string, color: string) {
    ctx!.fillStyle = color;
    ctx!.fill(new Path2D(path));
  }
  shape(
    "M0 93 Q30 86 57 67 Q64 62 72 69 L111 89 Q137 76 151 64 Q158 59 167 65 L213 89 Q253 64 276 73 L300 84 V150 H0Z",
    colors[2],
  );
  shape(
    "M0 79 Q33 81 66 97 Q104 111 137 96 Q171 80 205 95 Q246 101 300 78 V150 H0Z",
    colors[3],
  );
  shape("M0 109 Q81 105 144 108 Q202 111 300 99 V150 H0Z", colors[4]);
  ctx.fillStyle = "#ffffff55";
  for (let i = 0; i < 8; i++)
    ctx.fillRect(212 + ((i * 13) % 30), 110 + i * 2.9, 4 + i, 0.8);
  shape(
    "M0 111 Q22 110 53 122 Q85 134 130 136 Q78 139 56 150 H0Z M300 119 Q280 122 259 133 Q243 140 211 150 H300Z",
    colors[5],
  );
  for (const [x, y, h] of [
    [9, 115, 26],
    [17, 115, 18],
    [33, 119, 13],
    [287, 125, 18],
    [295, 123, 24],
  ]) {
    shape(
      "M" +
        x +
        " " +
        (y - h) +
        " l" +
        -h * 0.24 +
        " " +
        h * 0.75 +
        " h" +
        h * 0.12 +
        " l" +
        -h * 0.17 +
        " " +
        h * 0.25 +
        " h" +
        h * 0.58 +
        " l" +
        -h * 0.17 +
        " " +
        -h * 0.25 +
        " h" +
        h * 0.12 +
        "Z",
      colors[5],
    );
  }
}

export function Landscape({
  openTasks,
  completed,
}: {
  completed: number;
  openTasks: { due_at: string | null }[];
}) {
  const [now, setNow] = useState(() => new Date());
  const [moving, setMoving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) setNow(new Date());
    };
    const timer = window.setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  useEffect(() => {
    const element = canvas.current!;
    const paint = () => draw(element, now, completed);
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(element);
    return () => observer.disconnect();
  }, [now, completed]);
  const phase = phaseAt(now);
  const overdue = openTasks.filter(
    (t) => t.due_at && Date.parse(t.due_at) < now.getTime(),
  ).length;
  const {
    rain: raining,
    visibleClouds,
    emptyDay,
  } = currentWeather(openTasks.length, overdue, completed);
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      clearTimeout(timer);
      setMoving(!document.hidden);
      if (!document.hidden)
        timer = window.setTimeout(() => setMoving(false), 2400);
    };
    wake();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [visibleClouds, overdue, phase]);
  const weather = raining
    ? "Light rain"
    : emptyDay
      ? "Light clouds"
      : openTasks.length
        ? "Cloudy"
        : "Clear";
  return (
    <>
      <canvas className="landscape" ref={canvas} aria-hidden="true" />
      <div
        className="weather"
        data-resting={!moving || undefined}
        aria-hidden="true"
      >
        {Array.from({ length: 8 }, (_, i) => (
          <i
            key={i}
            className={
              "cloud-slot" +
              (i < (emptyDay ? 1 : visibleClouds) ? " visible" : "")
            }
            style={{
              left: 9 + ((i * 31) % 84) + "%",
              top: 14 + ((i * 17) % 40) + "%",
            }}
          >
            <i
              className={"cloud" + (i < overdue ? " overdue" : "")}
              style={{ animationDelay: -i * 3 + "s" }}
            />
          </i>
        ))}
        {raining && <div className="rain" />}
      </div>
      <div className="sky-label" data-tauri-drag-region>
        <h1 data-tauri-drag-region>Skylight</h1>
        <span className="sky-caption" data-tauri-drag-region>
          {phase === "golden-hour"
            ? "Golden hour"
            : phase[0].toUpperCase() + phase.slice(1)}{" "}
          · {weather}
        </span>
      </div>
    </>
  );
}
