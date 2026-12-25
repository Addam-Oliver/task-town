import { describe, expect, test } from 'vitest';
import { buildTown, KINDS, newestThatFit, seedOf, streets, weekBegan, WIDTH, type Reward } from '../src/town';
import type { Task } from '../src/types';

const task = (id: string, more: Partial<Task> = {}): Task => ({
  id, title: id, size: 'medium', due_date: null, due_time: null, repeats: null, previous_id: null, category_id: null, notes: '', checklist: [],
  status: 'completed', position: 0, completed_at: '2026-12-22T10:00:00Z', focus_seconds: 0, created_at: '2026-01-01', ...more,
});
const reward = (task_id: string, day: number, xp = 25, neighborhood = 1): Reward =>
  ({ task_id, xp, neighborhood, placed_at: `2026-12-${day}T10:00:00.5+00:00` });

describe('the town', () => {
  test('stands in the order tasks were finished', () => {
    const town = buildTown([task('a'), task('b')], [reward('b', 20), reward('a', 21)], 1);
    expect(town.map((b) => b.id)).toEqual(['b', 'a']);
  });
  test('shows a task you just finished before it is saved, at the end and in the newest neighborhood', () => {
    const town = buildTown([task('new', { completed_at: null }), task('a')], [reward('a', 21)], 3);
    expect(town.map((b) => [b.id, b.neighborhood])).toEqual([['a', 1], ['new', 3]]);
  });
  test('drops a task you just moved back', () => {
    expect(buildTown([task('a', { status: 'in_progress' })], [reward('a', 21)], 1)).toEqual([]);
  });
  test('keeps the building of a deleted task, in its old size', () => {
    const [b] = buildTown([], [reward('gone', 21, 50)], 1);
    expect(b.task).toBeUndefined();
    expect(KINDS.large).toContain(b.kind);
  });
  test('gives a task the same kind of building every time, and uses all kinds', () => {
    const many = Array.from({ length: 200 }, (_, i) => task(`t${i}`, { size: (['small', 'medium', 'large'] as const)[i % 3] }));
    const kinds = buildTown(many, [], 1).map((b) => b.kind);
    expect(buildTown(many, [], 1).map((b) => b.kind)).toEqual(kinds);
    expect(new Set(kinds).size).toBe(Object.values(KINDS).flat().length);
    expect(seedOf('a')).not.toBe(seedOf('b'));
  });
  test('fills streets without losing a building or running over the edge', () => {
    const town = buildTown(Array.from({ length: 60 }, (_, i) => task(`t${i}`)), [], 1);
    const rows = streets(town, 366);
    expect(rows.flat()).toEqual(town);
    for (const row of rows) expect(row.reduce((sum, b) => sum + WIDTH[b.kind], 0)).toBeLessThanOrEqual(366);
    expect(newestThatFit(town, 366).at(-1)).toBe(town.at(-1));
    expect(newestThatFit(town, 366).length).toBeGreaterThan(3);
    expect(newestThatFit(town, 0)).toEqual([]);
    expect(newestThatFit(town.slice(0, 2), 5000)).toHaveLength(2);
  });
});

test('the week begins on the chosen day', () => {
  expect(weekBegan('2026-12-22', 0)).toBe('2026-12-20'); // a Tuesday
  expect(weekBegan('2026-12-22', 1)).toBe('2026-12-21');
  expect(weekBegan('2026-12-20', 0)).toBe('2026-12-20'); // a Sunday
  expect(weekBegan('2026-12-20', 1)).toBe('2026-12-14');
  expect(weekBegan('2026-12-21', 1)).toBe('2026-12-21');
  expect(weekBegan('2027-01-01', 0)).toBe('2026-12-27'); // across a new year
});
