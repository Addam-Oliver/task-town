import { useEffect, useState } from 'react';
import { Dialog } from './Dialog';
import { duration } from './recap';
import { breakFor, LENGTHS, type FocusData } from './useFocus';
import type { Task } from './types';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Seconds until a moment, drawn again every second. */
function useLeft(ends: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [ends]);
  return Math.max(0, Math.ceil((ends - now) / 1000));
}

function Ring({ ends, minutes }: { ends: number; minutes: number }) {
  const left = useLeft(ends);
  const part = Math.min(1, left / (minutes * 60));
  return (
    <div className="ring" role="timer" aria-label={`${Math.ceil(left / 60)} minutes left`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" fill="none" stroke="#fff" strokeWidth="10" />
        <circle cx="60" cy="60" r="52" fill="none" stroke="#2b8a9e" strokeWidth="10" strokeLinecap="round" transform="rotate(-90 60 60)"
          pathLength={1} strokeDasharray={`${part} 1`} />
      </svg>
      <b>{clock(left)}</b>
    </div>
  );
}

/** The small timer that stays in the corner while you use the board. */
export function FocusBar({ data, task }: { data: FocusData; task?: Task }) {
  const { running, moment } = data;
  if (moment?.is === 'break') return <Pill label="Break" ends={moment.ends} onShow={data.show} rest />;
  return running && <Pill label={task?.title ?? 'Focus'} ends={running.ends} onShow={data.show} />;
}
function Pill({ label, ends, onShow, rest }: { label: string; ends: number; onShow: () => void; rest?: boolean }) {
  const left = useLeft(ends);
  useEffect(() => { document.title = `${clock(left)} ${rest ? 'break' : 'focus'}, Task Town`; }, [left, rest]);
  useEffect(() => () => { document.title = 'Task Town'; }, []);
  return (
    <button className={`focus-bar${rest ? ' rest' : ''}`} onClick={onShow} aria-label={`${rest ? 'Break' : `Focus on ${label}`}, open the timer`}>
      <b>{clock(left)}</b><span dir="auto">{label}</span>
    </button>
  );
}

type Props = { data: FocusData; tasks: Task[]; onFinish: (task: Task) => void };

export function FocusDialog({ data, tasks, onFinish }: Props) {
  const { running, moment } = data;
  const now = moment ?? running;
  const task = tasks.find((t) => t.id === now?.taskId);
  const [minutes, setMinutes] = useState(moment?.minutes ?? 25);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const gone = now === null || !task;
  const { forget } = data;
  useEffect(() => { if (gone) forget(); }, [gone, forget]); // stopped elsewhere, or the task was deleted
  if (gone) return null;

  const begin = async (length: number) => {
    setBusy(true);
    const ok = await data.start(task, length);
    setBusy(false);
    setError(ok ? '' : 'The timer could not start. Check your connection and try again.');
  };
  const stop = async () => {
    setBusy(true);
    const ok = await data.stop();
    setBusy(false);
    if (ok) data.forget();
    else setError('The timer could not stop. Check your connection and try again.');
  };
  const finish = () => { data.forget(); onFinish(task); };
  const open = task.status !== 'completed';
  const finishButton = open && <button className="secondary" disabled={busy} onClick={finish}>Finish the task</button>;

  return (
    <Dialog label="Focus timer" onClose={data.hide} tone="sky">
      <div className="moment focus-moment">
        {moment?.is === 'choosing' && (
          <>
            <h2>Focus</h2>
            <p dir="auto" className="on">{task.title}</p>
            <p>How long do you want to work on this, and nothing else?</p>
            <div className="numbers three" role="group" aria-label="Minutes">
              {LENGTHS.map((n) => <button key={n} aria-pressed={minutes === n} onClick={() => setMinutes(n)}>{n}<small>min</small></button>)}
            </div>
            {running && <p className="hint">This ends the timer of your other task. Its time is kept.</p>}
            <button className="primary" disabled={busy} onClick={() => begin(minutes)}>Start</button>
            <button className="link" onClick={data.hide}>Not now</button>
          </>
        )}
        {!moment && running && (
          <>
            <h2>Focus</h2>
            <p dir="auto" className="on">{task.title}</p>
            <Ring ends={running.ends} minutes={running.minutes} />
            <button className="primary" onClick={data.hide}>Back to my board</button>
            <div className="row">{finishButton}<button className="secondary" disabled={busy} onClick={stop}>Stop the timer</button></div>
          </>
        )}
        {moment?.is === 'over' && (
          <>
            <h2>Well done!</h2>
            <p>You focused for {duration(moment.minutes)} on</p>
            <p dir="auto" className="on">{task.title}</p>
            <button className="primary" onClick={data.rest}>Take a {breakFor(moment.minutes)} minute break</button>
            <div className="row">{finishButton}{open && <button className="secondary" disabled={busy} onClick={() => begin(moment.minutes)}>Another {moment.minutes} minutes</button>}</div>
            <button className="link" onClick={data.hide}>Close</button>
          </>
        )}
        {moment?.is === 'break' && (
          <>
            <h2>Break</h2>
            <p>Stand up, drink something, look out of the window.</p>
            <Ring ends={moment.ends} minutes={breakFor(moment.minutes)} />
            <button className="primary" onClick={data.hide}>Back to my board</button>
            <button className="link" onClick={data.forget}>End the break</button>
          </>
        )}
        {moment?.is === 'rested' && (
          <>
            <h2>Ready again?</h2>
            <p>Your break is over.</p>
            <p dir="auto" className="on">{task.title}</p>
            {open && <button className="primary" disabled={busy} onClick={() => begin(moment.minutes)}>Another {moment.minutes} minutes</button>}
            <button className="link" onClick={data.hide}>Not now</button>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}
