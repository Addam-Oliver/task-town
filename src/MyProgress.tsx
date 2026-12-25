import { useCallback, useEffect, useMemo, useState } from 'react';
import { ALL_BADGES, BADGES, medalText, nextBadges, type Badge } from './badges';
import { plural, type Progress } from './progress';
import { addDays, bestDay, dayMonth, dayName, duration, fullDay, markOf, monthName, monthRows, otherMonth, weeks, type Day, type Week } from './recap';
import { supabase } from './supabase';

type Mine = { counts: Record<string, number>; badges: Record<string, string>; days: Day[]; xp: Record<string, number>; focus: Record<string, number> };
type Friend = { name: string; me: boolean; level: number; xp: number; tasks: number };
type Friends = { from: string; shown: boolean; people: Friend[]; last: { name: string; me: boolean; xp: number } | null };

const MARKS = { reached: 'goal reached', frozen: 'a freeze was used', some: '' };

/** Your records, calendar, weeks and badges, and how your friends are doing this week. */
export function MyProgress({ p, onBack }: { p: Progress; onBack: () => void }) {
  const [mine, setMine] = useState<Mine | null>(null);
  const [friends, setFriends] = useState<Friends | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([supabase.rpc('my_progress'), supabase.rpc('leaderboard')]);
    if (a.data) setMine(a.data as Mine);
    if (b.data) setFriends(b.data as Friends);
    setFailed(!!a.error || !!b.error);
  }, []);
  useEffect(() => { void load(); }, [load, p.xp, p.finished, p.today, p.goal, p.focus, p.week_start]);
  // Friends work on their own screens, so look again now and then while this page is open.
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 60_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <main className="my-progress">
      <div className="town-top">
        <div><h2>My progress</h2></div>
        <button className="secondary back" onClick={onBack}>Back to the board</button>
      </div>
      {failed && (
        <p className="error" role="alert">{mine ? 'This may not be up to date.' : 'Your progress could not be loaded.'} Check your connection. <button className="link" onClick={load}>Try again</button></p>
      )}
      {!mine && !failed && <p>Loading...</p>}
      {mine && (
        <>
          <Records mine={mine} />
          <div className="two">
            <Calendar days={mine.days} p={p} />
            {friends && <Leaderboard friends={friends} head={!!p.is_head} onChange={setFriends} />}
          </div>
          <Weeks list={weeks(mine.days, mine.xp, mine.focus, p.today, p.week_start)} />
          <Badges mine={mine} />
        </>
      )}
    </main>
  );
}

function Records({ mine: { counts, days } }: { mine: Mine }) {
  const best = bestDay(days);
  return (
    <ul className="records" aria-label="Your records">
      <li><b>{plural(counts.streak, 'day')}</b><span>best streak</span></li>
      <li><b>{plural(best?.finished ?? 0, 'task')}</b><span>best day{best && `, ${dayMonth(best.day)}`}</span></li>
      <li><b>{plural(counts.tasks, 'task')}</b><span>finished so far</span></li>
      <li><b>{duration(counts.focus)}</b><span>focused so far</span></li>
    </ul>
  );
}

