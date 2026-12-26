import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Dialog } from './Dialog';
import { BuildingPicture, Hills } from './Drawings';
import { LEVELS } from './levels';
import { Safe } from './LevelParts';
import { plural, XP, type Progress } from './progress';
import { GAP, newestThatFit, streets, type Building } from './town';
import type { Category } from './types';

const NAMES = { flower: 'flowers', tree: 'tree', bench: 'bench', house: 'house', shop: 'shop', clock: 'clock tower', bridge: 'bridge', windmill: 'windmill', castle: 'castle' };
const SIZES = { small: 'Small', medium: 'Medium', large: 'Large' };

const styleOf = (neighborhood: number) => LEVELS.get(neighborhood)?.neighborhood;
const nameOf = (neighborhood: number) => styleOf(neighborhood)?.name ?? (neighborhood === 1 ? 'Home Street' : `Neighborhood ${neighborhood}`);
const titleOf = (b: Building) => b.task?.title ?? 'A deleted task';

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

type StreetProps = { neighborhood: number; buildings: Building[]; colors: Map<string, string>; onOpen: (id: string) => void; fresh?: ReadonlySet<string> };

/** One street: the land, and the buildings standing on it. */
const Street = memo(function Street({ neighborhood, buildings, colors, onOpen, fresh }: StreetProps) {
  const style = styleOf(neighborhood);
  const Backdrop = style?.Backdrop ?? Hills;
  return (
    <div className="street">
      <div className="land" aria-hidden="true"><Safe fallback={<Hills />}><Backdrop /></Safe></div>
      <ul style={{ gap: GAP }}>
        {buildings.map((b) => {
          const color = b.task?.category_id ? colors.get(b.task.category_id) : undefined;
          return (
            <li key={b.id} className={fresh?.has(b.id) ? 'fresh' : undefined}>
              <button className="lot" title={titleOf(b)} aria-label={`${titleOf(b)}, ${NAMES[b.kind]}`} onClick={() => onOpen(b.id)}>
                <Safe fallback={<BuildingPicture building={b} color={color} />}>
                  <BuildingPicture building={b} color={color} Draw={style?.Building} />
                </Safe>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
});

type Shared = { town: Building[]; categories: Category[]; onOpen: (id: string) => void };
const useColors = (categories: Category[]) => useMemo(() => new Map(categories.map((c) => [c.id, c.color])), [categories]);

/** The newest part of the town, above the board. Only on a computer. */
export function TownBand({ town, categories, onOpen, newest, onGo, pet, onPet }: Shared & { newest: number; onGo: (page: Page) => void; pet?: ReactNode; onPet?: () => void }) {
  const [ref, width] = useWidth();
  const colors = useColors(categories);
  const here = useMemo(() => town.filter((b) => b.neighborhood === newest), [town, newest]);
  const shown = useMemo(() => newestThatFit(here, width), [here, width]);

  // Buildings that appear while you watch grow out of the ground. The ones already there stand still.
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!width) return;
    const added = seen.current ? here.filter((b) => !seen.current!.has(b.id)).map((b) => b.id) : [];
    seen.current = new Set(here.map((b) => b.id));
    if (added.length && added.length < 5) setFresh((old) => new Set([...old, ...added]));
  }, [here, width]);

  return (
    <section className="town-band" aria-label="Your town">
      <div className="sign">
        <h2>{nameOf(newest)}</h2>
        <p>{here.length ? plural(here.length, 'finished task') : 'Finish a task to build here.'}</p>
        {onPet && <button className="link" onClick={onPet}>Choose a pet</button>}
      </div>
      <div className="middle" ref={ref}>{pet}</div>
      <div className="ways">
        <button className="secondary" onClick={() => onGo('calendar')}>Calendar</button>
        <button className="secondary" onClick={() => onGo('progress')}>My progress</button>
        <button className="secondary wide" onClick={() => onGo('town')}>See the whole town</button>
      </div>
      <Street neighborhood={newest} buildings={shown} colors={colors} onOpen={onOpen} fresh={fresh} />
    </section>
  );
}

type TownPageProps = Shared & {
  filter: Category | undefined; progress: Progress; onBack: () => void; onWeekStart: (day: number) => Promise<boolean>;
  park: ReactNode;
};

/** The whole town: every task you ever finished, one neighborhood per level. */
export function TownPage({ town, categories, onOpen, filter, progress, onBack, onWeekStart, park }: TownPageProps) {
  const [ref, width] = useWidth();
  const [search, setSearch] = useState('');
  const [failed, setFailed] = useState(false);
  const [choosing, setChoosing] = useState<number | null>(null); // shown at once, while it is being saved
  const colors = useColors(categories);
  const shown = useMemo(() => (filter ? town.filter((b) => b.task?.category_id === filter.id) : town), [town, filter]);
  const words = search.trim().toLocaleLowerCase();
  const found = words ? shown.filter((b) => b.task && `${b.task.title}\n${b.task.notes}`.toLocaleLowerCase().includes(words)).reverse() : [];
  const neighborhoods = useMemo(() => {
    const all = new Map<number, Building[]>();
    if (!filter) all.set(progress.unlocked, []);
    for (const b of shown) all.set(b.neighborhood, [...(all.get(b.neighborhood) ?? []), b]);
    return [...all].sort(([a], [b]) => b - a).map(([n, list]) => ({ n, count: list.length, rows: streets(list, width - 24) }));
  }, [shown, width, filter, progress.unlocked]);

  return (
    <main className="town">
      <div className="town-top">
        <div>
          <h2>Your town</h2>
          <p>{filter
            ? <>{plural(shown.length, 'finished task')} in <b dir="auto">{filter.name}</b></>
            : town.length ? `${plural(town.length, 'finished task')}. Select a building to see its task.` : 'Your first finished task builds the first house, tree or landmark.'}</p>
        </div>
        <button className="secondary back" onClick={onBack}>Back to the board</button>
        {town.length > 0 && (
          <input type="search" dir="auto" aria-label="Find a finished task" placeholder="Find a finished task" value={search} onChange={(e) => setSearch(e.target.value)} />
        )}
      </div>
      {!words && !filter && park}
      {words && (
        <ul className="found">
          {found.slice(0, 50).map((b) => (
            <li key={b.id}><button onClick={() => onOpen(b.id)}><span dir="auto">{titleOf(b)}</span><small>{when(b, progress, 'short')}</small></button></li>
          ))}
          {!found.length && <li>No finished task matches.</li>}
          {found.length > 50 && <li>Showing the newest 50 of {found.length}. Type more to narrow it down.</li>}
        </ul>
      )}
      <div ref={ref}>
        {!words && width > 0 && neighborhoods.map(({ n, count, rows }) => (
          <section className="neighborhood" key={n} aria-label={nameOf(n)}>
            <h3>{nameOf(n)}<span>{count ? plural(count, 'finished task') : 'Ready for your next finished task'}</span></h3>
            {(rows.length ? rows : [[]]).map((row, i) => (
              <Street key={i} neighborhood={n} buildings={row} colors={colors} onOpen={onOpen} />
            ))}
          </section>
        ))}
      </div>
      <fieldset className="week">
        <legend>My week starts on</legend>
        {['Sunday', 'Monday'].map((day, i) => (
          <label key={day}><input type="radio" name="week" checked={(choosing ?? progress.week_start) === i}
            onChange={async () => { setChoosing(i); setFailed(!(await onWeekStart(i))); setChoosing(null); }} />{day}</label>
        ))}
        <p>When a new week starts, finished tasks leave the Completed column. You always find them here.</p>
        {failed && <p className="error" role="alert">This was not saved. Check your connection and try again.</p>}
      </fieldset>
    </main>
  );
}

function when({ finished }: Building, { time_zone: timeZone }: Progress, style: 'short' | 'long') {
  return new Date(finished ?? Date.now()).toLocaleDateString('en', style === 'long'
    ? { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
    : { timeZone, day: 'numeric', month: 'short', year: 'numeric' });
}

/** The finished task behind a building. */
export function BuildingDialog({ building: b, category, progress, xp, onEdit, onClose }: {
  building: Building; category?: Category; progress: Progress; xp?: number; onEdit: () => void; onClose: () => void;
}) {
  const task = b.task;
  return (
    <Dialog label={titleOf(b)} onClose={onClose} tone="sky">
      <div className="visit">
        <BuildingPicture building={b} color={category?.color} Draw={styleOf(b.neighborhood)?.Building} />
        <h2 dir="auto">{titleOf(b)}</h2>
        <p>Finished on {when(b, progress, 'long')}</p>
        <div className="tags">
          <span>{SIZES[b.size]}</span><span className={xp === 0 ? 'earned none' : 'earned'}>{xp === 0 ? '0 XP' : `+${XP[b.size]} XP`}</span>
          {category && <span className="cat"><i style={{ background: category.color }} /><b dir="auto">{category.name}</b></span>}
        </div>
      </div>
      {task ? (
        <>
          {task.checklist.length > 0 && (
            <ul className="done-steps">{task.checklist.map((s) => <li key={s.id} dir="auto">{s.done ? '✓' : '○'} {s.text}</li>)}</ul>
          )}
          {task.notes.trim() && <p className="done-notes" dir="auto">{task.notes}</p>}
        </>
      ) : <p>You deleted this task later. The work was still done, so its building stays.</p>}
      <footer>
        {task ? <button className="secondary" onClick={onEdit}>Edit task</button> : <span />}
        <button className="primary" onClick={onClose}>Close</button>
      </footer>
    </Dialog>
  );
}

/** The pages on a phone. */
export type Page = 'board' | 'calendar' | 'town' | 'progress';
export function Tabs({ page, added, onGo }: { page: Page; added: number; onGo: (page: Page) => void }) {
  const tab = (to: Page) => ({ 'aria-current': page === to ? 'page' as const : undefined, onClick: () => onGo(to) });
  return (
    <nav className="tabs" aria-label="Pages">
      <button {...tab('board')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h4v16H3zM10 4h4v11h-4zM17 4h4v7h-4z" fill="currentColor" /></svg>Board
      </button>
      <button {...tab('calendar')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2h3v2h4V2h3v2h4v17H3V4h4zM6 10v8h12v-8zm2 2h3v3H8z" fill="currentColor" fillRule="evenodd" /></svg>Calendar
      </button>
      <button {...tab('town')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12 9 5l7 7v8h-5v-5H7v5H2zM18 20V9l-4-4 2-2 6 6v11z" fill="currentColor" /></svg>Town
        {added > 0 && <b aria-label={`${added} new`}>+{added}</b>}
      </button>
      <button {...tab('progress')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h4v3a5 5 0 0 1-4.6 5A5 5 0 0 1 13 15.9V18h4v3H7v-3h4v-2.1A5 5 0 0 1 7.6 13 5 5 0 0 1 3 8V5h4zm-2 4v1a3 3 0 0 0 2 2.8V7zm14 0h-2v3.8A3 3 0 0 0 19 8z" fill="currentColor" /></svg>Progress
      </button>
    </nav>
  );
}
