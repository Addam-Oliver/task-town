import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/** The button in the message opens the app with ?xp-on=... It is read once and taken out of the address. */
export const xpOnKey = (() => {
  const key = new URLSearchParams(location.search).get('xp-on');
  if (key) history.replaceState(null, '', location.pathname);
  return key;
})();

let asked: Promise<{ state: string; name?: string } | null> | undefined; // one press is one request

export function XpOn({ onClose }: { onClose: () => void }) {
  const [answer, setAnswer] = useState<{ state: string; name?: string } | null | undefined>(undefined);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    asked ??= Promise.resolve(supabase.rpc('turn_xp_on', { key: xpOnKey })).then(({ data, error }) => (error ? null : data), () => null);
    let here = true;
    asked.then((a) => { if (here) setAnswer(a); });
    return () => { here = false; };
  }, [tries]);
  const again = () => { asked = undefined; setAnswer(undefined); setTries((n) => n + 1); };
  return (
    <main className="center xp-on">
      <h1>Task Town</h1>
      {answer === undefined && <p>Turning XP back on...</p>}
      {answer === null && <><p>That did not work. Check your connection and try again.</p><button className="primary" onClick={again}>Try again</button></>}
      {answer?.state === 'done' && <p role="status"><b dir="auto">{answer.name}</b> can earn XP again.</p>}
      {answer?.state === 'already' && <p role="status">This was already done. This block of <b dir="auto">{answer.name}</b> is over.</p>}
      {answer?.state === 'unknown' && <p role="status">This link is not valid. Open the newest message, or use People in Task Town.</p>}
      {answer && <button className="secondary" onClick={onClose}>Open Task Town</button>}
    </main>
  );
}
