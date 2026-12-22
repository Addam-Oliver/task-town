/**
 * Everything a level may use. A level lives in src/levels/level-N/index.tsx and exports a Level
 * by default. levels/BUILD.md in the root explains how to build one.
 */
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { supabase } from '../supabase';
import type { Progress } from '../progress';
import type { Category, Task } from '../types';
import type { Drawing } from '../Drawings';

export { confetti, play } from '../celebrate';
export { goalReached, levelCost, xpInLevel, XP } from '../progress';
export { COLUMNS } from '../columns';
export type { Progress, Task, Category, Drawing };

/** What a level can see. It is read-only: tasks and scores change only through the board itself. */
export type LevelView = {
  /** All tasks, also the finished ones that already left the board for the town. */
  tasks: readonly Task[];
  categories: readonly Category[];
  progress: Progress;
};

export type Level = {
  number: number;
  /** A short, playful name, such as "Harbor town". */
  name: string;
  /** One sentence for the unlock screen: what is new. */
  news: string;
  /** The look. Import it as text: import css from './style.css?inline' */
  css: string;
  /** The part of the town that opens with this level. Tasks finished from now on are built here.
   *  Every real level has one. Only test level 0 goes without. */
  neighborhood?: Neighborhood;
  /** Decoration or a small extra on top of the page. Clicks pass through it, except on buttons. */
  Overlay?: ComponentType<LevelView>;
  /** A small extra at the bottom of every card. */
  CardExtra?: ComponentType<{ task: Task }>;
  /** Runs when a task is finished, together with the normal confetti and points. */
  onFinish?: (task: Task) => void;
};

/**
 * A neighborhood stays in the town forever, also while another level is in use. So it must not need
 * the level's css: draw it with SVG attributes only.
 */
export type Neighborhood = {
  name: string;
  /** The land and sky behind a street: one <svg> that fills its box, 150 high and any width. The
   *  lowest 30 are covered by the road. Use viewBox="0 0 1200 150" and
   *  preserveAspectRatio="xMidYMax slice". */
  Backdrop: ComponentType;
  /** Draws a building as SVG shapes, without the <svg> itself. The box is `width` wide and 120 high
   *  and buildings stand on the bottom. Every `kind` needs a drawing, and `color` must be clearly
   *  visible in it, because it shows the task's category. */
  Building: ComponentType<Drawing>;
};

/**
 * Remembers something small for this level, on all devices. Returns null for the value until it
 * is loaded. Use one state per level and keep it under 50 KB.
 */
export function useLevelState<T extends object>(level: number, initial: T) {
  const [value, setValue] = useState<T | null>(null);
  const start = useRef(initial);
  const timer = useRef<number>(undefined);
  useEffect(() => {
    let here = true;
    supabase.from('level_state').select('data').eq('level', level).maybeSingle()
      .then(({ data, error }) => { if (here && !error) setValue({ ...start.current, ...(data?.data as T) }); });
    return () => { here = false; };
  }, [level]);
  const save = useCallback((next: T) => {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void supabase.from('level_state').upsert({ level, data: next }).then(() => undefined);
    }, 400);
  }, [level]);
  return [value, save] as const;
}
