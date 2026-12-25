// Tells the head account that somebody's XP was blocked: by email (Resend) and on the phone (ntfy).
// Called by the database without any data. It asks the database what still has to be sent, so calling
// it more often does nothing. With {"test": true} and the head account's login it sends a test.
// Secret: RESEND_API_KEY.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

type Report = {
  id: string; name: string; person: string; token: string; xp_taken: number; email: boolean; push: boolean;
  tasks: { title: string; reasons: string[] }[];
};
type Settings = { to: string[]; app_url: string; phone_topic: string };

/** The same reasons as in src/fair.ts. */
const WHY: Record<string, string> = {
  random: 'random letters', empty: 'the title says nothing', fast: 'finished within 10 minutes of making it',
  large: 'a large task finished within 30 minutes', same: 'the same task again and again', early: 'a repeating task done again before its day',
  numbers: 'the same task with another number', rush: 'many new tasks finished in a few minutes', many: 'more than 30 tasks in a day',
};
const html = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Null when it was sent, otherwise what went wrong. */
async function email(settings: Settings, id: string, subject: string, lines: string[], button: { text: string; url: string }): Promise<string | null> {
  const key = Deno.env.get('RESEND_API_KEY')?.trim();
  if (!key) return 'email: RESEND_API_KEY is missing';
  if (!settings.to.length) return 'email: there is no head account';
  const answer = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': id },
    body: JSON.stringify({
      from: 'Task Town <onboarding@resend.dev>', to: settings.to, subject,
      text: `${lines.join('\n')}\n\n${button.text}: ${button.url}`,
      html: `<div style="font:16px/1.5 sans-serif;color:#33254f;max-width:520px">${lines.map((l) => `<p style="margin:0 0 12px">${html(l)}</p>`).join('')}
        <p style="margin:24px 0"><a href="${html(button.url)}" style="background:#6a4bd8;color:#fff;padding:14px 26px;border-radius:12px;text-decoration:none;font-weight:bold">${html(button.text)}</a></p></div>`,
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch((e) => String(e));
  if (typeof answer === 'string') return `email: ${answer}`;
  return answer.ok ? null : `email: HTTP ${answer.status} ${(await answer.text()).slice(0, 200)}`;
}

/** ntfy is a public service, so this holds a name but no email address and no task titles. */
async function phone(settings: Settings, title: string, message: string, button: { text: string; url: string }): Promise<string | null> {
  const answer = await fetch('https://ntfy.sh/', {
    method: 'POST',
    body: JSON.stringify({
      topic: settings.phone_topic, title, message, priority: 4, tags: ['warning'], click: settings.app_url,
      actions: [{ action: 'view', label: button.text, url: button.url, clear: true }],
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch((e) => String(e));
  if (typeof answer === 'string') return `phone: ${answer}`;
  return answer.ok ? null : `phone: HTTP ${answer.status} ${(await answer.text()).slice(0, 200)}`;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return reply({ error: 'Use POST' }, 405);
  const { data: settings } = await admin.rpc('message_settings');
  if (!settings) return reply({ error: 'No settings' }, 500);

  const { test } = await request.json().catch(() => ({}));
  if (test === true) {
    // Only the head account may send a test. The database checks who is asking.
    const asker = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false }, global: { headers: { Authorization: request.headers.get('Authorization') ?? '' } },
    });
    if ((await asker.rpc('head_overview')).error) return reply({ error: 'Only for the head account' }, 403);
    const button = { text: 'Open Task Town', url: settings.app_url };
    const text = 'This is a test. When somebody\'s XP is blocked, you hear it here.';
    const [mail, push] = await Promise.all([
      email(settings, crypto.randomUUID(), 'Task Town: test message', [text], button),
      phone(settings, 'Task Town: test message', text, button),
    ]);
    return reply({ email: mail, phone: push });
  }

  const { data: reports, error } = await admin.rpc('claim_reports');
  if (error) return reply({ error: 'Could not read the reports' }, 500);
  for (const r of reports as Report[]) {
    const button = { text: 'Turn XP back on', url: `${settings.app_url}/?xp-on=${r.token}` };
    const taken = r.xp_taken ? ` ${r.xp_taken} XP that came from this was taken back.` : '';
    const [mail, push] = await Promise.all([
      r.email ? email(settings, r.id, `Task Town: ${r.name}'s XP is blocked`, [
        `${r.name} (${r.person}) finished ${r.tasks.length} tasks that look made up only for points:`,
        ...r.tasks.map((t) => `• "${t.title}": ${t.reasons.map((x) => WHY[x] ?? x).join(', ')}`),
        `These tasks gave 0 XP.${taken} ${r.name} cannot earn XP until you press the button.`,
      ], button) : null,
      r.push ? phone(settings, `${r.name}'s XP is blocked`,
        `${r.tasks.length} tasks look made up only for points: ${[...new Set(r.tasks.flatMap((t) => t.reasons))].map((x) => WHY[x] ?? x).join(', ')}.${taken}`, button) : null,
    ]);
    await admin.rpc('report_sent', { report: r.id, emailed: r.email && !mail, pushed: r.push && !push, problem: [mail, push].filter(Boolean).join(' | ') || null });
  }
  return reply({ checked: true });
});
