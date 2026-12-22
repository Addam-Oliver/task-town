// Starts the build of a new level: hands the level number to a Claude Code scheduled task.
// It sends nothing else. Secrets: LEVEL_BUILDER_URL and LEVEL_BUILDER_TOKEN.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return reply({ state: 'failed' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const token = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  const { data: who } = await admin.auth.getUser(token);
  if (!who.user) return reply({ state: 'failed' }, 401);

  const url = Deno.env.get('LEVEL_BUILDER_URL')?.trim() ?? '';
  const secret = Deno.env.get('LEVEL_BUILDER_TOKEN')?.trim() ?? '';
  // The token is only ever sent to Anthropic.
  const urlIsRight = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[\w-]+\/fire$/.test(url);
  if (!urlIsRight || !secret) {
    // Says what is missing, never the values themselves.
    return reply({
      state: 'not_connected',
      url: urlIsRight ? 'ok' : url ? 'not a Fire URL' : 'missing',
      token: secret ? 'ok' : 'missing',
    });
  }

  const { retry } = await request.json().catch(() => ({}));
  const { data: level, error } = await admin.rpc('claim_build', { retry: Number.isInteger(retry) ? retry : null });
  if (error) return reply({ state: 'failed' }, 500);
  if (level === null) return reply({ state: 'nothing_to_start' });

  const report = (link: string | null, problem: string | null) =>
    admin.rpc('report_build', { built: level, url: link, problem });
  let answer: Response;
  try {
    answer = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'experimental-cc-routine-2026-04-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: `Build level ${level}` }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    // The request may have arrived, and sending it again would start a second build. So the level
    // stays marked as building, and the app offers "Try again" after 24 hours.
    return reply({ state: 'building' });
  }
  if (!answer.ok) {
    await report(null, `HTTP ${answer.status}: ${await answer.text()}`);
    return reply({ state: 'failed' });
  }
  const result = await answer.json().catch(() => ({}));
  await report(result.claude_code_session_url ?? null, null);
  return reply({ state: 'building' });
});
