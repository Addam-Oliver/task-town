import { useCallback, useEffect, useState } from 'react';
import { onWeb, supabase } from './supabase';
import { LEVELS } from './levels';
import type { ProgressData } from './useProgress';

export type Waiting = {
  level: number;
  /** ready: can be opened. building: Claude Code is on it. late: it takes too long.
   *  starting: asked, no answer yet. unconnected: the builder is not set up. failed: it did not start.
   *  elsewhere: opened on another screen, and this page is too old to have it. */
  state: 'ready' | 'building' | 'late' | 'starting' | 'unconnected' | 'failed' | 'elsewhere';
};

const DAY = 24 * 60 * 60 * 1000;
/** Remembers during a refresh which level you just opened, so the celebration comes after it. */
const JUST_OPENED = 'level-just-opened';
function justOpened(): number | null {
  const level = Number(sessionStorage.getItem(JUST_OPENED));
  return level > 1 && LEVELS.has(level) ? level : null; // nothing stored reads as 0
}
/** Test level 0 checks the building chain and is never shown. */
const here = [...LEVELS.keys()].filter((n) => n > 1);

/** The next level you reached but did not open yet, and whether it is ready. */
export function useLevels({ progress, refresh, useLevel }: ProgressData) {
  const [published, setPublished] = useState<number[]>(here);
  const [answer, setAnswer] = useState<string | null>(null);
  const [opened, setOpened] = useState(justOpened);
  useEffect(() => sessionStorage.removeItem(JUST_OPENED), []);
  const next = progress && progress.level > progress.unlocked ? progress.unlocked + 1 : null;
  const unlocked = progress?.unlocked ?? 1;
  const started = progress?.build_started_at ?? null;
  const ready = next !== null && published.includes(next);
  const missing = progress ? [progress.active, progress.unlocked].find((n) => n > 1 && !LEVELS.has(n)) ?? null : null;
  const looking = (next !== null && !ready) || missing !== null;

  /** Asks the server to start the build. Safe to repeat: it starts a level only once. */
  const start = useCallback(async (retry?: number) => {
    setAnswer(null);
    const { data, error } = await supabase.functions.invoke('start-level', { body: { retry } });
    setAnswer(error ? 'failed' : data.state);
    await refresh();
  }, [refresh]);

  useEffect(() => {
    if (next !== null && !ready && !started) void start();
  }, [next, ready, started, start]);

  // While you wait, look every few minutes whether a newer version of the app has the level.
  useEffect(() => {
    if (!looking || !onWeb) return;
    const look = async () => {
      try {
        const list = await (await fetch('levels.json', { cache: 'no-store' })).json();
        if (Array.isArray(list)) setPublished(list);
      } catch { /* offline, look again later */ }
    };
    void look();
    const timer = window.setInterval(look, 3 * 60_000);
    const back = () => { if (document.visibilityState === 'visible') void look(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', back); };
  }, [looking]);

  let waiting: Waiting | null = null;
  if (missing !== null && published.includes(missing)) {
    waiting = { level: missing, state: 'elsewhere' };
  } else if (next !== null) {
    const state = ready ? 'ready'
      : started ? (Date.now() - Date.parse(started) > DAY ? 'late' : 'building')
        : answer === 'not_connected' ? 'unconnected' : answer === 'failed' || answer === 'nothing_to_start' ? 'failed' : 'starting';
    waiting = { level: next, state };
  }

  /** Opens a level or goes back to one. A level this page does not have yet needs a fresh page. */
  const open = useCallback(async (level: number) => {
    const first = level > unlocked;
    const done = await useLevel(level);
    if (done && first && LEVELS.has(level)) setOpened(level);
    if (done && level > 1 && !LEVELS.has(level)) {
      if (first) sessionStorage.setItem(JUST_OPENED, String(level));
      location.reload();
    }
    return done;
  }, [useLevel, unlocked]);
  const closeOpened = useCallback(() => setOpened(null), []);

  return { waiting, start, open, opened, closeOpened };
}

export type LevelsData = ReturnType<typeof useLevels>;
