import type { Status } from './columns';
import type { Task } from './types';

const GAP = 1000;

export const inColumn = (tasks: Task[], status: Status) =>
  tasks
    .filter((t) => t.status === status)
    .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));

/** A position that sorts between two neighbours. Either neighbour may be missing. */
export function between(before?: Task, after?: Task): number {
  if (before && after) return (before.position + after.position) / 2;
  if (before) return before.position + GAP;
  if (after) return after.position - GAP;
  return GAP;
}

/** Finished tasks land on top, where you see them. Everything else joins the end. */
export function landingPosition(tasks: Task[], status: Status): number {
  const column = inColumn(tasks, status);
  return status === 'completed' ? between(undefined, column[0]) : between(column.at(-1));
}

export type Due = { label: string; urgency: 'later' | 'soon' | 'today' | 'late' };

/** "15:00" becomes "3:00 PM". Twelve in the daytime is "noon", because "12:00 PM" confuses people. */
export function clockTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  if (h === 12 && m === 0) return 'noon';
  return `${h % 12 || 12}:${twoDigits(m)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Without a time, a task may be done until the end of its day and is late from the next day on. */
export function describeDue(date: string, time: string | null, now = new Date()): Due {
  const [y, m, d] = date.split('-').map(Number);
  const days = Math.round(
    (Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000,
  );
  const at = time ? `, ${clockTime(time)}` : '';
  if (days < -1) return { label: `${-days} days late`, urgency: 'late' };
  if (days === -1) return { label: '1 day late', urgency: 'late' };
  if (days === 0 && time) {
    const [hour, minute] = time.split(':').map(Number);
    if (now.getHours() * 60 + now.getMinutes() > hour * 60 + minute) return { label: `Was due ${clockTime(time)}`, urgency: 'late' };
  }
  if (days === 0) return { label: `Due today${at}`, urgency: 'today' };
  if (days === 1) return { label: `Due tomorrow${at}`, urgency: 'soon' };
  const sameYear = y === now.getFullYear();
  const label = new Date(y, m - 1, d).toLocaleDateString('en', {
    day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }),
  });
  return { label: `Due ${label}${at}`, urgency: 'later' };
}

/** Says in full what the chosen date and time mean. */
export function explainDue(date: string, time: string | null): string {
  const day = longDay(date);
  if (!time) return `You have all of ${day}, until midnight at the end of the day.`;
  if (time === '00:00') return `Due at 12:00 AM, the very start of ${day}. For the end of the day, remove the time.`;
  return `Due ${day} at ${clockTime(time)}.`;
}

const twoDigits = (n: number) => String(n).padStart(2, '0');

/** The day for a time chosen without a date: today, or tomorrow if that time is already over. */
export function nextDayFor(time: string, now = new Date()): string {
  const passed = time <= `${twoDigits(now.getHours())}:${twoDigits(now.getMinutes())}`;
  return dateOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + (passed ? 1 : 0)));
}

/** A day as the clock on this device shows it, such as "2026-12-24". */
export const dateOf = (day: Date) => `${String(day.getFullYear()).padStart(4, '0')}-${twoDigits(day.getMonth() + 1)}-${twoDigits(day.getDate())}`;

/** "2026-12-24" becomes "Thursday, December 24". */
export function longDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' });
}

/** Unfinished tasks that are late or due today, the earliest first, and the one that comes after them. */
export function dueNow(tasks: readonly Task[], now = new Date()) {
  const key = (t: Task) => `${t.due_date} ${t.due_time ?? '99:99'}`; // without a time, the task has all day
  const waiting = tasks.filter((t) => t.due_date && t.status !== 'completed')
    .sort((a, b) => key(a).localeCompare(key(b)) || a.position - b.position);
  const is = (t: Task) => describeDue(t.due_date!, t.due_time, now).urgency;
  return {
    late: waiting.filter((t) => is(t) === 'late'),
    today: waiting.filter((t) => is(t) === 'today'),
    next: waiting.find((t) => is(t) === 'soon' || is(t) === 'later'),
  };
}
