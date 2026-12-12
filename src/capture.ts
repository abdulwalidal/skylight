/** Recognize only a final time token following a nonempty title. */
export function parseCapture(input: string, now = new Date()) {
  const literal = { title: input.trim(), dueAt: null as string | null };
  const match = /^(.+?)\s+@(\d{1,2})(?:(am|pm)|:(\d{2})|(h))$/i.exec(
    literal.title,
  );
  if (!match) return literal;
  const hour = Number(match[2]);
  const minute = Number(match[4] ?? 0);
  const due = new Date(now);
  if (match[5]) {
    if (!hour) return literal;
    due.setTime(now.getTime() + hour * 3600000);
  } else {
    if (minute > 59 || (match[3] ? hour < 1 || hour > 12 : hour > 23))
      return literal;
    const localHour = match[3]
      ? (hour % 12) + (match[3].toLowerCase() === "pm" ? 12 : 0)
      : hour;
    due.setHours(localHour, minute, 0, 0);
    if (due <= now) {
      due.setDate(due.getDate() + 1);
      due.setHours(localHour, minute, 0, 0);
    }
  }
  const pad = (v: number) => String(v).padStart(2, "0");
  return {
    title: match[1].trimEnd(),
    dueAt: `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}T${pad(due.getHours())}:${pad(due.getMinutes())}`,
  };
}
