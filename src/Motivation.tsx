import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from './Dialog';
import { celebrateBig } from './celebrate';
import { StrikeDialog } from './FairPlay';
import { STRIKES } from './fair';
import { findBadge } from './badges';
import { questText } from './quests';
import { monsterName, STAGES } from './goods';
import { TRICKS } from './Pet';
import { LevelsDialog, waitingText } from './LevelUp';
import type { LevelsData } from './useLevels';
import { goalReached, levelCost, MAX_FREEZES, news, plural, xpInLevel, type Party, type Progress } from './progress';
import { deviceTimeZone, type ProgressData } from './useProgress';

export function Stats({ data, levels }: { data: ProgressData; levels: LevelsData }) {
  const [choosing, setChoosing] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const p = data.progress;
  if (!p) return <div className="level" />;
  const have = xpInLevel(p);
  const need = levelCost(p.level);
  const reached = goalReached(p);
  return (
    <>
      <button className="level" title="See your levels" onClick={() => setChoosing(true)}>
        <span className="level-text"><b>Level {p.level}</b><span>{p.xp_blocked_at ? 'XP is blocked' : `${have.toLocaleString('en')} of ${need.toLocaleString('en')} XP`}</span></span>
        <span className="bar" role="progressbar" aria-label={`XP toward level ${p.level + 1}`}
          aria-valuenow={have} aria-valuemin={0} aria-valuemax={need}>
          <i style={{ width: `${Math.min(100, (have / need) * 100)}%` }} />
        </span>
      </button>
      <div className="stats">
        <button className={`stat goal${reached ? ' reached' : ''}`} onClick={data.openGoal}>
          {p.goal === null && p.finished === 0
            ? <><b>Choose</b><span>today's goal</span></>
            : <><b>{p.finished} of {p.goal ?? 1}</b><span>{reached ? 'goal reached' : "today's goal"}</span></>}
        </button>
        <button className="stat streak" onClick={() => setExplaining(true)}>
          <b>{plural(p.streak, 'day')}</b><span>streak</span>
        </button>
        <button className="stat freezes" onClick={() => setExplaining(true)}>
          <b>{p.freezes}</b><span>{p.freezes === 1 ? 'freeze' : 'freezes'}</span>
        </button>
      </div>
      {choosing && <LevelsDialog p={p} data={levels} onClose={() => setChoosing(false)} />}
      {explaining && <StreakDialog p={p} data={data} onClose={() => setExplaining(false)} />}
      {data.struck && <StrikeDialog p={p} strikes={data.struck} onClose={data.closeStruck} />}
      {data.greeting && <GoalDialog p={p} data={data} />}
      {data.party?.level && <LevelDialog p={p} data={data} levels={levels} level={data.party.level} />}
      {data.party && !data.party.level && <PartyBanner key={JSON.stringify(data.party)} p={p} party={data.party} onEnd={data.endParty} />}
    </>
  );
}

function hello() {
  const hour = new Date().getHours();
  return hour < 5 ? 'Hello!' : hour < 12 ? 'Good morning!' : hour < 18 ? 'Good afternoon!' : 'Good evening!';
}

function GoalDialog({ p, data }: { p: Progress; data: ProgressData }) {
  const lowest = p.finished > 0 && !p.is_head ? (p.goal ?? 1) : 1;
  const [goal, setGoal] = useState(String(p.goal ?? Math.max(3, lowest)));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message] = useState(() => news(p));
  const chosen = Number(goal);
  const valid = Number.isInteger(chosen) && chosen >= lowest && chosen <= 99;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!valid) return setError(`Choose a number from ${lowest} to 99.`);
    setBusy(true);
    const saved = await data.setGoal(chosen);
    setBusy(false);
    if (saved) data.closeGreeting();
    else setError('Your goal was not saved. Check your connection and try again.');
  }

  return (
    <Dialog label="Today's goal" onClose={data.closeGreeting} tone="sunny">
      <form className="moment" onSubmit={save} noValidate>
        <h2>{message ? 'Welcome back!' : p.goal === null && !p.finished ? hello() : "Today's goal"}</h2>
        {message && <p className="news">{message}</p>}
        <p>How many tasks do you want to finish today?</p>
        <div className="numbers" role="group" aria-label="Number of tasks">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} aria-pressed={chosen === n} disabled={n < lowest}
              onClick={() => { setGoal(String(n)); setError(''); }}>{n}</button>
          ))}
        </div>
        <label className="more">Or another number
          <input type="number" inputMode="numeric" min={lowest} max={99} value={goal}
            onChange={(e) => { setGoal(e.target.value); setError(''); }} />
        </label>
        {p.finished > 0 && !p.is_head && (
          <p className="hint">You already finished {plural(p.finished, 'task')} today, so the goal can only go up. Your streak then needs the new goal.</p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>Set my goal</button>
        <button type="button" className="link" onClick={data.closeGreeting}>Not now</button>
      </form>
    </Dialog>
  );
}

