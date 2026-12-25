import { useMemo, useState, type ReactNode } from 'react';
import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { Card } from './Card';
import type { Status } from './columns';
import { clockTime, longDay } from './logic';
import { dayIn, plural, type Progress } from './progress';
import { QuickAdd } from './QuickAdd';
import { addDays, dayMonth, monthName, otherMonth, weekOf } from './recap';
import { comesBack, kindOf, moveTo, repeatLabel } from './repeat';
import type { BoardData } from './useBoard';
import type { Task } from './types';

type View = 'week' | 'month';
/** A task on a day: still to do, a later round of a repeating task, or finished that day. */
type Item = { task: Task; as: 'open' | 'again' | 'done' };
const NO_DAY = 'none';
const SHOWN = 3; // tasks in one square of the month

const VIEW = 'calendar-view';
const savedView = (): View => (localStorage.getItem(VIEW) === 'week' ? 'week' : 'month');

/** Every day in sight with its tasks: first what is still to do, by time. */
function fill(tasks: readonly Task[], from: string, to: string, zone: string): Map<string, Item[]> {
  const days = new Map<string, Item[]>();
  const put = (day: string, item: Item) => { if (day >= from && day <= to) days.set(day, [...(days.get(day) ?? []), item]); };
  for (const task of tasks) {
    if (task.status === 'completed') {
      if (task.completed_at) put(dayIn(zone, new Date(task.completed_at)), { task, as: 'done' });
    } else if (task.due_date) {
      put(task.due_date, { task, as: 'open' });
      if (task.repeats) for (const day of comesBack(task.repeats, task.due_date, from, to)) put(day, { task, as: 'again' });
    }
  }
  const key = ({ task, as }: Item) => `${as === 'done' ? 2 : 1}${task.due_time ?? '99:99'}`;
  for (const list of days.values()) list.sort((a, b) => key(a).localeCompare(key(b)) || a.task.position - b.task.position);
  return days;
}

type Props = {
  board: BoardData; tasks: Task[]; category: string | null; progress: Progress; without: ReadonlySet<string>;
  onOpen: (id: string) => void; onMove: (task: Task, status: Status) => void; onBack: () => void;
};

