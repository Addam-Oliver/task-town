import { describe, expect, test } from 'vitest';
import { between, describeDue, inColumn, landingPosition } from '../src/logic';
import type { Task } from '../src/types';

const task = (id: string, position: number, status: Task['status'] = 'not_started'): Task => ({
  id, title: id, size: 'medium', due_date: null, category_id: null, notes: '', checklist: [],
  status, position, completed_at: null, created_at: '2026-01-01',
});

test('a card dropped between two others sorts between them', () => {
  const [a, b] = [task('a', 1000), task('b', 2000)];
  const c = task('c', between(a, b));
  expect(inColumn([b, c, a], 'not_started').map((t) => t.id)).toEqual(['a', 'c', 'b']);
});

test('new tasks join the end, finished tasks land on top', () => {
  const tasks = [task('a', 1000), task('b', 2000), task('x', 500, 'completed')];
  expect(landingPosition(tasks, 'not_started')).toBeGreaterThan(2000);
  expect(landingPosition(tasks, 'completed')).toBeLessThan(500);
  expect(landingPosition([], 'in_progress')).toBe(1000);
});

describe('due dates', () => {
  const now = new Date(2026, 11, 31, 23, 30);
  test.each([
    ['2026-12-29', '2 days late', 'late'], ['2026-12-30', '1 day late', 'late'],
    ['2026-12-31', 'Due today', 'today'], ['2027-01-01', 'Due tomorrow', 'soon'],
    ['2027-01-09', 'Due Jan 9, 2027', 'later'],
  ])('%s', (date, label, urgency) => expect(describeDue(date, now)).toEqual({ label, urgency }));
});
