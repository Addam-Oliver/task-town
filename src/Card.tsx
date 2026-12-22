import { COLUMNS, type Status } from './columns';
import { describeDue } from './logic';
import { XP } from './progress';
import { LevelCardExtra } from './LevelParts';
import type { Category, Task } from './types';

const SIZES = { small: 'Small', medium: 'Medium', large: 'Large' };

type Props = {
  task: Task; category?: Category; lifted?: boolean;
  onOpen?: () => void; onMove?: (status: Status) => void;
};

export function Card({ task, category, lifted, onOpen, onMove }: Props) {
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
        <span>{SIZES[task.size]}</span>
        {task.status === 'completed' && <span className="earned">+{XP[task.size]} XP</span>}
        {category && <span className="cat" style={{ background: `${category.color}38` }}><i style={{ background: category.color }} /><b dir="auto">{category.name}</b></span>}
        {due && <span className={`due ${due.urgency}`}>{due.label}</span>}
        {task.checklist.length > 0 && <span>{done}/{task.checklist.length} steps</span>}
        {task.notes.trim() && <span>Notes</span>}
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