/** Your tasks by day. Drag a task to another day, or open it to choose one. */
export function CalendarPage({ board, tasks, category, progress: p, without, onOpen, onMove, onBack }: Props) {
  const { today, time_zone: zone, week_start: weekStart } = p;
  const [view, setView] = useState<View>(savedView);
  const [day, setDay] = useState(today); // the chosen day
  const [at, setAt] = useState(today); // a day of the week or month in sight
  const [dragging, setDragging] = useState<Task | null>(null);
  const [allLoose, setAllLoose] = useState(false);
  const month = at.slice(0, 7);
  const from = view === 'week' ? weekOf(at, weekStart) : weekOf(`${month}-01`, weekStart);
  const to = view === 'week' ? addDays(from, 6) : addDays(weekOf(addDays(`${otherMonth(month, 1)}-01`, -1), weekStart), 6);
  const days = useMemo(() => {
    const all: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) all.push(d);
    return all;
  }, [from, to]);
  const items = useMemo(() => fill(tasks, from < day ? from : day, to > day ? to : day, zone), [tasks, from, to, day, zone]);
  const loose = useMemo(() => tasks.filter((t) => !t.due_date && t.status !== 'completed').sort((a, b) => a.position - b.position), [tasks]);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  const change = (to: View) => { localStorage.setItem(VIEW, to); setView(to); setAt(day); };
  const turn = (step: number) => setAt(view === 'week' ? addDays(at, step * 7) : `${otherMonth(month, step)}-01`);
  const now = () => { setAt(today); setDay(today); };

  function onDragEnd({ active, over }: DragEndEvent) {
    const task = tasks.find((t) => t.id === dragging?.id);
    setDragging(null);
    board.hold(false);
    if (!task || !over || !active) return;
    const to = String(over.id);
    if (to === (task.due_date ?? NO_DAY)) return;
    const { due_date, due_time, repeats } = task;
    const undo = { label: 'Undo', run: () => { board.setNotice(null); board.update(task.id, { due_date, due_time, repeats }); } };
    if (to === NO_DAY) {
      board.update(task.id, { due_date: null, due_time: null, repeats: null });
      return board.setNotice({ text: `"${task.title}" has no day now${repeats ? ', and does not repeat' : ''}`, action: undo });
    }
    const next = moveTo(repeats, to);
    board.update(task.id, next);
    const again = next.repeats && next.repeats !== repeats ? `. It now repeats ${kindOf(next.repeats) === 'month' ? `on day ${Number(to.slice(8))} of every month` : repeatLabel(next.repeats).toLowerCase().replace(/ (\w)/, (_, c) => ` ${c.toUpperCase()}`)}` : '';
    board.setNotice({ text: `"${task.title}" is on ${longDay(to)} now${again}`, action: undo });
  }

  const colorOf = (t: Task) => board.categories.find((c) => c.id === t.category_id)?.color;
  const chip = (item: Item) => <Chip key={item.task.id} item={item} color={colorOf(item.task)} late={item.as === 'open' && item.task.due_date! < today} onOpen={onOpen} />;
  const chosen = items.get(day) ?? [];
  const title = view === 'month' ? monthName(month) : `${dayMonth(from)} to ${dayMonth(to)}`;

  return (
    <main className="my-progress calendar-page">
      <div className="town-top">
        <div><h2>Calendar</h2></div>
        <button className="secondary back" onClick={onBack}>Back to the board</button>
      </div>
      <DndContext sensors={sensors} collisionDetection={pointerWithin}
        onDragStart={({ active }) => { board.hold(true); setDragging(tasks.find((t) => t.id === active.data.current?.id) ?? null); }}
        onDragEnd={onDragEnd} onDragCancel={() => { setDragging(null); board.hold(false); }}>
        <div className="plan">
          <section className="days-part" aria-label="Days">
            <div className="plan-head">
              <button className="turn" aria-label={view === 'week' ? 'Earlier week' : 'Earlier month'} onClick={() => turn(-1)}>‹</button>
              <h3 aria-live="polite">{title}</h3>
              <button className="turn" aria-label={view === 'week' ? 'Later week' : 'Later month'} onClick={() => turn(1)}>›</button>
              <button className="secondary now-button" onClick={now}>Today</button>
              <div className="switch" role="group" aria-label="Show">
                <button aria-pressed={view === 'week'} onClick={() => change('week')}>Week</button>
                <button aria-pressed={view === 'month'} onClick={() => change('month')}>Month</button>
              </div>
            </div>
            {view === 'month' && <div className="weekday-names" aria-hidden="true">{days.slice(0, 7).map((d) => <span key={d}>{new Date(`${d}T00:00:00Z`).toLocaleDateString('en', { timeZone: 'UTC', weekday: 'short' })}</span>)}</div>}
            <ul className={`days ${view}`}>
              {days.map((d) => {
                const list = items.get(d) ?? [];
                const shown = view === 'week' || list.length <= SHOWN ? list : list.slice(0, SHOWN - 1);
                const open = list.filter((i) => i.as !== 'done').length;
                return (
                  <Day key={d} day={d} past={d < today} className={`${d === today ? ' today' : ''}${d === day ? ' chosen' : ''}${view === 'month' && !d.startsWith(month) ? ' other' : ''}`} onPick={() => setDay(d)}>
                    <button className="date" aria-pressed={d === day} aria-label={`${longDay(d)}${list.length ? `, ${plural(list.length, 'task')}` : ''}`} onClick={() => setDay(d)}>
                      {view === 'week' && <span>{new Date(`${d}T00:00:00Z`).toLocaleDateString('en', { timeZone: 'UTC', weekday: 'short' })}</span>}<b>{Number(d.slice(8))}</b>
                    </button>
                    {shown.map(chip)}
                    {list.length > shown.length && <button className="link rest" onClick={() => setDay(d)}>{list.length - shown.length} more</button>}
                    {view === 'month' && list.length > 0 && (
                      <span className="dots" aria-hidden="true">{list.slice(0, 4).map((i) => <i key={i.task.id} className={i.as} style={{ background: colorOf(i.task) }} />)}{open > 4 && '+'}</span>
                    )}
                  </Day>
                );
              })}
            </ul>
          </section>
          <div className="plan-side">
            <section aria-label="The chosen day">
              <h3>{day === today ? 'Today' : longDay(day)}</h3>
              {day >= today && <QuickAdd key={day} day={day} label={`New task for ${longDay(day)}`} placeholder="Add a task for this day" categories={board.categories} category={category} weekStart={weekStart} onAdd={board.add} />}
              {!chosen.length && <p>{day < today ? 'Nothing on this day.' : 'Nothing planned.'}</p>}
              <ul className="day-list">
                {chosen.map(({ task, as }) => (as === 'again'
                  ? <li key={`${task.id}again`} className="again"><button className="link" dir="auto" onClick={() => onOpen(task.id)}>{task.title}</button><small>Comes back on this day</small></li>
                  : <Lift key={task.id} task={task} from="day" fixed={as === 'done'}>
                      <Card task={task} category={board.categories.find((c) => c.id === task.category_id)} showColumn xp={without.has(task.id) ? 0 : undefined} onOpen={() => onOpen(task.id)} onMove={(s) => onMove(task, s)} />
                    </Lift>))}
              </ul>
            </section>
            <Loose>
              <h3>No day yet {loose.length > 0 && <span>{loose.length}</span>}</h3>
              <p>{loose.length ? 'Drag a task to a day, or open it to choose one.' : 'Every task has a day.'}</p>
              <ul>{(allLoose ? loose : loose.slice(0, 8)).map((task) => <li key={task.id}>{chip({ task, as: 'open' })}</li>)}</ul>
              {!allLoose && loose.length > 8 && <button className="link" onClick={() => setAllLoose(true)}>Show all {loose.length}</button>}
            </Loose>
          </div>
        </div>
        <DragOverlay>{dragging && <span className="day-chip lifted"><i style={{ background: colorOf(dragging) }} /><b dir="auto">{dragging.title}</b></span>}</DragOverlay>
      </DndContext>
    </main>
  );
}

