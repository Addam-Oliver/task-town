import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Dialog } from './Dialog';
import { STRIKES, why, type Overview, type Person } from './fair';
import { plural } from './progress';
import { supabase } from './supabase';

/** Only for the head account: everybody who uses this Task Town, and their XP. Boards stay private. */
export function PeopleDialog({ news, onChanged, onClose }: { news: number; onChanged: () => void; onClose: () => void }) {
  const [all, setAll] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [test, setTest] = useState('');
  const [back, setBack] = useState<{ id: string; xp: number } | null>(null);

  const ask = useCallback(async (name: string, args = {}) => {
    setBusy(true);
    const { data, error } = await supabase.rpc(name, args);
    setBusy(false);
    if (error) setError(/^(This|Only)/.test(error.message) ? `${error.message}.` : 'That did not work. Check your connection and try again.');
    else { setError(''); setAll(data as Overview); }
    return error ? null : (data as Overview);
  }, []);
  useEffect(() => { void ask('head_overview'); }, [ask, news]);

  async function xp(person: Person, what: 'on' | 'mistake' | 'block') {
    setBack(null);
    const now = await ask('head_xp', { person: person.id, what });
    if (!now) return;
    if (what === 'mistake') setBack({ id: person.id, xp: (now.people.find((p) => p.id === person.id)?.xp ?? person.xp) - person.xp });
    onChanged();
  }
  async function add(e: FormEvent) {
    e.preventDefault();
    if (email.trim() && await ask('head_person', { new_email: email, allowed: true })) setEmail('');
  }
  async function sendTest() {
    setTest('Sending...');
    const [mail, phone] = await Promise.all([
      supabase.functions.invoke('send-reports', { body: { test: true } }), supabase.rpc('head_test_phone')]);
    const problem = mail.error || !mail.data ? 'unknown' : mail.data.problem;
    setTest(`${!problem ? 'The email is on its way.' : /RESEND_API_KEY/.test(problem) ? 'Gmail is not connected yet.' : 'The email was not sent.'} ${
      phone.error ? 'The phone message was not sent.' : 'The phone message is on its way.'}`);
  }

  return (
    <Dialog label="People" onClose={onClose}>
      <h2>People</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {!all && !error && <p>Loading...</p>}
      {all && (
        <ul className="people">
          {all.people.map((p) => <Row key={p.id} p={p} busy={busy} back={back?.id === p.id ? back.xp : undefined} onXp={(what) => void xp(p, what)} />)}
          {all.waiting.map((address) => (
            <li key={address}>
              <div className="person"><div><b>{address}</b><span>May log in, but did not come yet</span></div>
                <button className="link" disabled={busy} aria-label={`Remove ${address}`} onClick={() => ask('head_person', { new_email: address, allowed: false })}>Remove</button></div>
            </li>
          ))}
        </ul>
      )}
      <form className="add-person" onSubmit={add} noValidate>
        <label>Add a person<input type="email" placeholder="their Google email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <button className="secondary" disabled={busy || !email.trim()}>Add</button>
      </form>
      {all && (
        <section className="messages">
          <h3>Messages to you</h3>
          <p>When somebody's XP is blocked you get an email and a message on your phone, each with a button to turn it back on. There you can also give all XP back.</p>
          {all.phone_topic && <p>For your phone, install the app <b>ntfy</b>, press +, and enter this name. Keep it to yourself: <code>{all.phone_topic}</code></p>}
          <div className="row"><button className="secondary" onClick={sendTest}>Send me a test</button>{test && <span role="status">{test}</span>}</div>
        </section>
      )}
      <footer><span /><button className="primary" onClick={onClose}>Close</button></footer>
    </Dialog>
  );
}

function Row({ p, busy, back, onXp }: { p: Person; busy: boolean; back?: number; onXp: (what: 'on' | 'mistake' | 'block') => void }) {
  const blocked = p.xp_blocked_at !== null;
  const { found = [], owed = 0 } = p;
  const taken = blocked ? (p.report?.xp_taken ?? 0) : 0;
  return (
    <li className={blocked ? 'blocked' : undefined}>
      <div className="person">
        <div>
          <b dir="auto">{p.name}{p.is_head ? ' (you)' : ''}</b><span>{p.email}</span>
          <span>Level {p.level}, {p.xp.toLocaleString('en')} XP, {p.streak}-day streak, {plural(p.finished, 'task')} finished in 7 days</span>
          {blocked && <strong>XP is blocked</strong>}
          {!blocked && p.strikes > 0 && <strong>{plural(p.strikes, 'strike')} of {STRIKES}</strong>}
        </div>
        {!p.is_head && !blocked && <button className="link" disabled={busy} aria-label={`Block XP of ${p.name}`} onClick={() => onXp('block')}>Block XP</button>}
      </div>
      {p.is_head && <p>You always keep your XP. The checkers only tell you what they see in your tasks.</p>}
      {found.length > 0 && (
        <details open={blocked}>
          <summary>The checkers found {found.length >= 30 ? 'the last 30 tasks' : plural(found.length, 'task')}{p.is_head ? ' in 7 days' : ''}</summary>
          {taken > 0 && <p>{taken} XP from before was taken back too.</p>}
          <ul>{found.map((t) => <li key={t.task_id}><b dir="auto">{t.title}</b> <span>{why(t.reasons)}</span></li>)}</ul>
        </details>
      )}
      {(blocked || owed > 0) && (
        <div className="row">
          {blocked && <button className="primary" disabled={busy} onClick={() => onXp('on')}>Turn XP back on</button>}
          {owed > 0 && <button className="secondary" disabled={busy} aria-label={`Give ${p.name} all XP back, ${owed} XP`} onClick={() => onXp('mistake')}>Give all XP back (+{owed.toLocaleString('en')})</button>}
        </div>
      )}
      {blocked && owed > 0 && <p>Were the checkers wrong? Giving all XP back also turns XP on and clears the strikes.</p>}
      {back !== undefined && <p role="status">Done. {p.name} got {back.toLocaleString('en')} XP back.</p>}
    </li>
  );
}
