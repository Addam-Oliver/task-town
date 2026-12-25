import { plural } from './progress';

/** Badges are for life. The database gives them (`private.badge_goals` has the same numbers, a test
 *  compares them). A badge is called after its kind and its number, such as "tasks-100". */
type Family = { steps: Record<number, string>; how: (n: number) => string; icon: string; color: string; ink: string };

export const BADGES: Record<string, Family> = {
  tasks: {
    steps: { 1: 'First task', 10: 'Getting going', 50: 'Town builder', 100: 'Hundred club', 250: 'Unstoppable', 500: 'Task master', 1000: 'Living legend' },
    how: (n) => `Finish ${plural(n, 'task')}`, icon: 'M4 13l5 5L20 6', color: '#c9f2d6', ink: '#14532d',
  },
  streak: {
    steps: { 3: 'Warming up', 7: 'A full week', 14: 'Two strong weeks', 30: 'A whole month', 60: 'Sixty days', 100: 'Hundred days' },
    how: (n) => `Reach a ${n}-day streak`, icon: 'M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-6 1-10z', color: '#ffd9a8', ink: '#7a2e00',
  },
  large: {
    steps: { 5: 'Heavy lifter', 25: 'Mountain mover', 100: 'Giant' },
    how: (n) => `Finish ${n} large tasks`, icon: 'M3 19l6-11 4 6 2-3 6 8z', color: '#e0d7ff', ink: '#3b2a86',
  },
  day: {
    steps: { 5: 'Busy bee', 10: 'Super day' },
    how: (n) => `Finish ${n} tasks in one day`, icon: 'M13 3L5 14h6l-1 7 8-11h-6z', color: '#fff0a8', ink: '#5c4700',
  },
  quests: {
    steps: { 10: 'Adventurer', 50: 'Quest hunter', 200: 'Hero' },
    how: (n) => `Finish ${n} quests`, icon: 'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.5l6.3-.7z', color: '#ffe08a', ink: '#5c4700',
  },
  sweep: {
    steps: { 1: 'Clean sweep', 10: 'Ten clean sweeps' },
    how: (n) => (n === 1 ? 'Finish all 3 quests in one day' : `Finish all 3 quests on ${n} days`), icon: 'M4 7h9M4 12h9M4 17h9M16 7l1.5 1.5L21 5M16 12l1.5 1.5L21 10M16 17l1.5 1.5L21 15', color: '#cdeefe', ink: '#0b4a6f',
  },
  focus: {
    steps: { 60: 'One quiet hour', 600: 'Deep focus', 3000: 'Master of calm' },
    how: (n) => `Focus for ${plural(n / 60, 'hour')} in total`, icon: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2', color: '#c8f0ee', ink: '#0b5351',
  },
  morning: {
    steps: { 10: 'Early bird', 50: 'Sunrise club' },
    how: (n) => `Finish ${n} tasks before noon`, icon: 'M3 18h18M6 18a6 6 0 0 1 12 0M12 5v3M4.5 9.5l2 2M19.5 9.5l-2 2', color: '#ffd9cf', ink: '#8a2b12',
  },
  rescue: {
    steps: { 5: 'Lifeguard', 25: 'Rescue team' },
    how: (n) => `Rescue ${n} late tasks`, icon: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6.5 6.5l3 3M17.5 6.5l-3 3M6.5 17.5l3-3M17.5 17.5l-3-3', color: '#ffdfe3', ink: '#8f1d2e',
  },
  level: {
    steps: { 2: 'Level 2', 5: 'Level 5', 10: 'Level 10' },
    how: (n) => `Reach level ${n}`, icon: 'M4 18h16l1-10-5 4-4-7-4 7-5-4z', color: '#efeaf8', ink: '#4a3a78',
  },
};

export type Badge = { id: string; kind: string; number: number; name: string; how: string };
const badge = (kind: string, number: number): Badge =>
  ({ id: `${kind}-${number}`, kind, number, name: BADGES[kind].steps[number], how: BADGES[kind].how(number) });

export const ALL_BADGES: Badge[] = Object.entries(BADGES)
  .flatMap(([kind, { steps }]) => Object.keys(steps).map(Number).sort((a, b) => a - b).map((n) => badge(kind, n)));
export const findBadge = (id: string) => ALL_BADGES.find((b) => b.id === id);

/** The next badge of every kind, the closest one first. */
export function nextBadges(earned: ReadonlySet<string>, counts: Record<string, number>) {
  return Object.keys(BADGES).flatMap((kind) => {
    const next = ALL_BADGES.find((b) => b.kind === kind && !earned.has(b.id));
    return next ? [{ ...next, have: Math.min(counts[kind] ?? 0, next.number) }] : [];
  }).sort((a, b) => b.have / b.number - a.have / a.number);
}

/** What stands in the medal: hours for focus, otherwise the number itself. */
export const medalText = ({ kind, number }: Pick<Badge, 'kind' | 'number'>) => (kind === 'focus' ? `${number / 60}h` : String(number));
