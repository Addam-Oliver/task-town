import type { Size } from './types';

/** One goal a week for everybody who shows themselves (see supabase/migrations/0017_friends.sql). */
export type Team = { week: string; last_day: string; goal: number; done: number; mine: number; reached: boolean; coins: number };
export type FriendName = { id: string; name: string };
export type Cheer = { id: string; name: string; kind: string };
/** A task that a friend wants to give you. */
export type Gift = { id: string; name: string; title: string; size: Size; due_date: string | null; due_time: string | null; notes: string; steps: number };
/** What happened to a task you gave. */
export type GivenStatus = 'waiting' | 'accepted' | 'declined' | 'finished' | 'removed';
export type Given = { id: string; name: string; title: string; status: GivenStatus };

/** The only things you can say, so nobody can write something unkind. The database knows the same words. */
export const CHEERS = [
  { kind: 'great', text: 'Great job!', color: '#ffe08a' },
  { kind: 'you-can', text: 'You can do it!', color: '#ffd3c4' },
  { kind: 'high-five', text: 'High five!', color: '#bdebcd' },
  { kind: 'wow', text: 'Wow!', color: '#ffd0e0' },
  { kind: 'keep-going', text: 'Keep going!', color: '#c9e2fb' },
  { kind: 'thanks', text: 'Thank you!', color: '#ded2ff' },
] as const;
export const cheerText = (kind: string) => CHEERS.find((c) => c.kind === kind)?.text ?? 'Hooray!';

/** "Noa B.: Great job! Wow!", one line for every friend. */
export function cheerLines(cheers: readonly Cheer[]): { name: string; text: string }[] {
  const lines = new Map<string, string[]>();
  for (const c of cheers) lines.set(c.name, [...(lines.get(c.name) ?? []), cheerText(c.kind)]);
  return [...lines].map(([name, texts]) => ({ name, text: [...new Set(texts)].join(' ') }));
}

export const answerText = (g: Given): [string, string] => ({
  waiting: ['', 'has not answered yet'] as [string, string],
  accepted: ['took', ''] as [string, string],
  finished: ['finished', '!'] as [string, string],
  declined: ['said no thanks to', '. It is on your board now.'] as [string, string],
  removed: ['gave back', '. It is on your board again.'] as [string, string],
}[g.status]);

export const GIVEN: Record<GivenStatus, string> = {
  waiting: 'No answer yet', accepted: 'Working on it', finished: 'Finished', declined: 'Said no thanks', removed: 'Gave it back',
};

/** The reasons of the database in friendly words. */
export function whyNot(message: string | null): string {
  if (message?.includes('waiting for an answer')) return 'That is a lot of tasks. Wait until some of them are answered.';
  if (message?.includes('enough cheering')) return 'You already cheered 5 times for this friend today. Come back tomorrow!';
  if (message?.includes('one of your friends')) return 'This friend is not on the list anymore.';
  return 'That did not work. Check your connection and try again.';
}
