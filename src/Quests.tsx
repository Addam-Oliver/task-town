import { Dialog } from './Dialog';
import { questText, type Quest } from './quests';
import type { Progress } from './progress';

const Star = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.4 6.7L12 17.4l-6.1 3.4 1.4-6.7-5-4.6 6.8-.8z" fill="currentColor" /></svg>;

export function QuestChip({ quests, onOpen }: { quests?: readonly Quest[]; onOpen: () => void }) {
  if (!quests?.length) return null;
  const done = quests.filter((q) => q.done).length;
  return (
    <button className={`chip quest-chip${done === quests.length ? ' complete' : ''}`} onClick={onOpen} aria-label={`Quests: ${done} of ${quests.length} done`}>
      <Star />Quests<b>{done}/{quests.length}</b>
    </button>
  );
}

export function QuestsDialog({ p, onBadges, onClose }: { p: Progress; onBadges: () => void; onClose: () => void }) {
  const quests = p.quests ?? [];
  const all = quests.length > 0 && quests.every((q) => q.done);
  return (
    <Dialog label="Today's quests" onClose={onClose} tone="sunny">
      <h2>Today's quests</h2>
      <ul className="quests">
        {quests.map((q) => (
          <li key={q.kind + q.target} className={q.done ? 'done' : undefined}>
            <span className="tick" aria-hidden="true">{q.done && <svg viewBox="0 0 24 24"><path d="M5 13l5 5L20 7" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span>
            <div>
              <b>{questText(q)}</b>
              {q.target > 1 && !q.done && (
                <span className="bar" role="progressbar" aria-label={questText(q)} aria-valuenow={q.have} aria-valuemin={0} aria-valuemax={q.target}>
                  <i style={{ width: `${(q.have / q.target) * 100}%` }} />
                </span>
              )}
              <span>{q.done ? 'Done!' : q.target > 1 ? `${q.have} of ${q.target}` : 'Not done yet'}</span>
            </div>
            <span className="prize">+{q.xp} XP</span>
          </li>
        ))}
      </ul>
      <p>{p.xp_blocked_at ? 'Quests give nothing while your XP is blocked.' : all ? 'All three done. New quests come at midnight.' : 'New quests come every day at midnight. Tasks with a strike do not count.'}</p>
      <footer><button className="link" onClick={onBadges}>See my badges</button><button className="primary" onClick={onClose}>Close</button></footer>
    </Dialog>
  );
}
