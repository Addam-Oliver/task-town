import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/** The button in the message opens the app with ?xp-on=... It is read once and taken out of the address. */
export const xpOnKey = (() => {
  const key = new URLSearchParams(location.search).get('xp-on');
  if (key) history.replaceState(null, '', location.pathname);
  return key;
})();

type Answer = { state: string; name?: string; owed?: number; xp?: number } | null;
const send = (name: string) => Promise.resolve(supabase.rpc(name, { key: xpOnKey })).then(({ data, error }): Answer => (error ? null : data), () => null);
let asked: Promise<Answer> | undefined; // one press is one request

export function XpOn({ onClose }: { onClose: () => void }) {
  const [answer, setAnswer] = useState<Answer | undefined>(undefined);
  const [giving, setGiving] = useState<'busy' | 'failed' | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    asked ??= send('turn_xp_on');
    let here = true;
    asked.then((a) => { if (here) setAnswer(a); });
    return () => { here = false; };
  }, [tries]);
  const again = () => { asked = undefined; setAnswer(undefined); setTries((n) => n + 1); };
  async function giveBack() {
    setGiving('busy');
    const a = await send('give_xp_back');
    setGiving(a ? null : 'failed');
    if (a) setAnswer(a);
  }
  const who = <b dir="auto">{answer?.name}</b>;
  return (
    <main className="center xp-on">
      <h1>Task Town</h1>
      {answer === undefined && <p>Turning XP back on...</p>}
      {answer === null && <><p>That did not work. Check your connection and try again.</p><button className="primary" onClick={again}>Try again</button></>}
      {answer?.state === 'done' && <p role="status">{who} can earn XP again.</p>}
      {answer?.state === 'already' && <p role="status">This was already done. This block of {who} is over.</p>}
      {answer?.state === 'back' && <p role="status">{who} got {(answer.xp ?? 0).toLocaleString('en')} XP back, and can earn XP again.</p>}
      {answer?.state === 'unknown' && <p role="status">This link is not valid. Open the newest message, or use People in Task Town.</p>}
      {!!answer?.owed && (
        <>
          <p>Were the checkers wrong? Then give all XP back too.</p>
          <button className="primary" disabled={giving === 'busy'} onClick={giveBack}>Give all XP back (+{answer.owed.toLocaleString('en')})</button>
          {giving === 'failed' && <p className="error" role="alert">That did not work. Check your connection and try again.</p>}
        </>
      )}
      {answer && <button className="secondary" onClick={onClose}>Open Task Town</button>}
    </main>
  );
}
