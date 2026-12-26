import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from './Dialog';
import { dateOf, explainDue, longDay, nextDayFor } from './logic';
import { everyMonth, everyWeek, EVERY_DAY, hasDay, kindOf, moveTo, nextDue, toggleDay, WEEKDAYS, weekdayOf, type Kind } from './repeat';
import type { Patch } from './useBoard';
import { XP } from './progress';
import { duration } from './recap';
import { GiveRow } from './Friends';
import type { FriendName } from './friends';
import type { Category, Size, Step, Task } from './types';

type Props = {
  task: Task; categories: Category[]; weekStart: number;
  onChange: (patch: Patch) => void; onDelete: () => void; onClose: () => void; onFocus: () => void;
  friends: readonly FriendName[]; onGive: (friend: FriendName) => Promise<string | null>;
};

/** The database may return the parts of a step in another order, so compare only their content. */
const stepsKey = (steps: Step[]) => JSON.stringify(steps.map((s) => [s.id, s.text, s.done]));

export function TaskDialog({ task, categories, weekStart, onChange, onDelete, onClose, onFocus, friends, onGive }: Props) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [steps, setSteps] = useState<Step[]>(task.checklist);
  const [newStep, setNewStep] = useState('');
  const pending = useRef<Partial<Task>>({});
  const timer = useRef<number>(undefined);
  const change = useRef(onChange);
  change.current = onChange;
  /** What the saved task looks like as far as this window knows. */
  const known = useRef({ title: task.title, notes: task.notes, steps: task.checklist });

  function saveNow() {
    clearTimeout(timer.current);
    const { title, notes, checklist } = pending.current;
    if (title !== undefined) known.current.title = title;
    if (notes !== undefined) known.current.notes = notes;
    if (Object.keys(pending.current).length) {
      change.current(checklist ? { ...pending.current, stepsBase: known.current.steps } : pending.current);
    }
    if (checklist) known.current.steps = checklist;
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
    if (!('checklist' in typing) && stepsKey(task.checklist) !== stepsKey(known.current.steps)) {
      known.current.steps = task.checklist;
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

  const finished = task.status === 'completed'; // its next one is already on the board
  const today = dateOf(new Date());
  const day = task.due_date ?? today;
  const [choosingDays, setChoosingDays] = useState(false);
  const repeat: Kind = finished || !task.repeats ? '' : choosingDays ? 'days' : kindOf(task.repeats);

  function changeDay(date: string) {
    if (!date) return onChange({ due_date: null, due_time: null, repeats: null });
    onChange(choosingDays ? { due_date: date } : moveTo(finished ? null : task.repeats, date));
  }
  function changeRepeat(kind: Kind) {
    setChoosingDays(kind === 'days');
    const repeats = kind === '' ? null : kind === 'day' ? EVERY_DAY : kind === 'month' ? everyMonth(day) : everyWeek(day);
    onChange(repeats ? { repeats, due_date: day } : { repeats });
  }

  return (
    <Dialog label="Edit task" onClose={onClose}>
      {task.given_by && <p className="given-by">From <b dir="auto">{task.given_by}</b></p>}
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
            onChange={(e) => changeDay(e.target.value)} />
        </label>
        <label className="field">Time (optional)
          <input type="time" value={task.due_time ?? ''}
            onChange={(e) => {
              const time = e.target.value.slice(0, 5) || null;
              onChange(time && !task.due_date ? { due_time: time, due_date: nextDayFor(time) } : { due_time: time });
            }} />
        </label>
        {!finished && (
          <label className="field">Repeat
            <select aria-label="Repeat" value={repeat} onChange={(e) => changeRepeat(e.target.value as Kind)}>
              <option value="">Never</option>
              <option value="day">Every day</option>
              <option value="week">Every {WEEKDAYS[weekdayOf(day)]}</option>
              <option value="days">Chosen days</option>
              <option value="month">Every month</option>
            </select>
          </label>
        )}
        {repeat === 'days' && (
          <div className="weekdays" role="group" aria-label="Repeat on">
            {WEEKDAYS.map((_, i) => (i + weekStart) % 7).map((i) => (
              <button key={i} aria-pressed={hasDay(task.repeats!, i)} aria-label={WEEKDAYS[i]}
                onClick={() => onChange({ repeats: toggleDay(task.repeats!, i) })}>{WEEKDAYS[i].slice(0, 2)}</button>
            ))}
          </div>
        )}
        {task.due_date && (
          <p className="hint" role="status">
            {explainDue(task.due_date, task.due_time)}
            {task.due_time && <button className="link" onClick={() => onChange({ due_time: null })}>Remove time</button>}
            {repeat && <><br />When you finish it, the next one is due {longDay(nextDue(task.repeats!, day, today))}.</>}
          </p>
        )}
      </div>

      <label className="field">Category
        <select value={task.category_id ?? ''} onChange={(e) => onChange({ category_id: e.target.value || null })}>
          <option value="">None</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>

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

      {(!finished || task.focus_seconds >= 60) && (
        <div className="row focus-row">
          {!finished && <button className="secondary" onClick={onFocus}>Focus timer</button>}
          <span>{task.focus_seconds >= 60 ? `Focused for ${duration(Math.floor(task.focus_seconds / 60))} so far` : 'Work on this task with a calm countdown'}</span>
        </div>
      )}

      {!finished && !task.repeats && !task.given_by && <GiveRow friends={friends} onGive={(friend) => { saveNow(); return onGive(friend); }} />}

      <label className="field">Notes
        <textarea dir="auto" rows={4} value={notes} onChange={(e) => { setNotes(e.target.value); saveSoon({ notes: e.target.value }); }} />
      </label>

      <footer>
        <button className="danger" onClick={() => { pending.current = {}; onDelete(); }}>{task.given_by && !finished ? 'Give it back' : 'Delete task'}</button>
        <span>Saves by itself</span>
        <button className="primary" onClick={onClose}>Done</button>
      </footer>
    </Dialog>
  );
}
