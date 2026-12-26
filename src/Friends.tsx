import { useEffect, useRef, useState } from 'react';
import { Dialog } from './Dialog';
import { celebrateBig, confetti, play } from './celebrate';
import { answerText, cheerLines, CHEERS, GIVEN, whyNot, type FriendName, type Gift, type GivenStatus, type Team } from './friends';
import { describeDue, longDay } from './logic';
import { plural, XP, type Progress } from './progress';
import { QuickAdd } from './QuickAdd';
import type { Understood } from './quickAdd';
import { supabase } from './supabase';
import { Coin } from './ThingPicture';
import type { FriendsData } from './useFriends';

type Friend = { id: string | null; name: string; me: boolean; level: number; xp: number; tasks: number; cheers: number };
type Sent = { id: string; name: string; title: string; status: GivenStatus };
export type Friends = {
  from: string; shown: boolean; people: Friend[]; last: { name: string; me: boolean; xp: number } | null;
  team: Team | null; given: Sent[];
};

/** On the board: how far everybody together is this week. */
export function TeamChip({ team, onOpen }: { team?: Team | null; onOpen: () => void }) {
  if (!team) return null;
  return (
    <button className={`chip team-chip${team.reached ? ' reached' : ''}`} onClick={onOpen}
      aria-label={`Team goal this week: ${team.done} of ${team.goal} tasks${team.reached ? ', reached' : ''}`}>
      Team {team.reached ? 'goal reached!' : <span className="bar"><i style={{ width: `${Math.min(100, (team.done / team.goal) * 100)}%` }} /></span>}
    </button>
  );
}

function TeamGoal({ team: t, today }: { team: Team; today: string }) {
  const left = t.goal - t.done;
  return (
    <div className={`team${t.reached ? ' reached' : ''}`}>
      <h4>{t.reached ? 'You did it together!' : 'Together this week'}</h4>
      <span className="bar" role="progressbar" aria-label="Team goal" aria-valuenow={Math.min(t.done, t.goal)} aria-valuemin={0} aria-valuemax={t.goal}><i style={{ width: `${Math.min(100, (t.done / t.goal) * 100)}%` }} /></span>
      <p><b>{t.done} of {t.goal} tasks</b>{t.mine > 0 && `, ${t.mine === t.done ? 'all' : t.mine} by you`}. {t.reached
        ? t.mine > 0 ? `You got ${t.coins} coins.` : `Finish one task this week and ${t.coins} coins are yours too.`
        : `${left} more ${today === t.last_day ? 'today' : `until ${longDay(t.last_day).split(',')[0]}`}.`}</p>
      {!t.reached && <p className="prize"><Coin size={20} />{t.coins} coins for everybody who finished at least one</p>}
    </div>
  );
}

