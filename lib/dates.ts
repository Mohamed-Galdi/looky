// Absolute UTC instant of local midnight (00:00:00) in the app's configured
// timezone. Used for the "today" date filter on the jobs list.
function zonedToUtc(date: Date, timeZone: string): Date {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  let candidate = date;
  for (let i = 0; i < 3; i++) {
    const parts = dtf.formatToParts(candidate);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    const next = new Date(
      Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"))
    );
    if (next.getTime() === candidate.getTime()) return next;
    candidate = next;
  }
  return candidate;
}

export function startOfTodayUtc(timeZone: string): Date {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return zonedToUtc(new Date(Date.UTC(get("year"), get("month") - 1, get("day"))), timeZone);
}
