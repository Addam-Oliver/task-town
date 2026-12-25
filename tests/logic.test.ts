import { describe, expect, test } from 'vitest';
import { between, clockTime, describeDue, dueNow, explainDue, inColumn, landingPosition, nextDayFor } from '../src/logic';
import type { Task } from '../src/types';

const task = (id: string, position: number, status: Task['status'] = 'not_started'): Task => ({
  id, title: id, size: 'medium', due_date: null, due_time: null, repeats: null, previous_id: null, category_id: null, notes: '', checklist: [],
  status, position, completed_at: null, focus_seconds: 0, created_at: '2026-01-01',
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
  ])('%s', (date, label, urgency) => expect(describeDue(date, null, now)).toEqual({ label, urgency }));

  test('without a time, a task has the whole day', () => {
    expect(describeDue('2026-12-31', null, new Date(2026, 11, 31, 0, 0)).urgency).toBe('today');
    expect(describeDue('2026-12-31', null, new Date(2026, 11, 31, 23, 59)).urgency).toBe('today');
    expect(describeDue('2026-12-31', null, new Date(2027, 0, 1, 0, 0)).urgency).toBe('late');
  });
  test('with a time, it is late once that minute is over', () => {
    const at = (h: number, m: number) => describeDue('2026-12-31', '15:00', new Date(2026, 11, 31, h, m));
    expect(at(9, 0)).toEqual({ label: 'Due today, 3:00 PM', urgency: 'today' });
    expect(at(15, 0).urgency).toBe('today');
    expect(at(15, 1)).toEqual({ label: 'Was due 3:00 PM', urgency: 'late' });
    expect(describeDue('2027-01-01', '09:05', now).label).toBe('Due tomorrow, 9:05 AM');
    expect(describeDue('2027-01-09', '12:00', now).label).toBe('Due Jan 9, 2027, noon');
    expect(describeDue('2026-12-30', '23:00', now).label).toBe('1 day late');
  });
  test('noon and midnight cannot be mixed up', () => {
    expect(['00:00', '00:30', '11:59', '12:00', '12:30', '23:59'].map(clockTime))
      .toEqual(['12:00 AM', '12:30 AM', '11:59 AM', 'noon', '12:30 PM', '11:59 PM']);
    expect(explainDue('2026-12-24', null)).toBe('You have all of Thursday, December 24, until midnight at the end of the day.');
    expect(explainDue('2026-12-24', '12:00')).toBe('Due Thursday, December 24 at noon.');
    expect(explainDue('2026-12-24', '00:00')).toContain('the very start of Thursday');
  });
  test('the Today list has what is late or due today, the earliest first', () => {
    const due = (id: string, due_date: string | null, due_time: string | null = null, status: Task['status'] = 'in_progress') => ({ ...task(id, 0, status), due_date, due_time });
    const { late, today, next } = dueNow([
      due('none', null), due('all day', '2026-12-31'), due('tonight', '2026-12-31', '23:45'), due('passed', '2026-12-31', '09:00'),
      due('old', '2026-12-20'), due('done', '2026-12-20', null, 'completed'), due('later', '2027-01-05'), due('tomorrow', '2027-01-01'),
    ], now);
    expect([late, today].map((list) => list.map((x) => x.id))).toEqual([['old', 'passed'], ['tonight', 'all day']]);
    expect(next?.id).toBe('tomorrow');
    expect(dueNow([], now)).toEqual({ late: [], today: [], next: undefined });
  });
  test('a time without a date means the next time the clock shows it', () => {
    expect(nextDayFor('23:45', now)).toBe('2026-12-31');
    expect(nextDayFor('08:00', now)).toBe('2027-01-01');
  });
});
