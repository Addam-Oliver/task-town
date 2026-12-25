import { describe, expect, test } from 'vitest';
import { understand, type Context } from '../src/quickAdd';

// Friday, December 25, 2026, 14:30. The week starts on Sunday.
const ctx: Context = {
  now: new Date(2026, 11, 25, 14, 30), weekStart: 0, dayFirst: true,
  categories: [{ id: 'w', name: 'Work', color: '#000000' }, { id: 'h', name: 'Home and garden', color: '#000000' }, { id: 'b', name: 'בית', color: '#000000' }],
};
const read = (text: string, more: Partial<Context> = {}, keep: string[] = []) => {
  const u = understand(text, { ...ctx, ...more }, new Set(keep));
  return [u.title, u.due_date, u.due_time, u.repeats].join(' | ');
};

describe('fast adding', () => {
  test.each([
    ['gym tomorrow 5pm', 'gym | 2026-12-26 | 17:00 | '],
    ['Gym at 5 tomorrow', 'Gym | 2026-12-26 | 17:00 | '],
    ['Gym tomorrow at 5 p.m.', 'Gym | 2026-12-26 | 17:00 | '],
    ['tomorrow 9:00 call grandma', 'call grandma | 2026-12-26 | 09:00 | '],
    ['Call mom today', 'Call mom | 2026-12-25 |  | '],
    ['Finish the report by friday', 'Finish the report | 2027-01-01 |  | '],
    ['Dentist monday 10:15', 'Dentist | 2026-12-28 | 10:15 | '],
    ['Dentist next monday', 'Dentist | 2026-12-28 |  | '],
    ['Dentist on tue', 'Dentist | 2026-12-29 |  | '],
    ['Swim sat', 'Swim | 2026-12-26 |  | '],
    ['Pay rent in 3 days', 'Pay rent | 2026-12-28 |  | '],
    ['Pay rent in two weeks', 'Pay rent | 2027-01-08 |  | '],
    ['Check the oven in 20 minutes', 'Check the oven | 2026-12-25 | 14:50 | '],
    ['Check the oven in an hour', 'Check the oven | 2026-12-25 | 15:30 | '],
    ['Send card 5 jan', 'Send card | 2027-01-05 |  | '],
    ['Send card on January 5th, 2028', 'Send card | 2028-01-05 |  | '],
    ['Trip dec 31 at noon', 'Trip | 2026-12-31 | 12:00 | '],
    ['Trip 31/12', 'Trip | 2026-12-31 |  | '],
    ['Trip on 5/1', 'Trip | 2027-01-05 |  | '],
    ['Trip 2027-02-03', 'Trip | 2027-02-03 |  | '],
    ['Call the bank tomorrow morning', 'Call the bank | 2026-12-26 | 09:00 | '],
    ['Clean the kitchen this weekend', 'Clean the kitchen | 2026-12-26 |  | '],
    ['Plan the trip next week', 'Plan the trip | 2026-12-27 |  | '],
    ['Read tonight', 'Read | 2026-12-25 |  | '],
    ['Stretch at 7:30am', 'Stretch | 2026-12-26 | 07:30 | '], // that time has passed today
    ['Stretch 16:00', 'Stretch | 2026-12-25 | 16:00 | '],
  ])('%s', (text, want) => expect(read(text)).toBe(want));

  test.each([
    ['Water the plants every monday', 'Water the plants | 2026-12-28 |  | days:1'],
    ['Water the plants every mon, wed and fri', 'Water the plants | 2026-12-25 |  | days:135'],
    ['Walk the dog every day at 8am', 'Walk the dog | 2026-12-26 | 08:00 | days:0123456'],
    ['Walk the dog every day at 8pm', 'Walk the dog | 2026-12-25 | 20:00 | days:0123456'],
    ['Team call every weekday 9:30', 'Team call | 2026-12-28 | 09:30 | days:12345'],
    ['Pay rent every month', 'Pay rent | 2026-12-25 |  | monthly:25'],
    ['Pay rent 1 jan every month', 'Pay rent | 2027-01-01 |  | monthly:1'],
    ['Clean every week', 'Clean | 2026-12-25 |  | days:5'],
  ])('%s', (text, want) => expect(read(text)).toBe(want));

  test.each([
    'Buy sun cream', 'Add 1/2 cup of sugar', 'May I ask Dana', 'March for peace', 'Watch Friends', 'Room 5', 'Read chapter 12',
    'Buy 5 eggs', 'Meet at 5 Main Street', 'Email #unknown', 'tomorrow', 'Second draft', 'Watch the 9 o clock news', 'Version 2.10', 'Everyday shoes', 'Read 31/02',
  ])('%s stays as it is', (text) => expect(read(text)).toBe(`${text} |  |  | `));

  test('size and category', () => {
    const u = understand('Write summary !large #work friday', ctx);
    expect([u.title, u.size, u.category_id, u.due_date]).toEqual(['Write summary', 'large', 'w', '2027-01-01']);
    expect(u.parts.map((p) => p.label)).toEqual(['Fri, Jan 1, 2027', 'Large', 'Work']);
    expect(understand('Rake leaves #home', { ...ctx, category: 'w' }).category_id).toBe('h');
    expect(understand('Rake leaves', { ...ctx, category: 'w' }).category_id).toBe('w');
  });
  test('Hebrew', () => {
    expect(read('לקנות חלב מחר')).toBe('לקנות חלב | 2026-12-26 |  | ');
    expect(read('רופא שיניים ביום שני בשעה 10:30')).toBe('רופא שיניים | 2026-12-28 | 10:30 | ');
    expect(read('להוציא זבל כל יום')).toBe('להוציא זבל | 2026-12-25 |  | days:0123456');
    expect(understand('לסדר ארון #בית', ctx).category_id).toBe('b');
  });
  test('labels say what will happen', () => {
    const labels = (text: string) => understand(text, ctx).parts.map((p) => p.label);
    expect(labels('gym tomorrow 5pm')).toEqual(['Tomorrow', '5:00 PM']);
    expect(labels('gym 9am')).toEqual(['Tomorrow, 9:00 AM']);
    expect(labels('gym tomorrow evening')).toEqual(['Tomorrow, 7:00 PM']);
    expect(labels('gym every tue and thu at 18:00')).toEqual(['Tue, Dec 29, 6:00 PM', 'Tue, Thu']);
  });
  test('what was not meant goes back into the title', () => {
    expect(read('Watch Monday night football', {}, ['monday night'])).toBe('Watch Monday night football |  |  | ');
    expect(read('Read Tomorrow at 5pm', {}, ['tomorrow'])).toBe('Read Tomorrow | 2026-12-25 | 17:00 | ');
  });
  test('in the calendar, the day is known already', () => {
    expect(read('Swim 9am', { day: '2026-12-30' })).toBe('Swim | 2026-12-30 | 09:00 | ');
    expect(read('Swim', { day: '2026-12-30' })).toBe('Swim | 2026-12-30 |  | ');
    expect(read('Swim tomorrow', { day: '2026-12-30' })).toBe('Swim | 2026-12-26 |  | ');
  });
  test('month before day, where people write it so', () => {
    expect(read('Trip on 1/5', { dayFirst: false })).toBe('Trip | 2027-01-05 |  | ');
    expect(read('Trip on 31/1', { dayFirst: false })).toBe('Trip | 2027-01-31 |  | ');
  });
});
