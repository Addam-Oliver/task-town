import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

/** Google can only send people back to a web address, not to a file opened from the computer. */
export const onWeb = location.protocol.startsWith('http');

/** If Google login was refused, the reason comes back in the address. Read it once, then tidy up. */
export const returnedError = (() => {
  const from = (s: string) => new URLSearchParams(s.slice(1)).get('error_description');
  const message = from(location.search) ?? from(location.hash);
  if (message) history.replaceState(null, '', location.pathname);
  return message;
})();

export const supabase = createClient(url, key, { auth: { flowType: 'pkce' } });

/** True once the Google provider has been switched on in the Supabase dashboard. */
export async function googleIsOn(): Promise<boolean> {
  try {
    const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    return (await response.json()).external?.google === true;
  } catch {
    return false;
  }
}

/** Always shows Google's account chooser, so switching accounts works too. */
export const continueWithGoogle = () =>
  supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
  });
