/* Your year in squares.
 *
 * A personal blog we were pointed at (Kurt Liao's) opened with the one thing a personal site can
 * show that a dashboard cannot: a year of small marks — "21 posts in 2022", a calendar of days, and
 * a month-by-month list underneath. The idea is old (GitHub's contribution graph) and it is worth
 * taking because it answers a question every maker asks and few tools answer honestly: *did I
 * actually make anything this month?*
 *
 * The code is ours and so is the arithmetic, which is the part that is easy to get wrong:
 *   · the window is the last 365 days, aligned to whole weeks so the grid is rectangular;
 *   · a day in the future is not a hole in your year — it is simply not drawn yet;
 *   · a streak is consecutive days with something made, counted in local dates, not timestamps;
 *   · the levels are thresholds, not percentiles, so the colours mean the same thing every day.
 */

export type DayCount = { day: string; count: number };

export type Cell = {
  /** YYYY-MM-DD, or "" for the padding that makes the first week rectangular */
  day: string;
  count: number;
  /** 0 none, 1 light … 4 busy */
  level: 0 | 1 | 2 | 3 | 4;
  future: boolean;
  /** the first day of a month, so the grid can print a label above it */
  monthStart: boolean;
};

export type MonthTotal = { key: string; label: string; count: number; days: number };

export type Year = {
  /** weeks, each Monday → Sunday */
  weeks: Cell[][];
  months: { label: string; week: number }[];
  monthTotals: MonthTotal[];
  total: number;
  activeDays: number;
  longestStreak: number;
  currentStreak: number;
  busiest: { day: string; count: number } | null;
  /** the window that was drawn, inclusive */
  from: string;
  to: string;
  /** true when nothing at all was made in the window */
  empty: boolean;
};

const DAY = 86_400_000;

/** YYYY-MM-DD from a date, in UTC (the day keys from the database are dates, not instants). */
export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function levelOf(count: number): Cell["level"] {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function startOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Monday-based offset: Mon = 0 … Sun = 6. */
function mondayOffset(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}

/**
 * Builds the grid. `days` may be unsorted, repeated or empty; anything outside the window or in the
 * future is ignored. `today` is passed in so the result is testable.
 */
export function buildYear(days: DayCount[], today = new Date()): Year {
  const end = startOfDay(today);
  const windowStart = new Date(end.getTime() - 364 * DAY);
  /* the grid starts on the Monday of that week, so every column has seven cells */
  const from = new Date(windowStart.getTime() - mondayOffset(windowStart) * DAY);

  const counts = new Map<string, number>();
  for (const entry of days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.day)) continue;
    const value = Math.max(0, Math.floor(Number(entry.count) || 0));
    if (!value) continue;
    const day = new Date(`${entry.day}T00:00:00.000Z`);
    if (Number.isNaN(day.getTime())) continue;
    if (day < windowStart || day > end) continue;
    counts.set(entry.day, (counts.get(entry.day) ?? 0) + value);
  }

  const weeks: Cell[][] = [];
  const months: { label: string; week: number }[] = [];
  const monthTotals = new Map<string, { count: number; days: number }>();
  let cursor = new Date(from.getTime());

  while (cursor <= end) {
    const week: Cell[] = [];
    for (let index = 0; index < 7; index += 1) {
      const day = new Date(cursor.getTime() + index * DAY);
      const key = dayKey(day);
      const inWindow = day >= windowStart && day <= end;
      const count = inWindow ? counts.get(key) ?? 0 : 0;
      const monthStart = inWindow && day.getUTCDate() === 1;
      if (monthStart && !months.some((entry) => entry.label === MONTHS[day.getUTCMonth()] && weeks.length - entry.week < 3)) {
        months.push({ label: MONTHS[day.getUTCMonth()]!, week: weeks.length });
      }
      if (inWindow && count > 0) {
        const monthKey = key.slice(0, 7);
        const bucket = monthTotals.get(monthKey) ?? { count: 0, days: 0 };
        bucket.count += count;
        bucket.days += 1;
        monthTotals.set(monthKey, bucket);
      }
      week.push({ day: inWindow ? key : "", count, level: levelOf(count), future: day > end, monthStart });
    }
    weeks.push(week);
    cursor = new Date(cursor.getTime() + 7 * DAY);
  }

  /* the streaks walk the window day by day, so a gap of one day breaks them */
  let longest = 0;
  let run = 0;
  let activeDays = 0;
  let total = 0;
  let busiest: { day: string; count: number } | null = null;
  const activeKeys: string[] = [];
  for (let time = windowStart.getTime(); time <= end.getTime(); time += DAY) {
    const key = dayKey(new Date(time));
    const count = counts.get(key) ?? 0;
    if (count > 0) {
      run += 1;
      activeDays += 1;
      total += count;
      activeKeys.push(key);
      longest = Math.max(longest, run);
      if (!busiest || count > busiest.count) busiest = { day: key, count };
    } else {
      run = 0;
    }
  }
  /* the current streak counts back from today; a day not yet made still allows yesterday's run */
  let current = 0;
  for (let step = 0; step < 365; step += 1) {
    const key = dayKey(new Date(end.getTime() - step * DAY));
    if (counts.has(key)) current += 1;
    else if (step === 0) continue;
    else break;
  }

  const totals = [...monthTotals.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([key, value]) => ({
      key,
      label: `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`,
      count: value.count,
      days: value.days,
    }));

  return {
    weeks,
    months,
    monthTotals: totals,
    total,
    activeDays,
    longestStreak: longest,
    currentStreak: current,
    busiest,
    from: dayKey(windowStart),
    to: dayKey(end),
    empty: total === 0,
  };
}

/** The sentence under the grid: numbers, and nothing that is not measured. */
export function yearSentence(year: Year): string {
  if (year.empty) return "Nothing made in the last year yet — the squares fill the day you make something.";
  const parts = [`${year.total} thing${year.total === 1 ? "" : "s"} in ${year.activeDays} day${year.activeDays === 1 ? "" : "s"}`];
  if (year.longestStreak > 1) parts.push(`longest run ${year.longestStreak} days`);
  if (year.currentStreak > 1) parts.push(`${year.currentStreak} days in a row right now`);
  if (year.busiest) parts.push(`busiest ${prettyDay(year.busiest.day)} (${year.busiest.count})`);
  return parts.join(" · ");
}

export function prettyDay(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return day;
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}
