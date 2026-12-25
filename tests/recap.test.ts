import { expect, test } from 'vitest';
import { bestDay, dayMonth, duration, markOf, monthName, monthRows, otherMonth, weekOf, weeks, type Day } from '../src/recap';

const day = (day: string, finished: number, result: Day['result'] = null, goal: number | null = 3): Day => ({ day, finished, goal, result });

test('the marks in the calendar', () => {
  expect(markOf(undefined)).toBeNull();
  expect(markOf(day('2027-01-01', 1, 'reached'))).toBe('reached');
  expect(markOf(day('2027-01-01', 0, 'frozen'))).toBe('frozen');
  expect(markOf(day('2027-01-01', 2, 'missed'))).toBe('some');
  expect(markOf(day('2027-01-01', 0, 'missed'))).toBeNull(); // nobody needs to be reminded
  expect(markOf(day('2027-01-01', 3))).toBe('reached'); // today, not settled yet
  expect(markOf(day('2027-01-01', 2))).toBe('some');
  expect(markOf(day('2027-01-01', 1, null, null))).toBe('reached'); // no goal chosen: one task is enough
});

test('a month in weeks', () => {
  const sunday = monthRows('2027-01', 0); // 1 January 2027 is a Friday
  expect(sunday[0]).toEqual([null, null, null, null, null, '2027-01-01', '2027-01-02']);
  expect(monthRows('2027-01', 1)[0][4]).toBe('2027-01-01');
  expect(sunday.flat().filter(Boolean)).toHaveLength(31);
  expect(monthRows('2028-02', 0).flat().filter(Boolean)).toHaveLength(29);
  expect(sunday.every((row) => row.length === 7)).toBe(true);
  expect(otherMonth('2027-01', -1)).toBe('2026-12');
  expect(otherMonth('2026-12', 1)).toBe('2027-01');
  expect(monthName('2027-01')).toBe('January 2027');
});

test('weeks across the new year', () => {
  expect(weekOf('2027-01-01', 0)).toBe('2026-12-27');
  expect(weekOf('2027-01-03', 0)).toBe('2027-01-03');
  expect(weekOf('2027-01-03', 1)).toBe('2026-12-28');
  const list = weeks(
    [day('2026-12-08', 0, 'missed'), day('2026-12-29', 4, 'reached'), day('2027-01-01', 2, 'missed'), day('2027-01-04', 3)],
    { '2026-12-29': 90, '2027-01-01': 20, '2027-01-04': 45 }, { '2027-01-01': 50 }, '2027-01-04', 0);
  expect(list.map((w) => [w.from, w.to, w.tasks, w.xp, w.reached, w.focus])).toEqual([
    ['2027-01-03', '2027-01-09', 3, 45, 1, 0],
    ['2026-12-27', '2027-01-02', 6, 110, 1, 50], // the empty week of 8 December is not shown
  ]);
  expect(list[1].best).toEqual({ day: '2026-12-29', tasks: 4 });
  expect(weeks([], {}, {}, '2027-01-04', 0)).toHaveLength(1);
});

test('best day, durations and dates', () => {
  expect(bestDay([day('2027-01-01', 2), day('2027-01-02', 5), day('2027-01-03', 5)])!.day).toBe('2027-01-02');
  expect(bestDay([day('2027-01-01', 0)])).toBeNull();
  expect([0, 50, 60, 75, 3000].map(duration)).toEqual(['0 min', '50 min', '1 h', '1 h 15 min', '50 h']);
  expect(dayMonth('2027-01-04')).toBe('Jan 4');
});
