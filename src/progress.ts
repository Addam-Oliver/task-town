import type { Size } from './types';
import type { Strike } from './fair';
import { newlyDone, type Quest } from './quests';
import { stageOf, type Monster, type Pet } from './goods';
import type { Cheer, FriendName, Gift, Given, Team } from './friends';

/** The score as the database reports it (see supabase/migrations/0003_motivation.sql). */
export type Progress = {
  today: string;
  time_zone: string;
  /** The day finished tasks leave the board: 0 for Sunday, 1 for Monday. */
  week_start: number;
  xp: number;
  level: number;
  freezes: number;
  goal: number | null;
  finished: number;
  streak: number;
  frozen_unseen: number;
  lost_unseen: number;
  /** The level whose look is in use, and the highest one opened so far. */
  active: number;
  unlocked: number;
  /** When Claude Code started on the next level, if you reached one that you have not opened. */
  build_started_at: string | null;
  /** Set while XP is blocked, and the strikes that count now, newest first. */
  xp_blocked_at?: string | null;
  strikes?: Strike[];
  /** The head account sees everybody, and how many blocked people wait for an answer. */
  is_head?: boolean;
  reports?: number;
  /** Only for the head account: what the checkers saw in its own tasks. It keeps its XP. */
  noticed?: Strike[] | null;
  /** Today's three quests, and every badge so far, oldest first. */
  quests?: Quest[];
  badges?: string[];
  /** The running focus round, with the seconds that are left. */
  focus?: { id: string; task_id: string; minutes: number; left: number } | null;
  /** One coin for every XP and the prizes of beaten monsters, minus what your things cost. */
  coins?: number;
  pet?: Pet | null;
  monster?: Monster | null;
  /** The goal of this week for everybody together, who you can cheer, and what friends sent you. */
  team?: Team | null;
  friends?: FriendName[];
  cheers?: Cheer[];
  inbox?: Gift[];
  /** News about tasks you gave. */
  answers?: Given[];
};

export const XP: Record<Size, number> = { small: 10, medium: 25, large: 50 };
export const MAX_FREEZES = 5;

const COSTS = [500, 825, 1175, 1500, 1875];
/** XP needed to go from this level to the next one. The database holds the same numbers. */
export const levelCost = (level: number) => COSTS[level - 1] ?? 2250;

/** XP collected inside the current level. After an undo it can be 0, but a level is never lost. */
export function xpInLevel({ xp, level }: Pick<Progress, 'xp' | 'level'>): number {
  let start = 0;
  for (let l = 1; l < level; l++) start += levelCost(l);
  return Math.max(0, xp - start);
}

/** A day without a chosen goal counts as a goal of 1. */
export const goalReached = (p: Progress) => p.finished >= (p.goal ?? 1);

export type Party = { level?: number; freezeAdded?: boolean; goal?: boolean; quests?: Quest[]; badges?: string[];
  /** The monster you just beat, and the size your pet just reached (see STAGES). */
  monster?: Monster; petStage?: number;
  /** Everybody together just reached the goal of the week. */
  team?: Team };

/** What deserves a big celebration, comparing the score before and after. */
export function toCelebrate(before: Progress, after: Progress): Party | null {
  const party: Party = {};
  if (after.level > before.level) {
    party.level = after.level;
    party.freezeAdded = after.freezes > before.freezes;
  }
  const reachedBefore = before.today === after.today && goalReached(before);
  if (goalReached(after) && !reachedBefore && after.finished > 0) party.goal = true;
  const quests = before.today === after.today ? newlyDone(before.quests ?? [], after.quests ?? []) : [];
  if (quests.length) party.quests = quests;
  const badges = before.badges ? (after.badges ?? []).filter((b) => !before.badges!.includes(b)) : [];
  if (badges.length) party.badges = badges;
  if (after.monster?.beaten && before.monster && !(before.monster.beaten && before.monster.week === after.monster.week)) party.monster = after.monster;
  if (before.pet && after.pet && stageOf(after.pet.grown) > stageOf(before.pet.grown)) party.petStage = stageOf(after.pet.grown);
  if (after.team?.reached && before.team?.week === after.team.week && !before.team.reached) party.team = after.team;
  return Object.keys(party).length ? party : null;
}

export const plural = (n: number, word: string) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

/** A kind explanation of what happened while you were away. */
export function news({ frozen_unseen: frozen, lost_unseen: lost, freezes, streak }: Progress): string | null {
  if (lost) {
    return `Your ${lost}-day streak ended while you were away. That is fine, everything you earned is still here. You have ${plural(freezes, 'new freeze')} for a fresh start.`;
  }
  if (frozen) {
    return `You missed ${plural(frozen, 'day')}, and ${frozen === 1 ? 'a freeze' : `${frozen} freezes`} protected your ${streak}-day streak. ${freezes ? `${plural(freezes, 'freeze')} left.` : 'No freezes left, so today counts.'}`;
  }
  return null;
}

/** Today's date in a time zone, as YYYY-MM-DD. */
export const dayIn = (timeZone: string, now = new Date()) => now.toLocaleDateString('sv', { timeZone });
