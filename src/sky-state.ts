/** Data needed to calculate the sky, independent of storage and rendering. */
export type SkyTask = {
  dayKey: string;
  completedAt: number | null;
  dueAt: number | null;
  deleted?: boolean;
};

export type SkySettings = {
  dayStartHour: number;
  carryOver: boolean;
};

export type SkyState = {
  dayKey: string;
  phase: "night" | "dawn" | "day" | "golden-hour" | "sunset";
  openTasks: number;
  visibleClouds: number;
  overdueTasks: number;
  rain: boolean;
  haze: boolean;
  clear: boolean;
  emptyDay: boolean;
  completedToday: number;
};

/** A local calendar day starts at the configured hour, rather than midnight. */
export function dayKeyAt(now: Date, dayStartHour: number): string {
  if (
    !Number.isInteger(dayStartHour) ||
    dayStartHour < 0 ||
    dayStartHour > 23
  ) {
    throw new RangeError("Day start hour must be an integer from 0 to 23.");
  }
  if (!Number.isFinite(now.getTime())) throw new RangeError("Invalid date.");
  const day = new Date(now);
  if (day.getHours() < dayStartHour) day.setDate(day.getDate() - 1);
  const year = day.getFullYear();
  const month = String(day.getMonth() + 1).padStart(2, "0");
  const date = String(day.getDate()).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

export const phases = [
  { minute: 0, name: "night" },
  { minute: 300, name: "dawn" },
  { minute: 420, name: "day" },
  { minute: 990, name: "golden-hour" },
  { minute: 1080, name: "sunset" },
  { minute: 1200, name: "night" },
] as const;

export function phaseAt(now: Date): SkyState["phase"] {
  const minute = now.getHours() * 60 + now.getMinutes();
  return [...phases].reverse().find((phase) => phase.minute <= minute)!.name;
}

export function skyWeather(openTasks: number, overdueTasks: number) {
  return { visibleClouds: Math.min(openTasks, 8), rain: overdueTasks >= 2 };
}

/** Compute weather and time independently so a renderer can animate between states. */
export function computeSkyState(
  tasks: readonly SkyTask[],
  now: Date,
  settings: SkySettings,
): SkyState {
  const dayKey = dayKeyAt(now, settings.dayStartHour);
  const phase = phaseAt(now);

  const available = tasks.filter((task) => !task.deleted);
  const open = available.filter(
    (task) =>
      task.completedAt === null &&
      (task.dayKey === dayKey || (settings.carryOver && task.dayKey < dayKey)),
  );
  const completedToday = available.filter(
    (task) =>
      task.completedAt !== null &&
      task.completedAt <= now.getTime() &&
      dayKeyAt(new Date(task.completedAt), settings.dayStartHour) === dayKey,
  ).length;
  const overdueTasks = open.filter(
    (task) => task.dueAt !== null && task.dueAt < now.getTime(),
  ).length;
  const emptyDay =
    open.length === 0 &&
    completedToday === 0 &&
    !available.some((task) => task.dayKey === dayKey);

  return {
    dayKey,
    phase,
    ...currentWeather(open.length, overdueTasks, completedToday, emptyDay),
  };
}

/** SQLite hands the widget only the active day's rows after rollover. */
export function currentWeather(
  openTasks: number,
  overdueTasks: number,
  completedToday: number,
  emptyDay = openTasks === 0 && completedToday === 0,
) {
  return {
    openTasks,
    overdueTasks,
    completedToday,
    emptyDay,
    ...skyWeather(openTasks, overdueTasks),
    haze: completedToday === 0,
    clear: openTasks === 0 && completedToday > 0,
  };
}
