import { clockTime, dateOf, nextDayFor } from './logic';
import { EVERY_DAY, everyMonth, everyWeek, nextDue, repeatLabel } from './repeat';
import type { Category, Size, Task } from './types';

/**
 * Fast adding: "gym tomorrow 5pm" becomes the task "gym", due tomorrow at 17:00.
 * Everything that was understood is shown before the task is added. What you do not mean as a date
 * goes back into the title (`keep`).
 */
export type PartKind = 'date' | 'time' | 'repeat' | 'size' | 'category';
export type Part = { kind: PartKind; label: string; text: string };
export type Understood = Pick<Task, 'title' | 'size' | 'due_date' | 'due_time' | 'repeats' | 'category_id'> & { parts: Part[] };
export type Context = {
  now: Date; weekStart: number; categories: readonly Category[];
  /** Used when the text names none, for example the category you are looking at. */
  category?: string | null; day?: string | null;
  /** True where people write the day before the month (25/12). */
  dayFirst?: boolean;
};

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const HEBREW_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const FULL = 'sundays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?';
const SHORT = 'sun|mon|tues?|wed|thurs?|thu|fri|sat';
const MONTH = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec';
const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const NUMBER = `\\d{1,3}|${Object.keys(NUMBERS).join('|')}`;
const PARTS_OF_DAY: Record<string, string> = { morning: '09:00', afternoon: '15:00', evening: '19:00', night: '21:00' };
/** Stands where a phrase was taken out, so that "at 5 tomorrow" still ends with "at 5". */
const GONE = '\u0001';
const START = '(?<![\\p{L}\\p{N}])';
const END = '(?![\\p{L}\\p{N}])';

const two = (n: number) => String(n).padStart(2, '0');
const count = (word: string) => NUMBERS[word.toLowerCase()] ?? Number(word);
const plus = (day: Date, n: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + n);
const dayIndex = (word: string) => DAYS.findIndex((d) => d.startsWith(word.toLowerCase().slice(0, 3)));

/** "4 Jan" for a label. */
export function shortDay(date: string, now: Date): string {
  const [y, m, d] = date.split('-').map(Number);
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return new Date(y, m - 1, d).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short', ...(y !== now.getFullYear() && { year: 'numeric' }) });
}

/** How this device writes dates. */
export const deviceDayFirst = () => {
  const order = new Intl.DateTimeFormat(undefined).formatToParts(new Date()).map((p) => p.type).filter((t) => t === 'day' || t === 'month');
  return order[0] === 'day';
};

