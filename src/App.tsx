import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { Login } from './Login';
import { Board } from './Board';
import { XpOn, xpOnKey } from './XpOn';

export function App() {
  const [turningOn, setTurningOn] = useState(xpOnKey !== null);
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (turningOn) return <XpOn onClose={() => setTurningOn(false)} />;
  if (session === undefined) return <p className="center">Opening your board...</p>;
  return session ? <Board key={session.user.id} user={session.user} /> : <Login />;
}
