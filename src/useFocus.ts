import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { play } from './celebrate';
import type { BoardData } from './useBoard';
import type { ProgressData } from './useProgress';
import type { Task } from './types';

const LAST = 'focus-minutes';
export const LENGTHS = [15, 25, 50];
export const breakFor = (minutes: number) => (minutes >= 50 ? 10 : 5);
export const lastLength = () => (LENGTHS.includes(Number(localStorage.getItem(LAST))) ? Number(localStorage.getItem(LAST)) : 25);

/** choosing: pick a length. over: the round is done. break: a pause, only on this screen. rested: the break is over. */
export type Moment = { is: 'choosing' | 'over' | 'rested'; taskId: string; minutes: number } | { is: 'break'; taskId: string; minutes: number; ends: number };

/** The focus timer. The database keeps the round, so it goes on after a refresh and on other screens. */
export function useFocus(score: ProgressData, board: BoardData) {
  const round = score.progress?.focus ?? null;
  // The database says how many seconds are left. Counted from when that answer came.
  const running = useMemo(() => round && { taskId: round.task_id, minutes: round.minutes, ends: Date.now() + round.left * 1000 }, [round]);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [open, setOpen] = useState(false);
  const { stopFocus } = score;

  const last = useRef(running);
  useEffect(() => {
    const before = last.current;
    last.current = running;
    if (running) {
      setMoment((m) => (m?.is === 'choosing' && m.taskId !== running.taskId ? m : null));
      // Phones and hidden tabs slow timers down, so look at the clock again when the page comes back.
      const end = () => { if (Date.now() >= running.ends) void stopFocus(); };
      const timer = setTimeout(end, Math.max(0, running.ends - Date.now()));
      const again = setInterval(end, 5000);
      document.addEventListener('visibilitychange', end);
      return () => { clearTimeout(timer); clearInterval(again); document.removeEventListener('visibilitychange', end); };
    }
    if (before && Date.now() >= before.ends - 5000) { // it ran to the end, here or on another screen
      setMoment({ is: 'over', taskId: before.taskId, minutes: before.minutes });
      setOpen(true);
      play('focus');
    } else if (before) setOpen(false);
    return undefined;
  }, [running, stopFocus]);

  const breakEnds = moment?.is === 'break' ? moment.ends : null;
  useEffect(() => {
    if (breakEnds === null) return;
    const end = () => {
      if (Date.now() < breakEnds) return;
      setMoment((m) => (m?.is === 'break' ? { is: 'rested', taskId: m.taskId, minutes: m.minutes } : m));
      setOpen(true);
      play('task');
    };
    const timer = setInterval(end, 1000);
    return () => clearInterval(timer);
  }, [breakEnds]);

  const choose = useCallback((taskId: string) => {
    if (last.current?.taskId !== taskId) setMoment({ is: 'choosing', taskId, minutes: lastLength() });
    setOpen(true);
  }, []);

  /** Moves the task to In progress and starts. Returns false when that did not work. */
  const start = useCallback(async (task: Task, minutes: number) => {
    localStorage.setItem(LAST, String(minutes));
    if (task.status !== 'in_progress') board.move(task.id, 'in_progress');
    await board.saved(task.id);
    const ok = await score.startFocus(task.id, minutes);
    if (ok) setMoment(null);
    return ok;
  }, [board, score]);

  const rest = useCallback(() => {
    setMoment((m) => m && { is: 'break', taskId: m.taskId, minutes: m.minutes, ends: Date.now() + breakFor(m.minutes) * 60_000 });
    setOpen(false);
  }, []);

  /** Hides the window. A round and a break go on, everything else is over. */
  const hide = useCallback(() => {
    setOpen(false);
    setMoment((m) => (m?.is === 'break' ? m : null));
  }, []);
  const forget = useCallback(() => { setOpen(false); setMoment(null); }, []);

  return { running, moment, open, choose, start, stop: stopFocus, rest, hide, forget, show: useCallback(() => setOpen(true), []) };
}
export type FocusData = ReturnType<typeof useFocus>;