export function understand(text: string, ctx: Context, keep: ReadonlySet<string> = new Set()): Understood {
  const { now } = ctx;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let rest = text;
  const parts: Part[] = [];
  let date: string | null = null;
  let time: string | null = null;
  let repeats: string | null = null;
  let size: Size = 'medium';
  let category = ctx.category ?? null;
  let floating = false; // a day that came only from the time or the repeat

  /** Takes the first match out of the text. `use` may refuse it by returning null. */
  const take = (kind: PartKind, pattern: string, use: (m: RegExpExecArray) => string | null) => {
    if (parts.some((p) => p.kind === kind)) return;
    const search = new RegExp(START + pattern + END, 'giu');
    for (let m = search.exec(rest); m; m = search.exec(rest)) {
      const said = m[0].replaceAll(GONE, ' ').trim();
      const label = keep.has(said.toLowerCase()) ? null : use(m);
      if (label === null) continue;
      parts.push({ kind, label, text: said });
      rest = `${rest.slice(0, m.index)} ${GONE} ${rest.slice(m.index + m[0].length)}`;
      return;
    }
  };
  const on = (day: Date) => { date = dateOf(day); return ''; };
  /** The next such weekday. Today itself counts only for a repeat. */
  const coming = (day: number, withToday = false) => plus(today, ((day - today.getDay() + 7) % 7) || (withToday ? 0 : 7));
  const clock = (h: number, m: number) => { time = `${two(h)}:${two(m)}`; return ''; };

  // Size and category
  take('size', '!(small|medium|large|s|m|l|big)', (m) => {
    size = ({ s: 'small', m: 'medium', l: 'large', b: 'large' } as const)[m[1][0].toLowerCase() as 's'];
    return `${size[0].toUpperCase()}${size.slice(1)}`;
  });
  take('category', '#([\\p{L}\\p{N}_-]+)', (m) => {
    const plain = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, '');
    const wanted = plain(m[1]);
    const found = ctx.categories.find((c) => plain(c.name) === wanted) ?? ctx.categories.find((c) => plain(c.name).startsWith(wanted));
    if (!found) return null;
    category = found.id;
    return found.name;
  });

  // Repeats
  take('repeat', '(?:every\\s+(?:single\\s+)?day|daily|each\\s+day|כל\\s+יום)', () => { repeats = EVERY_DAY; return ''; });
  take('repeat', '(?:every\\s+(?:weekday|work\\s?day)|on\\s+weekdays)', () => { repeats = 'days:12345'; return ''; });
  take('repeat', `every\\s+((?:${FULL}|${SHORT})(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+|\\s*&\\s*)(?:${FULL}|${SHORT}))*)`, (m) => {
    const days = [...m[1].matchAll(new RegExp(`${FULL}|${SHORT}`, 'giu'))].map((d) => dayIndex(d[0]));
    repeats = `days:${[...new Set(days)].sort().join('')}`;
    return '';
  });
  take('repeat', `כל\\s+(?:יום\\s+)?(${HEBREW_DAYS.join('|')})`, (m) => { repeats = `days:${HEBREW_DAYS.indexOf(m[1])}`; return ''; });
  let weekly = false;
  let monthly = false;
  take('repeat', '(?:every\\s+week|weekly)', () => { weekly = true; return ''; });
  take('repeat', '(?:every\\s+month|monthly)', () => { monthly = true; return ''; });

  // Days
  take('date', '(?:day\\s+after\\s+tomorrow|the\\s+day\\s+after\\s+tomorrow|מחרתיים)', () => on(plus(today, 2)));
  const partOfDay = `(?:\\s+(${Object.keys(PARTS_OF_DAY).join('|')}))?`;
  const withPart = (part: string | undefined) => { if (part && !time) time = PARTS_OF_DAY[part.toLowerCase()]; };
  take('date', '(?:by\\s+|for\\s+|on\\s+)?(tonight|this\\s+(?:morning|afternoon|evening))', () => on(today));
  take('date', `(?:by\\s+|for\\s+|due\\s+|due\\s+by\\s+)?(today|tomorrow|tmrw|tmr)${partOfDay}`, (m) => {
    withPart(m[2]);
    return on(plus(today, m[1].toLowerCase() === 'today' ? 0 : 1));
  });
  take('date', '(?:ל|עד\\s+)?(היום|מחר)', (m) => on(plus(today, m[1] === 'מחר' ? 1 : 0)));
  take('date', `in\\s+(${NUMBER})\\s+(days?|weeks?|months?)`, (m) => {
    const n = count(m[1]);
    const unit = m[2].toLowerCase()[0];
    if (unit !== 'm') return on(plus(today, unit === 'w' ? n * 7 : n));
    const last = new Date(today.getFullYear(), today.getMonth() + n + 1, 0);
    return on(new Date(last.getFullYear(), last.getMonth(), Math.min(today.getDate(), last.getDate())));
  });
  take('time', `in\\s+(${NUMBER}|half\\s+an)\\s+(hours?|minutes?|mins?)`, (m) => {
    const n = /^half/i.test(m[1]) ? 0.5 : count(m[1]);
    const at = new Date(now.getTime() + n * (/^h/i.test(m[2]) ? 60 : 1) * 60_000);
    date = dateOf(at);
    return clock(at.getHours(), at.getMinutes());
  });
  const nextWeek = plus(today, 7 - ((today.getDay() - ctx.weekStart + 7) % 7));
  take('date', `(?:by\\s+|on\\s+)?next\\s+(${FULL}|${SHORT})${partOfDay}`, (m) => {
    withPart(m[2]);
    return on(plus(nextWeek, (dayIndex(m[1]) - ctx.weekStart + 7) % 7));
  });
  take('date', 'next\\s+week', () => on(nextWeek));
  take('date', 'next\\s+month', () => on(new Date(today.getFullYear(), today.getMonth() + 1, 1)));
  take('date', '(?:this|on\\s+the|at\\s+the)\\s+weekend', () => on(coming(6, true)));
  // "sun" and "sat" are also normal words, so short names need a word such as "on", or the end of the text.
  take('date', `(?:(?:due\\s+)?(?:on|by|this|before|until)\\s+(?:${FULL}|${SHORT})|(?:${FULL})|(?:${SHORT})(?=\\s*(?:$|${GONE})))${partOfDay}`, (m) => {
    const word = new RegExp(`(?:${FULL}|${SHORT})(?=${partOfDay}$)`, 'iu').exec(m[0])!;
    withPart(m[1]);
    return on(coming(dayIndex(word[0])));
  });
  take('date', `(?:ב|ל|עד\\s+)?יום\\s+(${HEBREW_DAYS.join('|')})|ב?(שבת)`, (m) => on(coming(HEBREW_DAYS.indexOf(m[1] ?? m[2]))));

  const calendar = (d: number, m: number, year?: number) => {
    let y = year === undefined ? today.getFullYear() : year < 100 ? 2000 + year : year;
    const make = () => new Date(y, m - 1, d);
    if (m < 1 || m > 12 || d < 1 || make().getMonth() !== m - 1) return null;
    if (year === undefined && make() < today) y++; // the date was already there this year
    return on(make());
  };
  const before = '(?:(?:due\\s+)?(?:on|by|before|until)\\s+(?:the\\s+)?)?';
  const month = (word: string) => MONTHS.indexOf(word.toLowerCase().slice(0, 3)) + 1;
  take('date', `${before}(\\d{4})-(\\d{1,2})-(\\d{1,2})`, (m) => calendar(+m[3], +m[2], +m[1]));
  take('date', `${before}(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\.?(?:,?\\s+(\\d{4}))?`, (m) => calendar(+m[1], month(m[2]), m[3] ? +m[3] : undefined));
  take('date', `${before}(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\s*(?:[:.]\\d|[ap]\\.?m))(?:,?\\s+(\\d{4}))?`, (m) => calendar(+m[2], month(m[1]), m[3] ? +m[3] : undefined));
  // 25/12 also looks like a fraction: without a year it needs a word before it, or the end of the text.
  const numeric = (m: RegExpExecArray) => {
    const [a, b] = [+m[1], +m[2]];
    const dayFirst = a > 12 || (b <= 12 && (ctx.dayFirst ?? true));
    return calendar(dayFirst ? a : b, dayFirst ? b : a, m[3] ? +m[3] : undefined);
  };
  take('date', `${before}(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4}|\\d{2})`, numeric);
  take('date', '(?:due\\s+)?(?:on|by|before|until)\\s+(\\d{1,2})/(\\d{1,2})', numeric);
  take('date', `(\\d{1,2})/(\\d{1,2})(?=\\s*(?:$|${GONE}))`, numeric);

  // Times
  const lead = '(?:(?:at|by|around|@)\\s*)?';
  take('time', `${lead}(\\d{1,2})(?:[:.](\\d{2}))?\\s*([ap])\\.?m(?:\\.(?=\\s|$))?`, (m) => {
    const h = +m[1];
    if (h < 1 || h > 12 || +(m[2] ?? 0) > 59) return null;
    return clock((h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0), +(m[2] ?? 0));
  });
  take('time', `(?:(?:at|by|around|@|בשעה)\\s*|ב-?)?([01]?\\d|2[0-3]):([0-5]\\d)`, (m) => clock(+m[1], +m[2]));
  take('time', '(?:at|by)\\s+noon|noon', () => clock(12, 0));
  take('time', `(?:at|@|בשעה)\\s*([1-9]|1\\d|2[0-3])(?:\\s+o'?clock)?(?=\\s*(?:$|${GONE}))`, (m) => {
    const h = +m[1]; // "at 5" is usually in the afternoon, "at 9" in the morning
    return clock(h < 7 ? h + 12 : h, 0);
  });

  // What belongs together
  if (repeats && !date) {
    const starts: string = nextDue(repeats, dateOf(plus(today, -1)), dateOf(today));
    const passed = starts === dateOf(today) && time !== null && (time as string) <= `${two(now.getHours())}:${two(now.getMinutes())}`;
    date = passed ? nextDue(repeats, starts, starts) : starts;
    floating = true;
  }
  if (!date && ctx.day) date = ctx.day;
  if (time && !date) { date = nextDayFor(time, now); floating = true; }
  if ((weekly || monthly) && !date) { date = dateOf(today); floating = true; }
  if (weekly) repeats = everyWeek(date!);
  if (monthly) repeats = everyMonth(date!);

  const title = rest.replaceAll(GONE, ' ').replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '').trim();
  const nothing = { title: text.trim(), size: 'medium' as Size, due_date: ctx.day ?? null, due_time: null, repeats: null, category_id: ctx.category ?? null, parts: [] };
  if (!title || !parts.length) return nothing; // only "tomorrow" is a title too

  for (const p of parts) {
    if (p.kind === 'date') p.label = shortDay(date!, now);
    if (p.kind === 'time') p.label = `${floating || /^in\s/i.test(p.text) ? `${shortDay(date!, now)}, ` : ''}${clockTime(time!)}`;
    if (p.kind === 'repeat') p.label = repeatLabel(repeats!);
  }
  if (time && !parts.some((p) => p.kind === 'time')) { // "tomorrow evening"
    const p = parts.find((x) => x.kind === 'date')!;
    p.label = `${p.label}, ${clockTime(time)}`;
  }
  const order: PartKind[] = ['date', 'time', 'repeat', 'size', 'category'];
  parts.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return { title, size, due_date: date, due_time: time, repeats, category_id: category, parts };
}
