/** Fair play: tasks that look made up only for points give no XP. The database decides that
 *  (supabase/migrations/0010_fair_play.sql and 0014). Here are the words for it. */

export type Reason = 'random' | 'empty' | 'fast' | 'large' | 'same' | 'early' | 'numbers' | 'rush' | 'many';
export type Strike = { task_id: string; title: string; reasons: Reason[]; at: string };
export const STRIKES = 3;

const WHY: Record<Reason, string> = {
  random: 'It looks like random letters, not like words.',
  empty: 'The title does not say what you did.',
  fast: 'It was finished less than 10 minutes after you made it.',
  large: 'It is a large task, finished less than 30 minutes after you made it.',
  same: 'It is the same task again and again.',
  early: 'It is a repeating task, done again before its next day.',
  numbers: 'It is the same task with another number, for the fifth time today.',
  rush: 'Many new tasks were finished within a few minutes.',
  many: 'It is more than 30 tasks in one day.',
};
export const why = (reasons: readonly Reason[]) => reasons.map((r) => WHY[r] ?? 'It looks made up.').join(' ');

/** The strikes that were not there before. */
export const newStrikes = (before: readonly Strike[], after: readonly Strike[]) =>
  after.filter((s) => !before.some((b) => b.task_id === s.task_id && b.at === s.at));

/** What the head account sees about everybody. */
export type Report = {
  id: string; at: string; by_head: boolean; xp_taken: number; open: boolean; mistake: boolean;
  tasks: { title: string; reasons: Reason[]; at: string; xp: number }[];
};
export type Person = {
  id: string; name: string; email: string; is_head: boolean; level: number; xp: number; streak: number;
  finished: number; xp_blocked_at: string | null; strikes: number; report: Report | null;
  /** What the checkers stopped, newest first (for the head account: would have stopped), and the XP that could come back. */
  found: Strike[]; owed: number;
};
export type Overview = { people: Person[]; waiting: string[]; phone_topic: string | null };