function StreakDialog({ p, data, onClose }: { p: Progress; data: ProgressData; onClose: () => void }) {
  const left = (p.goal ?? 1) - p.finished;
  return (
    <Dialog label="Your streak" onClose={onClose}>
      <h2>{p.streak}-day streak, {plural(p.freezes, 'freeze')}</h2>
      <p>{left <= 0 ? 'Today is already counted. Well done!' : `Finish ${plural(left, 'more task')} today to add a day.`}</p>
      <ul className="rules">
        <li>Your streak grows by one each day you reach your goal.</li>
        <li>If you miss a day, one freeze is used and your streak stays the same.</li>
        <li>If you miss a day with no freezes left, the streak starts again and you get 2 new freezes.</li>
        <li>Each new level gives you 1 freeze, up to {MAX_FREEZES}.</li>
        <li>Small tasks give 10 XP, medium 25 and large 50.</li>
        <li>Three quests a day give 5, 10 and 15 XP extra.</li>
        {!p.is_head && <li>XP is for real work. A task gives none if you finish it within 10 minutes of making it, repeat it over and over, or type random letters. {STRIKES} of those in 7 days block your XP.</li>}
      </ul>
      <p className="hint">Your day ends at midnight, {p.time_zone.replaceAll('_', ' ')} time.</p>
      {p.time_zone !== deviceTimeZone && (
        <button className="secondary" onClick={() => data.setTimeZone(deviceTimeZone)}>
          Use {deviceTimeZone.replaceAll('_', ' ')} time instead
        </button>
      )}
      <footer><span /><button className="primary" onClick={onClose}>Close</button></footer>
    </Dialog>
  );
}

function LevelDialog({ p, data, levels, level }: { p: Progress; data: ProgressData; levels: LevelsData; level: number }) {
  useEffect(() => {
    const timer = setTimeout(() => celebrateBig('level'), 80);
    return () => clearTimeout(timer);
  }, [level]);
  return (
    <Dialog label={`You reached level ${level}`} onClose={data.endParty} tone="lilac">
      <div className="moment">
        <h2>You reached level {level}!</h2>
        {levels.waiting && <p>{waitingText(levels.waiting)}</p>}
        <p>
          {data.party?.freezeAdded ? '+1 streak freeze. ' : `Your freezes are full (${MAX_FREEZES}). `}
          Your XP already counts toward level {level + 1}.
        </p>
        <Extras p={p} party={data.party} />
        {data.party?.goal && <p>You reached today's goal too. Your streak is {plural(p.streak, 'day')}.</p>}
        <button className="primary" onClick={data.endParty}>Back to my tasks</button>
      </div>
    </Dialog>
  );
}

/** What else you just earned: the team goal, quests, badges, the prize for the monster and a bigger pet. */
function Extras({ p, party }: { p: Progress; party: Party | null }) {
  const stage = party?.petStage !== undefined && STAGES[party.petStage];
  return (
    <>
      {party?.team && <><b className="main">Team goal reached!</b><span>{party.team.done} tasks together. {party.team.mine > 0 ? <b>{party.team.coins} coins for you</b> : `Finish one this week for your ${party.team.coins} coins`}</span></>}
      {party?.monster && <><b className="main">You beat {monsterName(party.monster.kind)}!</b><span>A trophy and <b>{party.monster.coins} coins</b> for you</span></>}
      {stage && p.pet && <span><b dir="auto">{p.pet.name}</b> grew and learned a new trick: <b>{TRICKS[stage.trick].toLowerCase()}</b></span>}
      {party?.quests?.map((q) => <span key={q.kind}>Quest done: {questText(q)}. <b>+{q.xp} XP</b></span>)}
      {party?.badges?.map((id) => <span key={id}>New badge: <b>{findBadge(id)?.name ?? id}</b></span>)}
    </>
  );
}

function PartyBanner({ p, party, onEnd }: { p: Progress; party: Party; onEnd: () => void }) {
  const banner = useRef<HTMLDivElement>(null);
  useEffect(() => banner.current?.showPopover?.(), []); // above open dialogs too
  const lines = (party.quests?.length ?? 0) + (party.badges?.length ?? 0) + (party.monster ? 2 : 0) + (party.team ? 2 : 0) + (party.petStage ? 1 : 0);
  useEffect(() => {
    // Slightly later than the celebration of the task itself.
    const start = setTimeout(() => celebrateBig('goal'), 350);
    const end = setTimeout(onEnd, 5000 + lines * 1000);
    return () => { clearTimeout(start); clearTimeout(end); };
  }, [onEnd, lines]);
  return (
    <div ref={banner} popover="manual" className="goal-banner" role="status">
      {party.goal && <><b className="main">Today's goal reached!</b><span>{p.streak}-day streak</span></>}
      <Extras p={p} party={party} />
    </div>
  );
}
