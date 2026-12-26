import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { newStrikes, type Strike } from './fair';
import { dayIn, news, toCelebrate, type Party, type Progress } from './progress';

export const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** XP, level, goal and streak. The database does the counting, this only asks for the result. */
export function useProgress(userId: string) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [party, setParty] = useState<Party | null>(null);
  const [struck, setStruck] = useState<Strike[] | null>(null);
  const [noticed, setNoticed] = useState<Strike[] | null>(null);
  const [greeting, setGreeting] = useState(false);
  const latest = useRef<Progress | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  /** Something to celebrate that a quiet refresh saw first. If you did it on this screen, the refresh
   *  after your own change follows within moments and celebrates it after all. */
  const seenQuietly = useRef<{ party: Party; at: number } | null>(null);
  /** Why the last request was refused. */
  const problem = useRef<string | null>(null);
  const skipKey = `goal-skipped-${userId}`;

  /** Requests run one after another, so an older answer never replaces a newer one. */
  const ask = useCallback((name: string, args: object, why?: 'elsewhere' | 'mine'): Promise<Progress | null> => {
    const run = queue.current.then(async () => {
      const { data, error } = await supabase.rpc(name, args);
      problem.current = error?.message ?? null;
      if (error || !data) return null;
      const next = data as Progress;
      const found = latest.current && toCelebrate(latest.current, next);
      const strikes = latest.current ? newStrikes(latest.current.strikes ?? [], next.strikes ?? []) : [];
      const noted = latest.current ? newStrikes(latest.current.noticed ?? [], next.noticed ?? []) : [];
      latest.current = next;
      setProgress(next);
      if (noted.length) setNoticed(noted);
      if (strikes.length && !next.is_head) setStruck(strikes);
      if (why === 'elsewhere') {
        const { team, ...own } = found ?? {};
        if (team) setParty({ team }); // a friend did the last task
        if (Object.keys(own).length) seenQuietly.current = { party: own, at: Date.now() };
        return next;
      }
      const missed = why === 'mine' && seenQuietly.current;
      const party = missed && Date.now() - missed.at < 5000 ? { ...missed.party, ...found } : found;
      if (why === 'mine') seenQuietly.current = null;
      if (party) setParty(party);
      return next;
    });
    queue.current = run.catch(() => null);
    return run.catch(() => null);
  }, []);

  const refresh = useCallback(() => ask('open_day', { device_time_zone: deviceTimeZone }), [ask]);

  /** You finished a task, or took one back, on this screen. */
  const refreshAfterMine = useCallback(() => ask('open_day', { device_time_zone: deviceTimeZone }, 'mine'), [ask]);

  /** The score changed on another screen. The celebration already happened there. */
  const refreshQuietly = useCallback(async () => {
    const goalBefore = latest.current?.goal ?? null;
    const p = await ask('open_day', { device_time_zone: deviceTimeZone }, 'elsewhere');
    // Today's goal was just chosen there, so do not keep asking for it here.
    if (p && goalBefore === null && p.goal !== null && !news(p)) setGreeting(false);
  }, [ask]);

  /** On the first visit of a day, ask for the goal and tell what happened in the meantime. */
  const greet = useCallback(async () => {
    const p = await refresh();
    if (!p || document.querySelector('dialog[open]')) return;
    const noGoalYet = p.goal === null && p.finished === 0 && localStorage.getItem(skipKey) !== p.today;
    if (noGoalYet || news(p)) setGreeting(true);
  }, [refresh, skipKey]);

  useEffect(() => {
    void greet();
    const back = () => { if (document.visibilityState === 'visible') void greet(); };
    // A board left open past midnight moves on to the new day without interrupting you.
    const clock = window.setInterval(() => {
      if (latest.current && dayIn(latest.current.time_zone) !== latest.current.today) void refresh();
    }, 60_000);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    return () => {
      clearInterval(clock);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', back);
    };
  }, [greet, refresh]);

  const closeGreeting = useCallback(() => {
    setGreeting(false);
    const p = latest.current;
    if (!p) return;
    if (p.goal === null) localStorage.setItem(skipKey, p.today);
    if (news(p)) {
      latest.current = { ...p, frozen_unseen: 0, lost_unseen: 0 };
      setProgress(latest.current);
      queue.current = queue.current.then(async () => { await supabase.rpc('seen_news'); }).catch(() => null);
    }
  }, [skipKey]);

  const setGoal = useCallback(async (tasks: number) => (await ask('set_goal', { tasks })) !== null, [ask]);
  const setTimeZone = useCallback(async (tz: string) => (await ask('set_time_zone', { tz })) !== null, [ask]);

  const setWeekStart = useCallback(async (day: number) => (await ask('set_week_start', { day })) !== null, [ask]);

  const useLevel = useCallback(async (wanted: number) => (await ask('use_level', { wanted })) !== null, [ask]);

  const startFocus = useCallback(async (task: string, minutes: number) => (await ask('focus_start', { task, minutes })) !== null, [ask]);
  const stopFocus = useCallback(async () => (await ask('focus_stop', {})) !== null, [ask]);

  // The shop and the pet (see supabase/migrations/0016_coins_pet_monster.sql).
  const buy = useCallback(async (id: string, what: string) => (await ask('buy', { id, what })) !== null, [ask]);
  const sell = useCallback(async (thing: string) => (await ask('sell', { thing })) !== null, [ask]);
  const wear = useCallback(async (thing: string, on: boolean) => (await ask('wear', { thing, on })) !== null, [ask]);
  const choosePet = useCallback(async (animal: string, called: string) => (await ask('choose_pet', { animal, called })) !== null, [ask]);

  return {
    ask, problem,
    buy, sell, wear, choosePet,
    startFocus, stopFocus,
    progress, party, struck, noticed, greeting, refresh, refreshAfterMine, refreshQuietly, setGoal, setTimeZone, setWeekStart, useLevel,
    openGoal: useCallback(() => setGreeting(true), []), closeGreeting,
    endParty: useCallback(() => setParty(null), []),
    closeStruck: useCallback(() => setStruck(null), []),
    closeNoticed: useCallback(() => setNoticed(null), []),
  };
}

export type ProgressData = ReturnType<typeof useProgress>;
