import { dateOf } from './logic';

/**
 * A repeat is saved as text: 'days:135' is every Monday, Wednesday and Friday (0 is Sunday), and
 * 'monthly:31' is the 31st, or the last day of a shorter month.
 * The database adds the next task (0008_repeat_and_steps.sql). `nextDue` has the same rule as
 * `private.next_due` there, so the app can say beforehand when a task comes back.
 */
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const EVERY_DAY = 'days:0123456';

const toDate = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d); };
const daysOf = (rule: string) => rule.slice('days:'.length);

export const weekdayOf = (date: string) => toDate(date).getDay();
export const everyWeek = (date: string) => `days:${weekdayOf(date)}`;
export const everyMonth = (date: string) => `monthly:${toDate(date).getDate()}`;

export type Kind = '' | 'day' | 'week' | 'days' | 'month';
export function kindOf(rule: string | null): Kind {
  if (!rule) return '';
  if (rule === EVERY_DAY) return 'day';
  if (rule.startsWith('monthly:')) return 'month';
  return daysOf(rule).length === 1 ? 'week' : 'days';
}

export const hasDay = (rule: string, day: number) => rule.startsWith('days:') && daysOf(rule).includes(String(day));
/** Adds or removes a weekday. The last one stays, because a repeat needs at least one day. */
export function toggleDay(rule: string, day: number): string {
  const days = WEEKDAYS.map((_, i) => i).filter((i) => hasDay(rule, i) !== (i === day));
  return days.length ? `days:${days.join('')}` : rule;
}

/** The first matching day after the due date that is not in the past. */
export function nextDue(rule: string, due: string, today: string): string {
  const after = toDate(due);
  after.setDate(after.getDate() + 1);
  const start = dateOf(after) > today ? after : toDate(today);
  if (rule.startsWith('days:')) {
    while (!hasDay(rule, start.getDay())) start.setDate(start.getDate() + 1);
    return dateOf(start);
  }
  const wanted = Number(rule.slice('monthly:'.length));
  for (let month = 0; ; month++) {
    const last = new Date(start.getFullYear(), start.getMonth() + month + 1, 0);
    const day = new Date(last.getFullYear(), last.getMonth(), Math.min(wanted, last.getDate()));
    if (dateOf(day) >= dateOf(start)) return dateOf(day);
  }
}

/** What changes when a task goes to another day. "Every Monday" follows along to the new weekday. */
export function moveTo(rule: string | null, date: string): { due_date: string; repeats?: string } {
  const kind = kindOf(rule);
  return { due_date: date, ...(kind === 'week' && { repeats: everyWeek(date) }), ...(kind === 'month' && { repeats: everyMonth(date) }) };
}

/** The later days on which a repeating task comes back, within a stretch of days. */
export function comesBack(rule: string, due: string, from: string, to: string): string[] {
  const days: string[] = [];
  const before = toDate(from);
  before.setDate(before.getDate() - 1);
  let day = due > dateOf(before) ? due : dateOf(before);
  while ((day = nextDue(rule, day, day)) <= to) days.push(day);
  return days;
}

/** Short, for on a card. */
export function repeatLabel(rule: string): string {
  const kind = kindOf(rule);
  if (kind === 'day') return 'Every day';
  if (kind === 'month') return 'Every month';
  if (kind === 'week') return `Every ${WEEKDAYS[Number(daysOf(rule))]}`;
  if (daysOf(rule) === '12345') return 'Monday to Friday';
  return [...daysOf(rule)].map((d) => WEEKDAYS[Number(d)].slice(0, 3)).join(', ');
}
