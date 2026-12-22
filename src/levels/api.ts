/**
 * Everything a level may use. A level lives in src/levels/level-N/index.tsx and exports a Level
 * by default. levels/BUILD.md in the root explains how to build one.
 */
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { supabase } from '../supabase';
import type { Progress } from '../progress';
import type { Category, Task } from '../types';

export { confetti, play } from '../celebrate';
export { goalReached, levelCost, xpInLevel, XP } from '../progress';
export { COLUMNS } from '../columns';
export type { Progress, Task, Category };

/** What a level can see. It is read-only: tasks and scores change only through the board itself. */
export type LevelView = {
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
  /** A band between the header and the board. */
  Scene?: ComponentType<LevelView>;
  /** Decoration or a small extra on top of the page. Clicks pass through it, except on buttons. */
  Overlay?: ComponentType<LevelView>;
  /** A small extra at the bottom of every card. */
  CardExtra?: ComponentType<{ task: Task }>;
  /** Runs when a task is finished, together with the normal confetti and points. */
  onFinish?: (task: Task) => void;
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
