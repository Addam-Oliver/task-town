import { expect, test } from 'vitest';
import sql from '../supabase/migrations/0013_quests_focus_progress.sql?raw';
import { ALL_BADGES, BADGES, findBadge, medalText, nextBadges } from '../src/badges';
import { newlyDone, questText, type Quest } from '../src/quests';
import { toCelebrate, type Progress } from '../src/progress';

test('the app and the database agree on the badges', () => {
  const goals = /badge_goals\(\)[\s\S]*?values ([\s\S]*?)\$\$;/.exec(sql)![1];
  const inDatabase = Object.fromEntries([...goals.matchAll(/\('(\w+)', array\[([\d, ]+)\]\)/g)].map((m) => [m[1], m[2].split(',').map(Number)]));
  const inApp = Object.fromEntries(Object.entries(BADGES).map(([kind, b]) => [kind, Object.keys(b.steps).map(Number).sort((x, y) => x - y)]));
  expect(inDatabase).toEqual(inApp);
});

test('every quest the database can give has a text', () => {
  const list = /from \(values([\s\S]*?)\) c\(slot, kind/.exec(sql)![1];
  const given = [...list.matchAll(/\((\d), '(\w+)', (\d+),/g)].map((m) => ({ kind: m[2], target: Number(m[3]) }));
  expect(given.length).toBe(13);
  for (const q of given) expect(questText(q)).not.toBe('A surprise quest');
  expect(questText({ kind: 'tasks', target: 3 })).toBe('Finish 3 tasks');
  expect(questText({ kind: 'from-the-future', target: 1 })).toBe('A surprise quest');
});

test('badge names and texts', () => {
  expect(findBadge('tasks-1')).toMatchObject({ name: 'First task', how: 'Finish 1 task' });
  expect(findBadge('focus-60')!.how).toBe('Focus for 1 hour in total');
  expect(medalText(findBadge('focus-600')!)).toBe('10h');
  expect(findBadge('sweep-10')!.how).toBe('Finish all 3 quests on 10 days');
  expect(new Set(ALL_BADGES.map((b) => b.name)).size).toBe(ALL_BADGES.length);
  expect(findBadge('unknown-3')).toBeUndefined();
});

test('the next badge of every kind, the closest first', () => {
  const next = nextBadges(new Set(['tasks-1', 'tasks-10']), { tasks: 45, streak: 1, large: 0 });
  expect(next.slice(0, 2).map((b) => [b.id, b.have])).toEqual([['tasks-50', 45], ['streak-3', 1]]);
  expect(next).toHaveLength(10);
  const all = new Set(ALL_BADGES.filter((b) => b.kind === 'day').map((b) => b.id));
  expect(nextBadges(all, {}).some((b) => b.kind === 'day')).toBe(false);
});

const quest = (kind: string, done: boolean): Quest => ({ kind, target: 1, xp: 5, have: done ? 1 : 0, done });
const score = (more: Partial<Progress>) => ({ today: '2027-01-06', level: 1, goal: 3, finished: 0, freezes: 2, streak: 0, ...more }) as Progress;

test('what is celebrated', () => {
  expect(newlyDone([quest('noon', false), quest('large', true)], [quest('noon', true), quest('large', true)]).map((q) => q.kind)).toEqual(['noon']);
  const before = score({ quests: [quest('noon', false)], badges: ['tasks-1'] });
  expect(toCelebrate(before, score({ quests: [quest('noon', true)], badges: ['tasks-1', 'day-5'] }))).toEqual({ quests: [quest('noon', true)], badges: ['day-5'] });
  expect(toCelebrate(before, before)).toBeNull();
  // The first answer of a new database, and quests of a new day, are no reason for confetti.
  expect(toCelebrate(score({}), score({ badges: ['tasks-1'] }))).toBeNull();
  expect(toCelebrate(before, score({ today: '2027-01-07', quests: [quest('noon', true)], badges: ['tasks-1'] }))).toBeNull();
});
