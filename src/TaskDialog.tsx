import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from './Dialog';
import { XP } from './progress';
import type { Category, Size, Step, Task } from './types';

type Props = {
  task: Task; categories: Category[];
  onChange: (patch: Partial<Task>) => void; onDelete: () => void; onClose: () => void;
};

export function TaskDialog({ task, categories, onChange, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [steps, setSteps] = useState<Step[]>(task.checklist);
  const [newStep, setNewStep] = useState('');
  const pending = useRef<Partial<Task>>({});
  const timer = useRef<number>(undefined);
  const change = useRef(onChange);
  change.current = onChange;

  function saveNow() {
    clearTimeout(timer.current);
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

      <div className="pair">
        <label className="field">Due date
          <input type="date" value={task.due_date ?? ''} max="9999-12-31"
            onChange={(e) => onChange({ due_date: e.target.value || null })} />
        </label>
        <label className="field">Category
          <select value={task.category_id ?? ''} onChange={(e) => onChange({ category_id: e.target.value || null })}>
            <option value="">None</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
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
