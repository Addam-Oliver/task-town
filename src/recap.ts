/** Turns the days of the database into weeks and months for the progress page. Dates are YYYY-MM-DD. */
export type Day = { day: string; goal: number | null; finished: number; result: 'reached' | 'frozen' | 'missed' | null };

const DAY = 86_400_000;
const number = (date: string) => Date.parse(`${date}T00:00:00Z`);
const text = (time: number) => new Date(time).toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => text(number(date) + n * DAY);
export const weekOf = (date: string, weekStart: number) => addDays(date, -((new Date(number(date)).getUTCDay() - weekStart + 7) % 7));

export type Mark = 'reached' | 'frozen' | 'some' | null;
/** How a day looks in the calendar. Days without tasks stay empty: nobody needs to be reminded of them. */
export const markOf = (d: Day | undefined): Mark => (!d ? null
  : d.result === 'reached' || (d.result === null && d.finished > 0 && d.finished >= (d.goal ?? 1)) ? 'reached'
  : d.result === 'frozen' ? 'frozen' : d.finished > 0 ? 'some' : null);

/** The days of a month (YYYY-MM) in rows of seven. Null fills the places before and after. */
export function monthRows(month: string, weekStart: number): (string | null)[][] {
  const first = `${month}-01`;
  const cells: (string | null)[] = [];
  for (let d = weekOf(first, weekStart); d < first; d = addDays(d, 1)) cells.push(null);
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
export const otherMonth = (month: string, step: number) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + step, 1)).toISOString().slice(0, 7);
};

export type Week = { from: string; to: string; tasks: number; xp: number; reached: number; focus: number; best: { day: string; tasks: number } | null };

/** This week and every earlier week in which something happened, newest first. */
export function weeks(days: readonly Day[], xp: Record<string, number>, focus: Record<string, number>, today: string, weekStart: number): Week[] {
  const all = new Map<string, Week>();
  const week = (day: string) => {
    const from = weekOf(day, weekStart);
    if (!all.has(from)) all.set(from, { from, to: addDays(from, 6), tasks: 0, xp: 0, reached: 0, focus: 0, best: null });
    return all.get(from)!;
  };
  week(today);
  for (const d of days) {
    const w = week(d.day);
    w.tasks += d.finished;
    if (markOf(d) === 'reached') w.reached++;
    if (d.finished > (w.best?.tasks ?? 0)) w.best = { day: d.day, tasks: d.finished };
  }
  for (const [day, n] of Object.entries(xp)) week(day).xp += n;
  for (const [day, n] of Object.entries(focus)) week(day).focus += n;
  return [...all.values()].filter((w) => w.tasks || w.xp || w.focus || w.to >= today).sort((a, b) => (a.from < b.from ? 1 : -1));
}

export const bestDay = (days: readonly Day[]) => days.reduce<Day | null>((best, d) => (d.finished > (best?.finished ?? 0) ? d : best), null);

/** "50 min", "2 h", "1 h 15 min" */
export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return [h && `${h.toLocaleString('en')} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ');
}

const short = (date: string, options: Intl.DateTimeFormatOptions) => new Date(number(date)).toLocaleDateString('en', { timeZone: 'UTC', ...options });
export const dayName = (date: string) => short(date, { weekday: 'long' });
export const dayMonth = (date: string) => short(date, { day: 'numeric', month: 'short' });
export const fullDay = (date: string) => short(date, { weekday: 'long', day: 'numeric', month: 'long' });
export const monthName = (month: string) => short(`${month}-01`, { month: 'long', year: 'numeric' });