/** The team goal, how your friends are doing, and the tasks you gave them. */
export function FriendsPart({ p, friends, data, onChange, onReload }: { p: Progress; friends: Friends; data: FriendsData; onChange: (f: Friends) => void; onReload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [cheering, setCheering] = useState<Friend | null>(null);
  const [giving, setGiving] = useState<Friend | null>(null);
  const { people, last, team } = friends;
  const place = (f: Friend) => 1 + people.filter((x) => x.xp > f.xp).length;
  async function show(on: boolean) {
    setBusy(true);
    const { data: next, error } = await supabase.rpc('show_me', { show: on });
    setBusy(false);
    setError(!!error);
    if (next) onChange(next as Friends);
    if (next) void data.refresh();
  }
  async function takeBack(id: string) {
    setBusy(true);
    setError(!(await data.takeBack(id)));
    setBusy(false);
    onReload();
  }
  return (
    <section className="friends" id="friends" aria-label="Friends this week">
      <h3>Friends this week</h3>
      {team && <TeamGoal team={team} today={p.today} />}
      {last && <p className="last">{last.me ? 'You' : <b dir="auto">{last.name}</b>} won last week with {last.xp.toLocaleString('en')} XP!</p>}
      <ol>
        {people.map((f, i) => (
          <li key={i} className={f.me ? 'me' : undefined}>
            <b className={`place${f.xp > 0 && place(f) <= 3 ? ` p${place(f)}` : ''}`}>{f.xp > 0 ? place(f) : '-'}</b>
            <div><b dir="auto">{f.name}{f.me && ' (you)'}</b><span>Level {f.level}, {plural(f.tasks, 'task')}</span></div>
            <strong>{f.xp.toLocaleString('en')} XP</strong>
            {f.id && (
              <span className="friend-buttons">
                <button className="secondary" aria-label={`Cheer for ${f.name}`} onClick={() => setCheering(f)}>Cheer</button>
                <button className="secondary" aria-label={`Give ${f.name} a task`} onClick={() => setGiving(f)}>Give a task</button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {people.length === 1 && <p>{p.is_head ? 'Only you so far. Friends appear here after their first login. You add them under People.' : 'Only you so far.'}{friends.shown && ' Then you get a goal together, and can cheer and give each other tasks.'}</p>}
      {friends.given.length > 0 && (
        <>
          <h4>Tasks you gave</h4>
          <ul className="given">
            {friends.given.map((g) => (
              <li key={g.id} className={g.status}>
                <div><b dir="auto">{g.title}</b><span><bdi>{g.name}</bdi>: {GIVEN[g.status]}</span></div>
                {g.status === 'waiting' && <button className="secondary" disabled={busy} aria-label={`Take back "${g.title}"`} onClick={() => takeBack(g.id)}>Take back</button>}
              </li>
            ))}
          </ul>
        </>
      )}
      <label className="check"><input type="checkbox" checked={friends.shown} disabled={busy} onChange={(e) => show(e.target.checked)} />Show me to the others</label>
      <p className="hint">Everybody who uses this Task Town sees first names, levels, XP and how many tasks. Never the tasks themselves, except one that you give to somebody.</p>
      {error && <p className="error" role="alert">That was not saved. Check your connection and try again.</p>}
      {cheering?.id && <CheerDialog friend={{ id: cheering.id, name: cheering.name }} left={cheering.cheers} data={data} onClose={() => { setCheering(null); onReload(); }} />}
      {giving?.id && <GiveDialog friend={{ id: giving.id, name: giving.name }} data={data} weekStart={p.week_start} onClose={() => { setGiving(null); onReload(); }} />}
    </section>
  );
}

function CheerDialog({ friend, left, data, onClose }: { friend: FriendName; left: number; data: FriendsData; onClose: () => void }) {
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const more = left - sent.length;
  async function cheer(kind: string, text: string, button: HTMLElement) {
    setBusy(true);
    const problem = await data.cheer(friend.id, kind);
    setBusy(false);
    if (problem) return setError(whyNot(problem));
    setError('');
    setSent([...sent, text]);
    play('task');
    const box = button.getBoundingClientRect();
    confetti(box.left + box.width / 2, box.top, 40);
  }
  return (
    <Dialog label={`Cheer for ${friend.name}`} onClose={onClose} tone="sunny">
      <h2>Cheer for <bdi>{friend.name}</bdi></h2>
      <div className="cheers">
        {CHEERS.map((c) => (
          <button key={c.kind} style={{ background: c.color }} disabled={busy || more <= 0} onClick={(e) => cheer(c.kind, c.text, e.currentTarget)}>{c.text}</button>
        ))}
      </div>
      <p role="status">{sent.length > 0 && <><b>Sent: {sent.at(-1)}</b> </>}{more <= 0 ? 'That was enough for today. Come back tomorrow!' : sent.length ? `${more} more today.` : 'It pops up on their screen.'}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <footer><span /><button className="primary" onClick={onClose}>Done</button></footer>
    </Dialog>
  );
}

type NewTask = Omit<Understood, 'parts'>;

function GiveDialog({ friend, data, weekStart, onClose }: { friend: FriendName; data: FriendsData; weekStart: number; onClose: () => void }) {
  const [sent, setSent] = useState<NewTask[]>([]);
  const [failed, setFailed] = useState<NewTask | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function give(task: NewTask) {
    setBusy(true);
    const done = await data.giveNew(task, friend);
    setBusy(false);
    setFailed(done ? null : task);
    setError(done ? '' : whyNot(data.problem.current));
    if (done) { setSent((all) => [...all, task]); play('task'); }
  }
  return (
    <Dialog label={`Give ${friend.name} a task`} onClose={onClose} tone="sky">
      <h2>A task for <bdi>{friend.name}</bdi></h2>
      <QuickAdd label={`Task for ${friend.name}`} placeholder="Try: bring snacks friday 5pm" onAdd={give} categories={[]} weekStart={weekStart} />
      {sent.length > 0 && (
        <ul className="given" aria-label="Sent">
          {sent.map((t, i) => <li key={i}><div><b dir="auto">{t.title}</b><span>Sent{t.due_date && `, due ${longDay(t.due_date)}`}{t.repeats && '. It is given once, so it does not repeat'}</span></div></li>)}
        </ul>
      )}
      {failed && <p className="error" role="alert"><bdi>"{failed.title}"</bdi> was not sent. {error} <button className="link" disabled={busy} onClick={() => give(failed)}>Try again</button></p>}
      <p className="hint">They can take it or say no thanks. Then it comes to your own board. To give a task that is already on your board, open it and press "Give to a friend".</p>
      <footer><span /><button className="primary" onClick={onClose}>Done</button></footer>
    </Dialog>
  );
}

/** In the window of a task: hand it over to a friend. */
export function GiveRow({ friends, onGive }: { friends: readonly FriendName[]; onGive: (friend: FriendName) => Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function give(friend: FriendName) {
    setBusy(true);
    const problem = await onGive(friend); // closes the window when it worked
    setBusy(false);
    setError(problem);
  }
  if (!friends.length) return null;
  return (
    <div className="give">
      <div className="row focus-row">
        <button className="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>Give to a friend</button>
        <span>{open ? 'Who gets it?' : 'It leaves your board, and comes back if they say no'}</span>
      </div>
      {open && <div className="row">{friends.map((f) => <button key={f.id} className="chip" disabled={busy} onClick={() => give(f)}><bdi>{f.name}</bdi></button>)}</div>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

/** Stays on the page until every task that friends sent is answered. */
export function GiftBanner({ inbox, onOpen }: { inbox: readonly Gift[]; onOpen: () => void }) {
  if (!inbox.length) return null;
  return (
    <div className="level-banner friend-task" role="status">
      <p>{inbox.length === 1 ? <><b dir="auto">{inbox[0].name}</b> has a task for you: <b dir="auto">{inbox[0].title}</b></> : <><b>{inbox.length} tasks</b> from friends wait for your answer</>}</p>
      <button className="primary" onClick={onOpen}>Have a look</button>
    </div>
  );
}

export function GiftsDialog({ data, onClose }: { data: FriendsData; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const { inbox } = data;
  const empty = !inbox.length;
  useEffect(() => { if (empty) onClose(); }, [empty, onClose]);
  async function answer(gift: Gift, take: boolean) {
    setBusy(true);
    const done = await data.answer(gift, take);
    setBusy(false);
    setError(!done);
    if (done && take) play('task');
  }
  return (
    <Dialog label="Tasks from friends" onClose={onClose} tone="sky">
      <h2>{inbox.length === 1 ? 'A task for you' : 'Tasks for you'}</h2>
      <ul className="gifts">
        {inbox.map((g) => (
          <li key={g.id}>
            <span>From <b dir="auto">{g.name}</b></span>
            <h3 dir="auto">{g.title}</h3>
            <p>{XP[g.size]} XP{g.due_date && `, ${describeDue(g.due_date, g.due_time?.slice(0, 5) ?? null).label.replace(/^Due/, 'due')}`}{g.steps > 0 && `, ${plural(g.steps, 'step')}`}</p>
            {g.notes.trim() && <p className="notes" dir="auto">{g.notes}</p>}
            <div className="row">
              <button className="primary" disabled={busy} aria-label={`Take "${g.title}"`} onClick={() => answer(g, true)}>I'll do it</button>
              <button className="secondary" disabled={busy} aria-label={`No thanks to "${g.title}"`} onClick={() => answer(g, false)}>No, thanks</button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="error" role="alert">That was not saved. Check your connection and try again.</p>}
      <footer><span className="hint">Then it is on your board, and {inbox.length === 1 ? <bdi>{inbox[0]?.name}</bdi> : 'your friend'} hears about it.</span><button className="secondary" onClick={onClose}>Later</button></footer>
    </Dialog>
  );
}

/** Cheers from friends, and what happened to the tasks you gave. It waits until you close it. */
export function FriendNews({ data }: { data: FriendsData }) {
  const { cheers, answers, list } = data;
  const happy = cheers.length > 0 || answers.some((a) => a.status === 'finished' || a.status === 'accepted');
  const count = cheers.length + answers.length;
  const celebrated = useRef(0);
  useEffect(() => {
    if (happy && count > celebrated.current) celebrateBig('goal');
    celebrated.current = count;
  }, [happy, count]);
  if (!count) return null;
  const lines = cheerLines(cheers);
  const thank = list.find((f) => f.name === lines[0]?.name && lines.length === 1 && !cheers.every((c) => c.kind === 'thanks'));
  const applaud = !cheers.length && answers.length === 1 && answers[0].status === 'finished' ? list.find((f) => f.name === answers[0].name) : undefined;
  const close = () => data.seenNews(cheers, answers);
  const back = (friend: FriendName, kind: string) => { void data.cheer(friend.id, kind); close(); };
  return (
    <div className="toast friend-news" role="status">
      <div>
        {lines.map((l) => <p key={l.name}><b dir="auto">{l.name}</b>: <strong>{l.text}</strong></p>)}
        {answers.map((a) => <p key={a.id}><b dir="auto">{a.name}</b> {answerText(a)[0]} <b dir="auto">{a.title}</b>{answerText(a)[1]}</p>)}
      </div>
      {thank && <button onClick={() => back(thank, 'thanks')}>Say thank you</button>}
      {applaud && <button onClick={() => back(applaud, 'high-five')}>High five!</button>}
      <button aria-label="Close message" onClick={close}>✕</button>
    </div>
  );
}
