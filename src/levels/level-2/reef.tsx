import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { confetti, play, useLevelState, type LevelView, type Task } from '../api';
import { Creature, SPECIES, creatureOf, type Species } from './creatures';

/** Which finished tasks have hatched, shared between the overlay and the cards. */
let hatched: ReadonlySet<string> = new Set();
const watchers = new Set<() => void>();
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };

const finishers = new Set<(task: Task) => void>();
export function onFinish(task: Task) { finishers.forEach((f) => f(task)); }

export function CardExtra({ task }: { task: Task }) {
  const out = useSyncExternalStore(watch, () => hatched.has(task.id));
  if (task.status !== 'completed') {
    return <p className="egg"><i aria-hidden="true" />{task.size === 'large' ? 'A rare egg' : task.size === 'medium' ? 'A spotted egg' : 'A little egg'}</p>;
  }
  if (!out) return null;
  const species = creatureOf(task);
  return <p className="egg out"><Creature species={species} size={28} />{species.name}</p>;
}

const HATCHES = { small: 'Small tasks', medium: 'Medium tasks', large: 'Large tasks' };

export function Overlay({ tasks, progress }: LevelView) {
  const [state, save] = useLevelState(2, { since: '', found: [] as string[] });
  const [open, setOpen] = useState(false);
  const [born, setBorn] = useState<{ species: Species; fresh: boolean; key: number } | null>(null);

  const struck = new Set(progress.strikes?.map((s) => s.task_id));
  const mine = state?.since
    ? tasks.filter((t) => t.status === 'completed' && t.completed_at && !struck.has(t.id)
      && new Date(t.completed_at).toLocaleDateString('sv', { timeZone: progress.time_zone }) >= state.since)
      .sort((a, b) => a.completed_at!.localeCompare(b.completed_at!))
    : [];
  const count = new Map<string, number>();
  for (const t of mine) count.set(creatureOf(t).id, (count.get(creatureOf(t).id) ?? 0) + 1);
  const found = new Set([...(state?.found ?? []), ...count.keys()]);
  const ids = mine.map((t) => t.id).join();

  // The reef starts counting on the day it is first opened, and never forgets a creature.
  useEffect(() => {
    if (!state) return;
    if (!state.since) save({ since: progress.today, found: [] });
    else if (found.size > state.found.length) save({ ...state, found: [...found] });
  });

  useEffect(() => {
    hatched = new Set(ids.split(','));
    watchers.forEach((f) => f());
  }, [ids]);

  const known = useRef(found);
  known.current = found;
  useEffect(() => {
    let timer = 0;
    const hello = (task: Task) => {
      const species = creatureOf(task);
      setBorn({ species, fresh: !known.current.has(species.id), key: Date.now() });
      clearTimeout(timer);
      timer = window.setTimeout(() => setBorn(null), 3600);
    };
    finishers.add(hello);
    return () => { finishers.delete(hello); clearTimeout(timer); };
  }, []);

  const swimmers = mine.slice(-4).map(creatureOf);
  return (
    <>
      <div className="bubbles" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div>
      {swimmers.map((s, i) => (
        <div key={i} className={`swimmer s${i}`} aria-hidden="true"><Creature species={s} size={38} /></div>
      ))}
      {born && (
        <div className="hatch" role="status" key={born.key}>
          <Creature species={born.species} size={84} />
          <p><b>{born.species.name}!</b>{born.fresh ? 'New in your reef book' : 'Hello again'}</p>
        </div>
      )}
      <button className="reef-button" aria-label={`Reef book, ${found.size} of ${SPECIES.length} creatures found`} onClick={() => { play('task'); setOpen(true); }}>
        <Creature species={SPECIES[4]} size={34} />
        <b>{found.size}/{SPECIES.length}</b>
      </button>
      {open && <Book found={found} count={count} onClose={() => setOpen(false)} />}
    </>
  );
}

function Book({ found, count, onClose }: { found: ReadonlySet<string>; count: ReadonlyMap<string, number>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [hello, setHello] = useState<string | null>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const all = found.size === SPECIES.length;
  return (
    <dialog ref={ref} className="reef-book" aria-label="Reef book" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet">
        <h2>{all ? 'Your reef is complete!' : 'Reef book'}</h2>
        <p>Every finished task hatches a sea creature. {found.size} of {SPECIES.length} found. Tap one to say hello.</p>
        <ul>
          {SPECIES.map((s) => {
            const have = found.has(s.id);
            const n = count.get(s.id) ?? 0;
            return (
              <li key={s.id}>
                <button className={`${have ? 'have' : ''}${hello === s.id ? ' wave' : ''}`} disabled={!have}
                  onAnimationEnd={() => setHello(null)}
                  onClick={(e) => { setHello(s.id); play('task'); const b = e.currentTarget.getBoundingClientRect(); confetti(b.left + b.width / 2, b.top + 20, 14, 5); }}>
                  <Creature species={s} size={58} shadow={!have} />
                  <b>{have ? s.name : '???'}</b>
                  <small>{have ? (n > 1 ? `${n} friends` : n ? '1 friend' : 'Found') : HATCHES[s.size]}</small>
                </button>
              </li>
            );
          })}
        </ul>
        <footer><span>{all ? 'You found them all.' : 'Bigger tasks hide rarer creatures.'}</span><button className="primary" onClick={onClose}>Close</button></footer>
      </div>
    </dialog>
  );
}
