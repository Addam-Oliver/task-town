import { COLUMNS, type Status } from './columns';
import { describeDue } from './logic';
import { repeatLabel } from './repeat';
import { XP } from './progress';
import { duration } from './recap';
import { LevelCardExtra } from './LevelParts';
import type { Category, Task } from './types';

const SIZES = { small: 'Small', medium: 'Medium', large: 'Large' };

type Props = {
  task: Task; category?: Category; lifted?: boolean;
  /** Outside the board, the card says which column it is in. */
  showColumn?: boolean;
  /** What a finished task really gave. Without it, the normal XP of its size. */
  xp?: number;
  onOpen?: () => void; onMove?: (status: Status) => void;
  /** Opens the focus timer for this task. */
  onFocus?: () => void; focusing?: boolean;
};

export function Card({ task, category, lifted, showColumn, xp, onOpen, onMove, onFocus, focusing }: Props) {
  const due = task.due_date && task.status !== 'completed' ? describeDue(task.due_date, task.due_time) : null;
  const done = task.checklist.filter((s) => s.done).length;
  return (
    <article className={`card${lifted ? ' lifted' : ''}`}>
      <div className="card-top">
        <button className="title" dir="auto" onClick={onOpen}>{task.title}</button>
        <label className="move" title="Move to another column">
          <span aria-hidden="true">⋯</span>
          <select aria-label={`Move "${task.title}" to`} value={task.status}
            onChange={(e) => onMove?.(e.target.value as Status)}>
            {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <div className="tags">
        {showColumn && <span className={`at-${task.status}`}>{COLUMNS.find((c) => c.id === task.status)!.name}</span>}
        <span>{SIZES[task.size]}</span>
        {task.status === 'completed' && <span className={xp === 0 ? 'earned none' : 'earned'}>{xp === 0 ? '0 XP' : `+${XP[task.size]} XP`}</span>}
        {category && <span className="cat" style={{ background: `${category.color}38` }}><i style={{ background: category.color }} /><b dir="auto">{category.name}</b></span>}
        {task.given_by && <span className="from">From <b dir="auto">{task.given_by}</b></span>}
        {due && <span className={`due ${due.urgency}`}>{due.label}</span>}
        {task.repeats && task.status !== 'completed' && <span className="repeats">{repeatLabel(task.repeats)}</span>}
        {task.checklist.length > 0 && <span>{done}/{task.checklist.length} steps</span>}
        {task.notes.trim() && <span>Notes</span>}
        {task.focus_seconds >= 60 && <span className="focused">{duration(Math.floor(task.focus_seconds / 60))} focused</span>}
        {task.status === 'in_progress' && onFocus && (
          <button className={`focus-start${focusing ? ' on' : ''}`} onClick={onFocus} aria-label={focusing ? `Open the focus timer of "${task.title}"` : `Focus on "${task.title}"`}>
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d={focusing ? 'M2.5 2h2.5v8h-2.5zM7 2h2.5v8H7z' : 'M3 1.5v9l7.5-4.5z'} fill="currentColor" /></svg>{focusing ? 'Focusing' : 'Focus'}
          </button>
        )}
      </div>
      {task.status === 'needs_approval' && (
        <div className="review">
          <button className="primary" onClick={() => onMove?.('completed')}>Approve</button>
          <button className="secondary" onClick={() => onMove?.('in_progress')}>Send back</button>
        </div>
      )}
      <LevelCardExtra task={task} />
    </article>
  );
}
