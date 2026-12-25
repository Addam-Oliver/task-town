import { expect, test } from 'vitest';
import rules from '../supabase/migrations/0010_fair_play.sql?raw';
import titles from '../supabase/migrations/0014_known_words_and_all_back.sql?raw';
import sender from '../supabase/functions/send-reports/index.ts?raw';
import { newStrikes, why, type Reason, type Strike } from '../src/fair';
import { buildTown } from '../src/town';
import type { Task } from '../src/types';

const strike = (task_id: string, at = '2026-12-25T10:00:00Z'): Strike => ({ task_id, title: 'asdf', reasons: ['random'], at });

test('only new strikes are announced', () => {
  expect(newStrikes([strike('a')], [strike('b'), strike('a')])).toEqual([strike('b')]);
  expect(newStrikes([strike('a')], [])).toEqual([]);
  expect(newStrikes([strike('a')], [strike('a', '2026-12-25T11:00:00Z')])).toHaveLength(1); // finished again
});

test('the app and the messages have words for every reason the database gives', () => {
  const given = new Set([...(rules + titles).matchAll(/reason := '(\w+)'|return '(random|empty)'|then '(random)'/g)].map((m) => m[1] ?? m[2] ?? m[3]));
  expect([...given].sort()).toEqual(['early', 'empty', 'fast', 'large', 'many', 'numbers', 'random', 'rush', 'same']);
  for (const reason of given) {
    expect(why([reason as Reason])).not.toBe('It looks made up.');
    expect(sender).toMatch(new RegExp(`\\b${reason}: '`));
  }
});

test('a task that was made up for points builds nothing, others do', () => {
  const task = (id: string) => ({ id, title: id, size: 'small', status: 'completed', completed_at: '2026-12-25T10:00:00Z' }) as Task;
  const reward = { task_id: 'c', xp: 0, neighborhood: 1, placed_at: '2026-12-25T09:00:00Z' }; // finished while XP was blocked
  expect(buildTown([task('a'), task('b'), task('c')], [reward], 1, new Set(['a'])).map((b) => b.id)).toEqual(['c', 'b']);
});