function Calendar({ days, p }: { days: Day[]; p: Progress }) {
  const now = p.today.slice(0, 7);
  const [month, setMonth] = useState(now);
  const known = useMemo(() => new Map(days.map((d) => [d.day, d])), [days]);
  const first = (days[0]?.day ?? p.today).slice(0, 7);
  const rows = monthRows(month, p.week_start);
  const names = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const reached = days.filter((d) => d.day.startsWith(month) && markOf(d) === 'reached').length;
  return (
    <section className="calendar" aria-label="Calendar">
      <h3>
        <button aria-label="Earlier month" disabled={month <= first} onClick={() => setMonth(otherMonth(month, -1))}>‹</button>
        {monthName(month)}
        <button aria-label="Later month" disabled={month >= now} onClick={() => setMonth(otherMonth(month, 1))}>›</button>
      </h3>
      <table>
        <thead><tr>{names.map((_, i) => names[(i + p.week_start) % 7]).map((n) => <th key={n} scope="col">{n}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((day, j) => {
                if (!day) return <td key={j} />;
                const d = known.get(day);
                const mark = markOf(d);
                const story = [d?.finished ? `${plural(d.finished, 'task')} finished` : '', mark ? MARKS[mark] : ''].filter(Boolean).join(', ');
                return (
                  <td key={j}>
                    <span className={`${mark ?? ''}${day === p.today ? ' now' : ''}${day > p.today ? ' ahead' : ''}`} title={`${fullDay(day)}${story && `: ${story}`}`}>
                      {Number(day.slice(8))}{story && <i className="only-read">: {story}</i>}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="legend"><span><i className="reached" />Goal reached</span><span><i className="frozen" />Freeze used</span><span><i className="some" />Some tasks</span></p>
      {reached > 0 && <p>You reached your goal on {plural(reached, 'day')} {month === now ? 'this month' : `in ${monthName(month).split(' ')[0]}`}.</p>}
    </section>
  );
}

function Leaderboard({ friends, head, onChange }: { friends: Friends; head: boolean; onChange: (f: Friends) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const { people, last } = friends;
  const place = (f: Friend) => 1 + people.filter((x) => x.xp > f.xp).length;
  async function show(on: boolean) {
    setBusy(true);
    const { data, error } = await supabase.rpc('show_me', { show: on });
    setBusy(false);
    setError(!!error);
    if (data) onChange(data as Friends);
  }
  return (
    <section className="friends" aria-label="Friends this week">
      <h3>Friends this week</h3>
      {last && <p className="last">{last.me ? 'You' : <b dir="auto">{last.name}</b>} won last week with {last.xp.toLocaleString('en')} XP!</p>}
      <ol>
        {people.map((f, i) => (
          <li key={i} className={f.me ? 'me' : undefined}>
            <b className={`place${f.xp > 0 && place(f) <= 3 ? ` p${place(f)}` : ''}`}>{f.xp > 0 ? place(f) : '-'}</b>
            <div><b dir="auto">{f.name}{f.me && ' (you)'}</b><span>Level {f.level}, {plural(f.tasks, 'task')}</span></div>
            <strong>{f.xp.toLocaleString('en')} XP</strong>
          </li>
        ))}
      </ol>
      {people.length === 1 && <p>{head ? 'Only you so far. Friends appear here after their first login. You add them under People.' : 'Only you so far.'}</p>}
      <label className="check"><input type="checkbox" checked={friends.shown} disabled={busy} onChange={(e) => show(e.target.checked)} />Show me to the others</label>
      <p className="hint">Everybody who uses this Task Town sees first names, levels, XP and how many tasks. Never the tasks themselves.</p>
      {error && <p className="error" role="alert">That was not saved. Check your connection and try again.</p>}
    </section>
  );
}

function Weeks({ list }: { list: Week[] }) {
  const [shown, setShown] = useState(4);
  return (
    <section className="weeks" aria-label="Your weeks">
      <h3>Your weeks</h3>
      <ul>
        {list.slice(0, shown).map((w, i) => {
          const before = list[i + 1];
          const more = before?.from === addDays(w.from, -7) ? w.tasks - before.tasks : 0;
          return (
            <li key={w.from}>
              <h4>{i === 0 ? 'This week' : `${dayMonth(w.from)} to ${dayMonth(w.to)}`}</h4>
              <p>
                {w.tasks ? <><b>{plural(w.tasks, 'task')}</b> and <b>{w.xp.toLocaleString('en')} XP</b>{w.reached > 0 && <>, goal reached on {plural(w.reached, 'day')}</>}.{more > 0 && ` That is ${plural(more, 'task')} more than the week before.`}</> : i === 0 ? 'Nothing finished yet. A fresh start!' : 'A quiet week.'}
                {w.best && w.tasks > w.best.tasks && ` Busiest on ${dayName(w.best.day)}, with ${w.best.tasks}.`}
                {w.focus > 0 && ` Focused for ${duration(w.focus)}.`}
              </p>
            </li>
          );
        })}
      </ul>
      {list.length > shown && <button className="link" onClick={() => setShown(shown + 8)}>Show earlier weeks</button>}
    </section>
  );
}

export function Medal({ badge, faded }: { badge: Pick<Badge, 'kind' | 'number'>; faded?: boolean }) {
  const { icon, color, ink } = BADGES[badge.kind];
  return (
    <svg className="medal" viewBox="0 0 64 76" aria-hidden="true">
      <path d="M20 48l-6 26 18-9 18 9-6-26z" fill={faded ? '#d9d3e6' : ink} />
      <circle cx="32" cy="32" r="30" fill={faded ? '#efecf5' : color} stroke={faded ? '#d9d3e6' : ink} strokeWidth="3" />
      <g color={faded ? '#6b5f85' : ink}>
        <svg x="21" y="7" width="22" height="22" viewBox="0 0 24 24"><path d={icon} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <text x="32" y="48" textAnchor="middle" fontSize={medalText(badge).length > 3 ? 16 : 19} fontWeight="800" fill="currentColor">{medalText(badge)}</text>
      </g>
    </svg>
  );
}

function Badges({ mine }: { mine: Mine }) {
  const [all, setAll] = useState(false);
  const earned = ALL_BADGES.filter((b) => mine.badges[b.id]).sort((a, b) => mine.badges[b.id].localeCompare(mine.badges[a.id]));
  const next = nextBadges(new Set(Object.keys(mine.badges)), mine.counts);
  return (
    <section className="badges" id="badges" aria-label="Your badges">
      <h3>Your badges <span>{earned.length} of {ALL_BADGES.length}</span></h3>
      {earned.length === 0 && <p>Finish your first task to earn your first badge.</p>}
      <ul className="earned-badges">
        {earned.map((b) => (
          <li key={b.id}><Medal badge={b} /><b>{b.name}</b><span>{b.how}</span><small>{dayMonth(new Date(mine.badges[b.id]).toLocaleDateString('sv'))}</small></li>
        ))}
      </ul>
      {next.length > 0 && <h4>Next</h4>}
      <ul className="next-badges">
        {next.slice(0, all ? undefined : 4).map((b) => (
          <li key={b.id}>
            <Medal badge={b} faded />
            <div>
              <b>{b.name}</b><span>{b.how}</span>
              <span className="bar" role="progressbar" aria-label={b.name} aria-valuenow={b.have} aria-valuemin={0} aria-valuemax={b.number}><i style={{ width: `${(b.have / b.number) * 100}%` }} /></span>
              <small>{b.kind === 'focus' ? `${duration(b.have)} of ${duration(b.number)}` : `${b.have.toLocaleString('en')} of ${b.number.toLocaleString('en')}`}</small>
            </div>
          </li>
        ))}
      </ul>
      {!all && next.length > 4 && <button className="link" onClick={() => setAll(true)}>Show more</button>}
    </section>
  );
}
