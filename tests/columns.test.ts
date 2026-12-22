import { expect, test } from 'vitest';
import { COLUMNS } from '../src/columns';

test('the four columns never change', () => {
  expect(COLUMNS).toEqual([
    { id: 'not_started', name: 'Not started yet' },
    { id: 'in_progress', name: 'In progress' },
    { id: 'needs_approval', name: 'Needs approval' },
    { id: 'completed', name: 'Completed' },
  ]);
});
