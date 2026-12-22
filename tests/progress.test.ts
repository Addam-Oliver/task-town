import { describe, expect, test } from 'vitest';
import { dayIn, levelCost, news, toCelebrate, XP, xpInLevel, type Progress } from '../src/progress';
import sql from '../supabase/migrations/0003_motivation.sql?raw';

const p = (patch: Partial<Progress> = {}): Progress => ({
  today: '2027-01-04', time_zone: 'UTC', week_start: 0, xp: 0, level: 1, freezes: 2, goal: 3, finished: 0, streak: 0,
  frozen_unseen: 0, lost_unseen: 0, active: 1, unlocked: 1, build_started_at: null, ...patch,
});

test('the app and the database use the same numbers', () => {
  const costs = /array\[([\d, ]+)\]\)\[level\], (\d+)/.exec(sql)!;
  expect([1, 2, 3, 4, 5].map(levelCost)).toEqual(costs[1].split(',').map(Number));
  expect(levelCost(6)).toBe(Number(costs[2]));
  expect(sql).toContain(`when 'small' then ${XP.small} when 'medium' then ${XP.medium} else ${XP.large} end`);
});

test('extra XP carries over, and an undo never shows a negative number', () => {
  expect(xpInLevel({ xp: 510, level: 2 })).toBe(10);
  expect(xpInLevel({ xp: 490, level: 2 })).toBe(0);
  expect(xpInLevel({ xp: 1335, level: 3 })).toBe(10);
});

describe('big celebrations', () => {
  test('one task is not a big celebration', () => expect(toCelebrate(p(), p({ finished: 1 }))).toBeNull());
  test('reaching the goal, once', () => {
    expect(toCelebrate(p({ finished: 2 }), p({ finished: 3 }))).toEqual({ goal: true });
    expect(toCelebrate(p({ finished: 3 }), p({ finished: 4 }))).toBeNull();
  });
  test('without a goal the first task reaches it', () =>
    expect(toCelebrate(p({ goal: null }), p({ goal: null, finished: 1 }))).toEqual({ goal: true }));
  test('a new level, with and without room for a freeze', () => {
    expect(toCelebrate(p(), p({ level: 2, freezes: 3, finished: 1 }))).toEqual({ level: 2, freezeAdded: true });
    expect(toCelebrate(p({ freezes: 5 }), p({ level: 2, freezes: 5, finished: 1 }))).toEqual({ level: 2, freezeAdded: false });
  });
  test('a new day alone is no reason', () =>
    expect(toCelebrate(p({ finished: 3 }), p({ today: '2027-01-05', goal: null }))).toBeNull());
});

test('news after being away', () => {
  expect(news(p())).toBeNull();
  expect(news(p({ frozen_unseen: 2, freezes: 0, streak: 6 }))).toBe(
    'You missed 2 days, and 2 freezes protected your 6-day streak. No freezes left, so today counts.');
  expect(news(p({ lost_unseen: 1 }))).toContain('2 new freezes');
});

test('the day follows the home time zone', () => {
  const now = new Date('2027-01-05T03:00:00Z');
  expect([dayIn('America/New_York', now), dayIn('Asia/Jerusalem', now)]).toEqual(['2027-01-04', '2027-01-05']);
});
