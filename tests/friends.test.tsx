import { expect, test } from 'vitest';
import sql from '../supabase/migrations/0017_friends.sql?raw';
import { answerText, cheerLines, CHEERS, whyNot, type GivenStatus, type Team } from '../src/friends';
import { toCelebrate, type Progress } from '../src/progress';

test('the app and the database know the same cheers', () => {
  const known = [.../kind in \(([^)]+)\)/.exec(sql)![1].matchAll(/'([\w-]+)'/g)].map((m) => m[1]);
  expect(CHEERS.map((c) => c.kind)).toEqual(known);
});

test('cheers of one friend become one line, without repeating', () => {
  const cheer = (name: string, kind: string) => ({ id: name + kind + Math.random(), name, kind });
  expect(cheerLines([cheer('Noa B.', 'great'), cheer('Ben', 'wow'), cheer('Noa B.', 'great'), cheer('Noa B.', 'high-five')])).toEqual([
    { name: 'Noa B.', text: 'Great job! High five!' }, { name: 'Ben', text: 'Wow!' }]);
  expect(cheerLines([cheer('Ben', 'something new')])).toEqual([{ name: 'Ben', text: 'Hooray!' }]);
});

test('news about a given task is a sentence', () => {
  const say = (status: GivenStatus) => { const [verb, end] = answerText({ id: '1', name: 'Ben', title: 'Bring a cake', status }); return `Ben ${verb} Bring a cake${end}`; };
  expect(say('accepted')).toBe('Ben took Bring a cake');
  expect(say('finished')).toBe('Ben finished Bring a cake!');
  expect(say('declined')).toBe('Ben said no thanks to Bring a cake. It is on your board now.');
  expect(say('removed')).toBe('Ben gave back Bring a cake. It is on your board again.');
});

test('a refusal of the database is explained in friendly words', () => {
  for (const [, reason] of sql.matchAll(/raise exception '(Too many tasks[^']*|That was enough[^']*|This is not one of your friends)'/g)) {
    expect(whyNot(reason), reason).not.toContain('connection');
  }
  expect(whyNot(null)).toContain('connection');
});

test('the team goal is celebrated once, in its own week', () => {
  const team: Team = { week: '2027-01-03', last_day: '2027-01-09', goal: 10, done: 9, mine: 4, reached: false, coins: 50 };
  const day: Progress = { today: '2027-01-06', time_zone: 'UTC', week_start: 0, xp: 100, level: 1, freezes: 2, goal: 3, finished: 1, streak: 0, frozen_unseen: 0, lost_unseen: 0, active: 1, unlocked: 1, build_started_at: null, team };
  const reached = { ...day, team: { ...team, done: 10, reached: true } };
  expect(toCelebrate(day, reached)).toEqual({ team: reached.team });
  expect(toCelebrate(reached, reached)).toBeNull();
  expect(toCelebrate({ ...day, team: null }, reached)).toBeNull();
  expect(toCelebrate({ ...day, team: { ...team, week: '2026-12-27' } }, reached)).toBeNull();
});
