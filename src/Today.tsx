import { Dialog } from './Dialog';
import { Card } from './Card';
import { describeDue, dueNow } from './logic';
import type { Status } from './columns';
import type { Category, Task } from './types';

export function TodayChip({ tasks, onOpen }: { tasks: Task[]; onOpen: () => void }) {
  const { late, today } = dueNow(tasks);
  const count = late.length + today.length;
  return (
    <button className={`chip today-chip${late.length ? ' late' : ''}`} onClick={onOpen}
      aria-label={count ? `Today: ${count} due${late.length ? `, ${late.length} late` : ''}` : 'Today: nothing due'}>
      Today{count > 0 && <b>{count}</b>}
    </button>
  );
}

type Props = {
  tasks: Task[]; categories: Category[];
  onOpen: (id: string) => void; onMove: (task: Task, status: Status) => void; onClose: () => void;
};

/** Everything that is late or due today, from all columns and categories. */
export function TodayDialog({ tasks, categories, onOpen, onMove, onClose }: Props) {
  const { late, today, next } = dueNow(tasks);
  const group = (name: string, list: Task[]) => list.length > 0 && (
    <section aria-label={name}>
      <h3>{name}<span>{list.length}</span></h3>
      <ul>
        {list.map((task) => (
          <li key={task.id}>
            <Card task={task} category={categories.find((c) => c.id === task.category_id)} showColumn
              onOpen={() => onOpen(task.id)} onMove={(status) => onMove(task, status)} />
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <Dialog label="Today" onClose={onClose}>
      <div className="today-list">
        <h2>Today</h2>
        {group('Late', late)}
        {group('Due today', today)}
        {!late.length && !today.length && (
          <p className="info">
            Nothing is due today.
            {next && <> Next is <button className="link" dir="auto" onClick={() => onOpen(next.id)}>{next.title}</button>, {describeDue(next.due_date!, next.due_time).label.toLowerCase()}.</>}
          </p>
        )}
      </div>
      <footer><span>Tasks get here by their due date</span><button className="primary" onClick={onClose}>Close</button></footer>
    </Dialog>
  );
}
