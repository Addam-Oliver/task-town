import { useEffect } from 'react';
import { Dialog } from './Dialog';
import { STRIKES, why, type Strike } from './fair';
import type { Progress } from './progress';

/** Right after finishing a task that gave no XP: which one, why, and what happens next. */
export function StrikeDialog({ p, strikes, onClose }: { p: Progress; strikes: Strike[]; onClose: () => void }) {
  const count = p.strikes?.length ?? strikes.length;
  const blocked = !!p.xp_blocked_at;
  const label = blocked ? 'Your XP is blocked' : `No XP for ${strikes.length === 1 ? 'this task' : 'these tasks'}`;
  return (
    <Dialog label={label} onClose={onClose} tone="sunny">
      <div className="moment">
        <h2>{label}</h2>
        <ul className="strikes">
          {strikes.map((s) => <li key={s.task_id}><b dir="auto">{s.title}</b><span>{why(s.reasons)}</span></li>)}
        </ul>
        {blocked
          ? <p>You have {count} strikes. You cannot earn XP until the owner of this Task Town turns it back on. The owner was told, and can see the titles of these tasks. Your tasks, your goal and your streak still work.</p>
          : <p>Strike {count} of {STRIKES}. With {STRIKES} strikes in 7 days your XP is blocked. Was it a mistake? Move the task back out of Completed, and the strike is gone.</p>}
        <button className="primary" onClick={onClose}>Back to my tasks</button>
      </div>
    </Dialog>
  );
}

/** The head account keeps its XP, but hears what the checkers saw. */
export function NoticedToast({ noticed, onClose }: { noticed: Strike[]; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 9000);
    return () => clearTimeout(timer);
  }, [noticed, onClose]);
  const more = noticed.length - 1;
  return (
    <div className="toast noticed" role="status">
      <span><b>The checkers found <bdi>"{noticed[0].title}"</bdi>{more > 0 && ` and ${more} more`}.</b> {why(noticed[0].reasons)} Others would get no XP. You keep yours.</span>
      <button aria-label="Close message" onClick={onClose}>✕</button>
    </div>
  );
}

/** Stays on the page for as long as XP is blocked. */
export function BlockedBanner({ p }: { p: Progress | null }) {
  if (!p?.xp_blocked_at) return null;
  return (
    <div className="level-banner blocked" role="status">
      <p><b>Your XP is blocked.</b> {p.strikes?.length ? 'Some tasks looked made up only for points. ' : ''}The owner of this Task Town can turn it back on. Your tasks, goal and streak still work.</p>
    </div>
  );
}