/** One day. Tasks can be dropped on today and on later days. */
function Day({ day, past, className, onPick, children }: { day: string; past: boolean; className: string; onPick: () => void; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: day, disabled: past });
  return <li ref={setNodeRef} data-day={day} className={`day${past ? ' past' : ''}${className}${isOver ? ' over' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) onPick(); }}>{children}</li>;
}

function Loose({ children }: { children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: NO_DAY });
  return <section ref={setNodeRef} className={`loose${isOver ? ' over' : ''}`} aria-label="No day yet">{children}</section>;
}

/** Lets a whole card be dragged. */
function Lift({ task, from, fixed, children }: { task: Task; from: string; fixed: boolean; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `${from}:${task.id}`, data: { id: task.id }, disabled: fixed });
  return <li ref={setNodeRef} {...listeners} className={isDragging ? 'ghost' : undefined}>{children}</li>;
}

function Chip({ item: { task, as }, color, late, onOpen }: { item: Item; color?: string; late: boolean; onOpen: (id: string) => void }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `${as}:${task.id}`, data: { id: task.id }, disabled: as !== 'open' });
  const say = as === 'done' ? ', finished' : as === 'again' ? ', comes back' : late ? ', late' : '';
  return (
    <button ref={setNodeRef} {...listeners} className={`day-chip ${as}${late ? ' late' : ''}${isDragging ? ' ghost' : ''}`} title={task.title}
      aria-label={`${task.title}${task.due_time && as !== 'done' ? `, ${clockTime(task.due_time)}` : ''}${say}`} onClick={() => onOpen(task.id)}>
      {as === 'done' ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l5 5L20 7" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg> : <i style={{ background: color }} />}
      <b dir="auto">{task.title}</b>{task.due_time && as !== 'done' && <small>{clockTime(task.due_time)}</small>}
    </button>
  );
}
