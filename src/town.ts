import type { Size, Task } from './types';

/** The database's record of a finished task. It gives the XP and the place in the town. */
export type Reward = { task_id: string; xp: number; neighborhood: number; placed_at: string };

export type Kind = 'flower' | 'tree' | 'bench' | 'house' | 'shop' | 'clock' | 'bridge' | 'windmill' | 'castle';

export type Building = {
  id: string; size: Size; kind: Kind; seed: number; neighborhood: number;
  /** Null only for the moment between finishing a task and saving it. */
  finished: string | null;
  /** Missing when the finished task was deleted later. The building stays. */
  task?: Task;
};

export const KINDS: Record<Size, readonly Kind[]> = {
  small: ['flower', 'tree', 'bench'],
  medium: ['house', 'shop'],
  large: ['clock', 'bridge', 'windmill', 'castle'],
};
/** How wide each building is drawn, in pixels. All are drawn 120 high, standing on the bottom. */
export const WIDTH: Record<Kind, number> = {
  flower: 38, tree: 52, bench: 58, house: 72, shop: 80, clock: 62, bridge: 132, windmill: 84, castle: 104,
};
export const GAP = 6;

/** The same task always gets the same building. */
export function seedOf(id: string): number {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

const sizeOf = (xp: number): Size => (xp <= 10 ? 'small' : xp <= 25 ? 'medium' : 'large');

/** Every finished task as a building, oldest first. A task that was just finished is there at once.
 *  Tasks that were made up only for points (`noXp`) build nothing. */
export function buildTown(tasks: readonly Task[], rewards: readonly Reward[], newest: number, noXp: ReadonlySet<string> = new Set()): Building[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const known = new Set(rewards.map((r) => r.task_id));
  const make = (id: string, size: Size, neighborhood: number, finished: string | null, task?: Task): Building => {
    const seed = seedOf(id);
    return { id, size, seed, kind: KINDS[size][seed % KINDS[size].length], neighborhood, finished, task };
  };
  return [
    ...rewards.flatMap((r) => {
      const task = byId.get(r.task_id);
      if (task && task.status !== 'completed') return []; // just undone
      return [make(r.task_id, task?.size ?? sizeOf(r.xp), r.neighborhood, r.placed_at, task)];
    }),
    ...tasks.filter((t) => t.status === 'completed' && !known.has(t.id) && !noXp.has(t.id))
      .map((t) => make(t.id, t.size, newest, t.completed_at, t)),
  ].sort((a, b) => (a.finished === null ? 1 : 0) - (b.finished === null ? 1 : 0)
    || Date.parse(a.finished ?? '') - Date.parse(b.finished ?? '') || a.id.localeCompare(b.id));
}

/** Fills one street after another. */
export function streets(buildings: Building[], width: number): Building[][] {
  const rows: Building[][] = [];
  let used = Infinity;
  for (const b of buildings) {
    const w = WIDTH[b.kind] + GAP;
    if (used + w > width) { rows.push([]); used = 0; }
    rows.at(-1)!.push(b);
    used += w;
  }
  return rows;
}

/** The newest buildings that fit on one street, still oldest first. */
export function newestThatFit(buildings: Building[], width: number): Building[] {
  let used = 0;
  let from = buildings.length;
  while (from > 0 && (used += WIDTH[buildings[from - 1].kind] + GAP) <= width) from--;
  return buildings.slice(from);
}

/** The day this week began, as YYYY-MM-DD. `startsOn` is 0 for Sunday and 1 for Monday. */
export function weekBegan(today: string, startsOn: number): string {
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() - startsOn + 7) % 7));
  return day.toISOString().slice(0, 10);
}
