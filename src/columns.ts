/**
 * PROTECTED: the owner's one rule. No level may ever change these four columns:
 * not their names, their order or their meaning. tests/columns.test.ts enforces it.
 */
export const COLUMNS = [
  { id: 'not_started', name: 'Not started yet' },
  { id: 'in_progress', name: 'In progress' },
  { id: 'needs_approval', name: 'Needs approval' },
  { id: 'completed', name: 'Completed' },
] as const;

export type Status = (typeof COLUMNS)[number]['id'];
