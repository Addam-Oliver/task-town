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

export function describeDue(date: string, now = new Date()): Due {
  const [y, m, d] = date.split('-').map(Number);
  const days = Math.round(
    (Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000,
  );
  if (days < -1) return { label: `${-days} days late`, urgency: 'late' };
  if (days === -1) return { label: '1 day late', urgency: 'late' };
  if (days === 0) return { label: 'Due today', urgency: 'today' };
  if (days === 1) return { label: 'Due tomorrow', urgency: 'soon' };
  const sameYear = y === now.getFullYear();
  const label = new Date(y, m - 1, d).toLocaleDateString('en', {
    day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }),
  });
  return { label: `Due ${label}`, urgency: 'later' };
}
