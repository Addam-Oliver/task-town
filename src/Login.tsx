import { useEffect, useState, type FormEvent } from 'react';
import { continueWithGoogle, googleIsOn, onWeb, returnedError, supabase } from './supabase';

function explain(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password do not match.';
  if (m.includes('not confirmed')) return 'Open the confirmation email first, click its link, then log in here.';
  if (m.includes('database error') || m.includes('signups not allowed'))
    return 'This account is not approved for Task Town. Use an approved account, or ask the owner to add this email.';
  if (m.includes('denied')) return 'Google login was cancelled.';
  if (m.includes('not authorized')) return 'Use the same email address as your Supabase account. Supabase only sends emails to that one.';
  if (m.includes('rate limit')) return 'Too many tries. Wait a little and try again.';
  if (m.includes('fetch')) return 'No connection to the server. Check your internet and try again.';
  return message;
}

export function Login() {
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(returnedError ? explain(returnedError) : '');
  const [google, setGoogle] = useState<boolean | null>(null);
  const [sentTo, setSentTo] = useState('');

  useEffect(() => { googleIsOn().then(setGoogle); }, []);

  async function startGoogle() {
    setBusy(true);
    setError('');
    const { error } = await continueWithGoogle();
    if (error) { setError(explain(error.message)); setBusy(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    if (creating) {
      const { data, error } = await supabase.auth.signUp({
        email, password, options: onWeb ? { emailRedirectTo: location.origin } : {},
      });
      if (error) setError(explain(error.message));
      else if (data.user && !data.user.identities?.length) setError('This account already exists. Log in instead.');
      else if (!data.session) { setSentTo(email); setCreating(false); }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(explain(error.message));
    }
    setBusy(false);
  }

  if (google === null) return <main className="login"><Skyline /></main>;

  if (google && onWeb) {
    return (
      <main className="login">
        <Skyline />
        <div className="panel">
          <h1>Task Town</h1>
          <p>Each account has its own private board.</p>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="google" onClick={startGoogle} disabled={busy}>
            <GoogleLogo />{busy ? 'Opening Google...' : 'Continue with Google'}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="login">
      <Skyline />
      <form className="panel" onSubmit={submit}>
        <h1>Task Town</h1>
        <p>{creating ? 'Create your account. Only approved emails can join.' : 'Welcome back. Log in to see your tasks.'}</p>
        {sentTo && (
          <p className="info" role="status">
            We sent an email to <b>{sentTo}</b>. Click the link in it, then come back here and log in.
            If the page it opens shows an error, that is fine: your account is still confirmed.
          </p>
        )}
        <label>Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>Password
          <input type="password" required minLength={creating ? 8 : undefined}
            autoComplete={creating ? 'new-password' : 'current-password'}
            value={password} onChange={(e) => setPassword(e.target.value)} />
          {creating && <small>At least 8 characters</small>}
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'One moment...' : creating ? 'Create account' : 'Log in'}
        </button>
        <button type="button" className="link" onClick={() => { setCreating(!creating); setError(''); }}>
          {creating ? 'I already have an account' : 'First time here? Create your account'}
        </button>
      </form>
    </main>
  );
}

function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function Skyline() {
  const homes = [
    ['#ff8a7a', '#d94f5c', 46], ['#ffd166', '#e98a2b', 58], ['#8fd3ff', '#3a86d6', 42],
    ['#ff9fc0', '#c94f86', 62], ['#b9a5ff', '#6a4bd8', 48], ['#ffd166', '#d94f5c', 54],
  ] as const;
  return (
    <svg className="skyline" viewBox="0 0 640 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d="M0 100 Q160 62 320 96 T640 88 V130 H0Z" fill="#a5e3b3" />
      <rect y="112" width="640" height="18" fill="#6fd08a" />
      {homes.map(([wall, roof, h], i) => (
        <g key={i} transform={`translate(${40 + i * 104} ${112 - h})`}>
          <rect width="52" height={h} rx="3" fill={wall} />
          <path d="M-6 2 26-25 58 2Z" fill={roof} />
          <rect x="20" y={h - 21} width="12" height="21" fill="#5b3a78" />
          <circle cx="80" cy={h - 26} r="13" fill="#35b36b" />
          <rect x="77.5" y={h - 16} width="5" height="16" fill="#9a6a43" />
        </g>
      ))}
    </svg>
  );
}
