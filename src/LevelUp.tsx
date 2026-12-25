import { useEffect, useState } from 'react';
import { Dialog } from './Dialog';
import { celebrateBig } from './celebrate';
import { LEVELS } from './levels';
import type { LevelsData, Waiting } from './useLevels';
import type { Progress } from './progress';

const REPOSITORY = 'shekeloliver-prog/task-town';

export function waitingText({ level, state }: Waiting): string {
  switch (state) {
    case 'ready': return `Level ${level} is ready!`;
    case 'late': return `Level ${level} is taking longer than usual. Your current level keeps working.`;
    case 'failed': return `Claude Code could not start level ${level} yet. For now, keep finishing tasks on your current level.`;
    case 'elsewhere': return `Level ${level} is open on your other screen. Refresh this page to see it here too.`;
    case 'unconnected': return `Level ${level} is waiting, because the level builder is not connected yet. For now, keep finishing tasks on your current level.`;
    default: return 'Claude Code is making your new level. For now, keep finishing tasks on your current level.';
  }
}

export function LevelBanner({ data }: { data: LevelsData }) {
  const [opening, setOpening] = useState(false);
  const [copied, setCopied] = useState(false);
  const { waiting } = data;
  if (!waiting) return null;
  const { level, state } = waiting;
  const stuck = state === 'late' || state === 'failed' || state === 'unconnected';
  const copy = async () => {
    await navigator.clipboard.writeText(`In the repository ${REPOSITORY}, read levels/BUILD.md and build level ${level}.`);
    setCopied(true);
  };
  return (
    <div className={`level-banner ${state}`} role="status">
      <Gift />
      <p>{waitingText(waiting)}</p>
      {state === 'ready' && <button className="primary" onClick={() => setOpening(true)}>Unlock level {level}</button>}
      {state === 'elsewhere' && <button className="primary" onClick={() => location.reload()}>Show level {level}</button>}
      {stuck && <button className="secondary" onClick={() => data.start(state === 'late' ? level : undefined)}>Try again</button>}
      {stuck && <button className="secondary" onClick={copy}>{copied ? 'Copied' : 'Copy request'}</button>}
      {opening && <UnlockDialog level={level} data={data} onClose={() => setOpening(false)} />}
    </div>
  );
}

function UnlockDialog({ level, data, onClose }: { level: number; data: LevelsData; onClose: () => void }) {
  const [state, setState] = useState<'closed' | 'busy' | 'failed'>('closed');
  async function unlock() {
    setState('busy');
    if (!(await data.open(level))) return setState('failed');
    onClose();
  }
  return (
    <Dialog label={`Unlock level ${level}`} onClose={onClose} tone="sky">
      <div className="moment">
        <Gift big />
        <h2>Your new level is ready!</h2>
        <p>Level {level} is a surprise. Your tasks stay exactly as they are.</p>
        {state === 'failed' && <p className="error" role="alert">The level did not open. Check your connection and try again.</p>}
        <button className="primary" disabled={state === 'busy'} onClick={unlock}>Unlock level {level}</button>
        <button className="link" onClick={onClose}>Later</button>
      </div>
    </Dialog>
  );
}

/** Right after unlocking: the party, and what the level brings. */
export function WelcomeDialog({ level, onClose }: { level: number; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(() => celebrateBig('level'), 80);
    return () => clearTimeout(timer);
  }, []);
  const { name, news, neighborhood } = LEVELS.get(level)!;
  return (
    <Dialog label={`Level ${level}: ${name}`} onClose={onClose} tone="sky">
      <div className="moment">
        <h2>Level {level}: {name}</h2>
        <p>{news}</p>
        {neighborhood && <p>Your town has a new neighborhood, {neighborhood.name}. The tasks you finish from now on are built there.</p>}
        <button className="primary" onClick={onClose}>Let's go</button>
      </div>
    </Dialog>
  );
}

/** Choose between the levels you opened. */
export function LevelsDialog({ p, data, onClose }: { p: Progress; data: LevelsData; onClose: () => void }) {
  const [error, setError] = useState(false);
  const opened = Array.from({ length: p.unlocked }, (_, i) => i + 1).filter((n) => n === 1 || LEVELS.has(n));
  return (
    <Dialog label="Your levels" onClose={onClose}>
      <h2>Your levels</h2>
      <p>Choose the look you want to use. Your tasks, XP and streak stay the same.</p>
      <ul className="levels">
        {opened.map((n) => (
          <li key={n}>
            <div><b>Level {n}: {LEVELS.get(n)?.name ?? 'Where it all began'}</b><p>{LEVELS.get(n)?.news}</p></div>
            {n === p.active
              ? <span>In use</span>
              : <button className="secondary" onClick={async () => setError(!(await data.open(n)))}>Use</button>}
          </li>
        ))}
      </ul>
      {error && <p className="error" role="alert">The level was not changed. Check your connection and try again.</p>}
      {data.waiting && <p className="hint">{waitingText(data.waiting)}</p>}
      <footer><span /><button className="primary" onClick={onClose}>Close</button></footer>
    </Dialog>
  );
}

function Gift({ big }: { big?: boolean }) {
  return (
    <svg className={big ? 'gift big' : 'gift'} viewBox="0 0 120 112" aria-hidden="true">
      <rect x="10" y="48" width="100" height="62" rx="6" fill="#ff7a59" />
      <rect x="2" y="30" width="116" height="24" rx="6" fill="#ff9a80" />
      <rect x="51" y="30" width="18" height="80" fill="#ffc93c" />
      <path d="M60 30C40 30 26 20 34 9s24 4 26 21C62 13 78-2 86 9S80 30 60 30Z" fill="none" stroke="#ffc93c" strokeWidth="8" />
    </svg>
  );
}
