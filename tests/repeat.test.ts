import { describe, expect, test } from 'vitest';
import { EVERY_DAY, everyMonth, everyWeek, kindOf, nextDue, repeatLabel, toggleDay } from '../src/repeat';

describe('repeating tasks', () => {
  // The same examples are in supabase/tests/repeat.sql. 2026-12-22 is a Tuesday.
  test.each([
    ['days:0123456', '2026-12-22', '2026-12-22', '2026-12-23'], ['days:0123456', '2026-12-23', '2026-12-22', '2026-12-24'],
    ['days:0123456', '2026-12-19', '2026-12-22', '2026-12-22'], ['days:2', '2026-12-22', '2026-12-22', '2026-12-29'],
    ['days:2', '2026-12-22', '2026-12-20', '2026-12-29'], ['days:1', '2026-12-07', '2026-12-22', '2026-12-28'],
    ['days:12345', '2026-12-25', '2026-12-25', '2026-12-28'], ['days:06', '2026-12-26', '2026-12-26', '2026-12-27'],
    ['monthly:22', '2026-12-22', '2026-12-22', '2027-01-22'], ['monthly:31', '2027-01-31', '2027-01-31', '2027-02-28'],
    ['monthly:31', '2027-02-28', '2027-02-28', '2027-03-31'], ['monthly:30', '2028-01-30', '2028-01-30', '2028-02-29'],
    ['monthly:5', '2026-09-05', '2026-12-22', '2027-01-05'],
  ])('%s, due %s, finished %s', (rule, due, today, next) => expect(nextDue(rule, due, today)).toBe(next));

  test('the choices in the window become rules and back', () => {
    expect([everyWeek('2026-12-22'), everyMonth('2026-12-22')]).toEqual(['days:2', 'monthly:22']);
    expect([null, EVERY_DAY, 'days:2', 'days:25', 'monthly:22'].map(kindOf)).toEqual(['', 'day', 'week', 'days', 'month']);
    expect(['days:0123456', 'days:2', 'days:135', 'days:12345', 'monthly:22'].map(repeatLabel))
      .toEqual(['Every day', 'Every Tuesday', 'Mon, Wed, Fri', 'Monday to Friday', 'Every month']);
  });
  test('weekdays switch on and off, but one always stays', () => {
    expect(toggleDay('days:2', 0)).toBe('days:02');
    expect(toggleDay('days:02', 2)).toBe('days:0');
    expect(toggleDay('days:0', 0)).toBe('days:0');
  });
});
