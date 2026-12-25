/** Three small quests a day. The database chooses and checks them (`0013_quests_focus_progress.sql`). */
export type Quest = { kind: string; target: number; xp: number; have: number; done: boolean };

const TEXTS: Record<string, (n: number) => string> = {
  noon: () => 'Finish a task before noon',
  approved: () => 'Approve a task from Needs approval',
  small: (n) => `Finish ${n} small tasks`,
  due: () => 'Finish a task by its due date',
  tasks: (n) => `Finish ${n} tasks`,
  medium: (n) => `Finish ${n} medium tasks`,
  focus: (n) => `Focus for ${n} minutes`,
  steps: () => 'Finish a task with its whole checklist done',
  late: () => 'Rescue a task that is late',
  large: () => 'Finish a large task',
  old: () => 'Finish a task that waited a week',
};
export const questText = ({ kind, target }: Pick<Quest, 'kind' | 'target'>) => TEXTS[kind]?.(target) ?? 'A surprise quest';

/** The quests that were just finished. */
export const newlyDone = (before: readonly Quest[], after: readonly Quest[]) =>
  after.filter((q) => q.done && before.some((b) => b.kind === q.kind && b.target === q.target && !b.done));
