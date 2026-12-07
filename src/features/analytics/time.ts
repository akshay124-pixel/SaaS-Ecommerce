/** Timezone helpers (pure). Timestamps are stored in UTC; reports are bucketed in the store's zone. */

/** Offset of `tz` from UTC at the given instant, in minutes (e.g. Asia/Kolkata → +330). */
export function tzOffsetMinutes(instant: Date, tz: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const parts = Object.fromEntries(dtf.formatToParts(instant).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return Math.round((asUtc - instant.getTime()) / 60000);
}

/** UTC instant of local midnight for a YYYY-MM-DD date in `tz`. */
export function zonedDayStart(day: string, tz: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let offset = tzOffsetMinutes(new Date(guess), tz);
  // Re-evaluate once around DST boundaries.
  offset = tzOffsetMinutes(new Date(guess - offset * 60000), tz);
  return new Date(guess - offset * 60000);
}

/** Today's date (YYYY-MM-DD) in `tz`. */
export function zonedToday(tz: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.UTC(...(to.split("-").map(Number).map((v, i) => (i === 1 ? v - 1 : v)) as [number, number, number])) - Date.UTC(...(from.split("-").map(Number).map((v, i) => (i === 1 ? v - 1 : v)) as [number, number, number]))) / 86400000);
}

export type DateRange = { from: string; to: string }; // inclusive local days

/** Resolves a preset or explicit range into local days + UTC instants + the previous period. */
export function resolveRange(input: { preset?: string; from?: string; to?: string }, tz: string, now = new Date()) {
  const today = zonedToday(tz, now);
  const presets: Record<string, number> = { "7d": 7, "30d": 30, "90d": 90, "12m": 365 };
  let from: string;
  let to: string;
  const valid = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (valid(input.from) && valid(input.to) && input.from! <= input.to!) {
    from = input.from!;
    to = input.to! > today ? today : input.to!;
    if (daysBetween(from, to) > 730) from = addDays(to, -730);
  } else {
    const n = presets[input.preset ?? "30d"] ?? 30;
    to = today;
    from = addDays(today, -(n - 1));
  }
  const len = daysBetween(from, to) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(len - 1));
  return {
    from,
    to,
    days: len,
    start: zonedDayStart(from, tz),
    end: zonedDayStart(addDays(to, 1), tz),
    prev: { from: prevFrom, to: prevTo, start: zonedDayStart(prevFrom, tz), end: zonedDayStart(from, tz) },
    granularity: (len > 120 ? "month" : len > 45 ? "week" : "day") as "day" | "week" | "month",
  };
}

export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
