import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from './Dialog';
import { explainDue, nextDayFor } from './logic';
import { XP } from './progress';
import type { Category, Size, Step, Task } from './types';

type Props = {
  task: Task; categories: Category[];
  onChange: (patch: Partial<Task>) => void; onDelete: () => void; onClose: () => void;
};

/** The database may return the parts of a step in another order, so compare only their content. */
const stepsKey = (steps: Step[]) => JSON.stringify(steps.map((s) => [s.id, s.text, s.done]));

export function TaskDialog({ task, categories, onChange, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [steps, setSteps] = useState<Step[]>(task.checklist);
  const [newStep, setNewStep] = useState('');
  const pending = useRef<Partial<Task>>({});
  const timer = useRef<number>(undefined);
  const change = useRef(onChange);
  change.current = onChange;
  /** What the saved task looks like as far as this window knows. */
  const known = useRef({ title: task.title, notes: task.notes, steps: stepsKey(task.checklist) });

  function saveNow() {
    clearTimeout(timer.current);
    const { title, notes, checklist } = pending.current;
    if (title !== undefined) known.current.title = title;
    if (notes !== undefined) known.current.notes = notes;
    if (checklist) known.current.steps = stepsKey(checklist);
    if (Object.keys(pending.current).length) change.current(pending.current);
    pending.current = {};
  }
  /** Typing is saved after a short pause, and always when the window closes. */
  function saveSoon(patch: Partial<Task>) {
    pending.current = { ...pending.current, ...patch };
    clearTimeout(timer.current);
    timer.current = window.setTimeout(saveNow, 600);
  }
  useEffect(() => {
    window.addEventListener('pagehide', saveNow);
    return () => { window.removeEventListener('pagehide', saveNow); saveNow(); };
  }, []);

  // The task was changed on another screen: show it here too, except in a field you are typing in.
  useEffect(() => {
    const typing = pending.current;
    if (!('title' in typing) && task.title !== known.current.title) {
      known.current.title = task.title;
      setTitle(task.title);
    }
    if (!('notes' in typing) && task.notes !== known.current.notes) {
      known.current.notes = task.notes;
      setNotes(task.notes);
    }
    const key = stepsKey(task.checklist);
    if (!('checklist' in typing) && key !== known.current.steps) {
      known.current.steps = key;
      setSteps(task.checklist);
    }
  }, [task.title, task.notes, task.checklist]);

  function changeSteps(next: Step[], now = true) {
    setSteps(next);
    saveSoon({ checklist: next.filter((s) => s.text.trim()) });
    if (now) saveNow();
  }
  function addStep(e: FormEvent) {
    e.preventDefault();
    if (!newStep.trim()) return;
    changeSteps([...steps, { id: crypto.randomUUID(), text: newStep.trim(), done: false }]);
    setNewStep('');
  }

  return (
    <Dialog label="Edit task" onClose={onClose}>
      <label className="field">Title
        <input className="big" dir="auto" maxLength={300} value={title}
          onChange={(e) => { setTitle(e.target.value); if (e.target.value.trim()) saveSoon({ title: e.target.value.trim() }); }}
          onBlur={() => { if (!title.trim()) setTitle(task.title); }} />
      </label>

      <fieldset>
        <legend>Size</legend>
        <div className="sizes">
          {(['small', 'medium', 'large'] as Size[]).map((s) => (
            <label key={s}><input type="radio" name="size" checked={task.size === s} onChange={() => onChange({ size: s })} />
              <span>{s[0].toUpperCase() + s.slice(1)}<small>{XP[s]} XP</small></span></label>
          ))}
        </div>
      </fieldset>

      <div className="when">
        <label className="field">Due date
          <input type="date" value={task.due_date ?? ''} max="9999-12-31"
            onChange={(e) => onChange(e.target.value ? { due_date: e.target.value } : { due_date: null, due_time: null })} />
        </label>
        <label className="field">Time (optional)
          <input type="time" value={task.due_time ?? ''}
            onChange={(e) => {
              const time = e.target.value.slice(0, 5) || null;
              onChange(time && !task.due_date ? { due_time: time, due_date: nextDayFor(time) } : { due_time: time });
            }} />
        </label>
        <label className="field">Category
          <select value={task.category_id ?? ''} onChange={(e) => onChange({ category_id: e.target.value || null })}>
            <option value="">None</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        {task.due_date && (
          <p className="hint" role="status">
            {explainDue(task.due_date, task.due_time)}
            {task.due_time && <button className="link" onClick={() => onChange({ due_time: null })}>Remove time</button>}
          </p>
        )}
      </div>

      <fieldset>
        <legend>Checklist</legend>
        <ul className="steps">
          {steps.map((s) => (
            <li key={s.id}>
              <input type="checkbox" checked={s.done} aria-label={`Done: ${s.text}`}
                onChange={() => changeSteps(steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))} />
              <input className={s.done ? 'done' : ''} dir="auto" value={s.text} aria-label="Step"
                onChange={(e) => changeSteps(steps.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)), false)} />
              <button aria-label={`Remove step: ${s.text}`} onClick={() => changeSteps(steps.filter((x) => x.id !== s.id))}>✕</button>
            </li>
          ))}
        </ul>
        <form className="add" onSubmit={addStep}>
          <input aria-label="New step" placeholder="Add a step, press Enter" dir="auto" value={newStep} onChange={(e) => setNewStep(e.target.value)} />
          <button aria-label="Add step">+</button>
        </form>
      </fieldset>

      <label className="field">Notes
        <textarea dir="auto" rows={4} value={notes} onChange={(e) => { setNotes(e.target.value); saveSoon({ notes: e.target.value }); }} />
      </label>

      <footer>
        <button className="danger" onClick={() => { pending.current = {}; onDelete(); }}>Delete task</button>
        <span>Saves by itself</span>
        <button className="primary" onClick={onClose}>Done</button>
      </footer>
    </Dialog>
  );
}
