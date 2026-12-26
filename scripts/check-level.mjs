/**
 * Decides whether a level may be published.
 *   npm run check-level -- 2 [--shots folder]
 * 1. The branch changes only the level's own files, and they use only what levels may use.
 * 2. Tests and build pass.
 * 3. The app works in a real browser with the level on, on a computer and two phone sizes,
 *    and still works for someone on level 1. Supabase is replaced by a small stand-in.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const N = Number(process.argv[2]);
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
if (!/^\d+$/.test(process.argv[2] ?? '') || N === 1) { console.error('Usage: npm run check-level -- <number> [--shots folder]'); process.exit(2); }

const problems = [];
const check = (name, good, detail = '') => {
  console.log(`${good ? 'PASS' : 'FAIL'} ${name}${good || !detail ? '' : `: ${detail}`}`);
  if (!good) problems.push(name);
};
const stopIfBroken = () => { if (problems.length) { console.error(`\n${problems.length} problem(s). The level is not published.`); process.exit(1); } };
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// ---- 1. Files -------------------------------------------------------------------------------
const folder = `src/levels/level-${N}`;
const base = run('git', 'merge-base', 'HEAD', 'origin/main').trim();
const changed = new Set([
  ...run('git', 'diff', '--name-only', '--no-renames', base).split('\n'),
  ...run('git', 'ls-files', '--others', '--exclude-standard').split('\n'),
].filter(Boolean));
const outside = [...changed].filter((f) => !f.startsWith(`${folder}/`) && f !== 'levels/HISTORY.md');
check('only the level itself was changed', outside.length === 0, outside.join(', '));
check('the level has an index.tsx', existsSync(`${folder}/index.tsx`));
stopIfBroken();

const files = readdirSync(folder, { recursive: true }).map(String).filter((f) => statSync(join(folder, f)).isFile());
check('the level is not too big (1 MB)', files.reduce((sum, f) => sum + statSync(join(folder, f)).size, 0) < 1_000_000);
const kinds = files.filter((f) => !/\.(tsx?|css|svg|png|webp|jpg)$/.test(f));
check('only code, styles and pictures', kinds.length === 0, kinds.join(', '));
const allowed = (from) => from === 'react' || from === '../api' || /^\.\/(?!.*\.\.)/.test(from)
  || (/^\.\.\/level-(\d+)(\/(?!.*\.\.).*)?$/.test(from) && Number(/level-(\d+)/.exec(from)[1]) < N);
const forbidden = /\b(fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|eval\s*\(|new Function|localStorage|sessionStorage|indexedDB|document\.cookie|[Ss]upabase|dangerouslySetInnerHTML|innerHTML|importScripts|serviceWorker|postMessage)/;
for (const f of files.filter((f) => /\.(tsx?|css|svg)$/.test(f))) {
  const text = readFileSync(join(folder, f), 'utf8');
  if (/\.tsx?$/.test(f)) {
    const imports = [...text.matchAll(/\b(?:from|import)\s*\(?\s*(['"`])(.*?)\1/g)].map((m) => m[2]);
    const wrong = imports.filter((i) => !allowed(i.split('?')[0]) || (/\.css$/.test(i)));
    check(`${f}: imports only what a level may use`, wrong.length === 0, wrong.join(', '));
    const word = forbidden.exec(text)?.[0];
    check(`${f}: no storage, network or page access`, !word, word);
  }
  const links = [...text.matchAll(/(?:https?:)?\/\/[\w-]+\.[\w.-]+/g)].map((m) => m[0]).filter((l) => !l.includes('www.w3.org'));
  check(`${f}: no outside addresses`, links.length === 0 && !/@import/.test(text), links.join(', ') || '@import');
}
stopIfBroken();

// ---- 2. Tests and build ----------------------------------------------------------------------
for (const script of ['test', 'build']) {
  try { run('npm', 'run', script); check(`npm run ${script}`, true); }
  catch (e) { check(`npm run ${script}`, false, `\n${(e.stdout + e.stderr).slice(-3000)}`); }
}
stopIfBroken();
check('the app contains the level', JSON.parse(readFileSync('dist/levels.json', 'utf8')).includes(N));

// ---- 3. A real browser -----------------------------------------------------------------------
const { chromium } = createRequire(import.meta.url)('playwright');
const NAMES = ['Not started yet', 'In progress', 'Needs approval', 'Completed'];
const env = readFileSync('.env', 'utf8');
const supabase = /VITE_SUPABASE_URL=(\S+)/.exec(env)[1];
const page$ = readFileSync('dist/index.html');
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const user = { id: '00000000-0000-4000-8000-00000000000a', aud: 'authenticated', role: 'authenticated', email: 'person@example.com', app_metadata: { providers: ['google'] }, user_metadata: {}, created_at: '2026-01-01' };
const until = Math.floor(Date.now() / 1000) + 86_400;
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp: until })}.x`, token_type: 'bearer', expires_in: 86_400, expires_at: until, refresh_token: 'r', user };

const FRIENDS = [{ id: 'u1', name: 'A friend with a really long first name K.' }, { id: 'u2', name: 'נועה ב.' }, { id: 'u3', name: 'Somebody' }];

function standIn(active) {
  const task = (i, title, status, size, more = {}) => ({
    id: `10000000-0000-4000-8000-00000000000${i}`, title, size, due_date: null, due_time: null, repeats: null, previous_id: null, category_id: null, notes: '', checklist: [],
    status, position: i * 1000, completed_at: status === 'completed' ? new Date().toISOString() : null, focus_seconds: 0, created_at: '2026-12-01T00:00:00Z', ...more,
  });
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  // A town with every kind of building in the old neighborhood and in the new one. Some tasks were deleted later.
  const old = Array.from({ length: 34 }, (_, i) => task(`-${i}`, `Old task ${i}`, 'completed', ['small', 'medium', 'large'][i % 3],
    { id: `20000000-0000-4000-8000-0000000000${10 + i}`, category_id: [null, 'c1', 'c2'][i % 4] ?? null, completed_at: `2026-0${1 + (i % 9)}-10T10:00:00Z`, notes: i ? '' : 'Remember this', position: -i }));
  const rewards = old.map((t, i) => ({ task_id: t.id, xp: { small: 10, medium: 25, large: 50 }[t.size], neighborhood: i < 14 || N < 2 ? 1 : N, placed_at: t.completed_at }));
  const cats = [{ id: 'c1', name: 'Work', color: '#3a86d6' }, { id: 'c2', name: 'Home', color: '#ff7a59' }];
  const team = { week: day(-3), last_day: day(3), goal: 25, done: 14, mine: 9, reached: false, coins: 50 };
  return {
    cats, state: null, rewards,
    things: [['fountain', 600, 250], ['appletree', 250, 240], ['lantern', 760, 300], ['rainbow', 380, 190], ['flowers', 520, 330], ['cap', null, null]].map(([kind, x, y], i) => (
      { id: `40000000-0000-4000-8000-00000000000${i}`, kind, price: 100, x, y, flipped: false, worn: kind === 'cap' })),
    monsters: [{ week: day(-14), kind: 3, hp: 250, coins: 100 }, { week: day(-7), kind: 4, hp: 300, coins: 110 }], lists: [{ id: 'l1', name: 'Packing', items: ['Passport', 'Toothbrush', 'Buy snacks tomorrow'] }],
    tasks: [
      ...old.slice(2),
      task(1, 'Book dentist', 'not_started', 'small', { category_id: 'c2', due_date: day(0), repeats: 'days:135' }),
      task(2, 'לקנות מתנה ליום ההולדת של אמא', 'not_started', 'medium'),
      task(3, 'Write a rather long project summary with an unusually-long-word-in-the-middle-of-the-title for the team', 'in_progress', 'large',
        { category_id: 'c1', due_date: day(-3), notes: 'x', focus_seconds: 4500, checklist: [{ id: 'a', text: 'Outline', done: true }, { id: 'b', text: 'Draft', done: false }] }),
      task(4, 'Course assignment', 'needs_approval', 'large', { category_id: 'c1', due_date: day(1), due_time: '15:30:00' }),
      task(5, 'Pay electricity bill', 'completed', 'small', { category_id: 'c2' }),
    ],
    score: { today: day(0), time_zone: 'UTC', week_start: 0, xp: 900, level: Math.max(N, 2), freezes: 3, goal: 5, finished: 1, streak: 6, frozen_unseen: 0, lost_unseen: 0, active, unlocked: Math.max(N, 2), build_started_at: null,
      quests: [{ kind: 'due', target: 1, xp: 5, have: 1, done: true }, { kind: 'focus', target: 25, xp: 10, have: 10, done: false }, { kind: 'large', target: 1, xp: 15, have: 0, done: false }],
      badges: ['tasks-1', 'tasks-10', 'streak-3', 'level-2'], focus: null, coins: 480,
      pet: { kind: 'fox', name: 'Rusty', grown: 700, wears: ['cap'] }, monster: { week: day(-3), kind: 5, hp: 400, hit: 130, last_day: day(3), coins: 130, beaten: false },
      team, friends: FRIENDS, cheers: [], inbox: [], answers: [] },
    mine: {
      counts: { tasks: 35, streak: 6, large: 11, day: 4, quests: 3, sweep: 0, focus: 75, morning: 6, rescue: 1, level: Math.max(N, 2) },
      badges: Object.fromEntries(['tasks-1', 'tasks-10', 'streak-3', 'level-2', 'focus-60', 'large-5'].map((b, i) => [b, new Date(Date.now() - i * 864e5).toISOString()])),
      days: Array.from({ length: 40 }, (_, i) => ({ day: day(i - 40), goal: 3, finished: [3, 4, 0, 1][i % 4], result: ['reached', 'reached', 'frozen', 'missed'][i % 4] })),
      xp: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [day(i - 40), [75, 120, 0, 25][i % 4]])), focus: { [day(-1)]: 75 },
    },
    friends: { team, given: [{ id: 'g1', name: 'Somebody', title: 'Bring the cake', status: 'finished' }], from: day(-3), shown: true, last: { name: 'Noa B.', me: false, xp: 410 }, people: [
      { ...FRIENDS[0], cheers: 5, me: false, level: 4, xp: 1310, tasks: 41 }, { name: 'Test P.', me: true, level: Math.max(N, 2), xp: 275, tasks: 9 },
      { ...FRIENDS[1], cheers: 2, me: false, level: 1, xp: 90, tasks: 4 }, { ...FRIENDS[2], cheers: 5, me: false, level: 1, xp: 0, tasks: 0 }] },
  };
}

async function answer(route, data) {
  const request = route.request();
  const url = new URL(request.url());
  const send = (json, status = 200) => route.fulfill({ status, headers: cors, json });
  if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
  if (url.pathname.startsWith('/auth/')) return send(url.pathname.endsWith('/user') ? user : { external: { google: true } });
  if (url.pathname.startsWith('/functions/')) return send({ state: 'building' });
  const what = url.pathname.replace('/rest/v1/', '');
  const body = request.postDataJSON?.() ?? null;
  const one = (request.headers().accept ?? '').includes('pgrst.object');
  if (what === 'rpc/use_level') data.score.active = body.wanted;
  if (what === 'rpc/set_week_start') data.score.week_start = body.day;
  if (what === 'rpc/set_goal') data.score.goal = body.tasks;
  if (what === 'rpc/save_steps') {
    data.tasks.find((t) => t.id === body.task).checklist = body.mine;
    return send(body.mine);
  }
  if (what === 'rpc/my_progress') return send(data.mine);
  if (what === 'rpc/leaderboard') return send(data.friends);
  if (what === 'rpc/show_me') { data.friends.shown = body.show; return send(data.friends); }
  if (what === 'rpc/seen_cheers') data.score.cheers = [];
  if (what === 'rpc/seen_answers') data.score.answers = [];
  if (what === 'rpc/give_task') {
    const own = data.tasks.find((t) => t.id === body.from_board);
    data.tasks = data.tasks.filter((t) => t !== own);
    data.friends.given.unshift({ id: body.id, name: FRIENDS.find((f) => f.id === body.friend).name, title: (own ?? body.task).title, status: 'waiting', own });
  }
  if (what === 'rpc/answer_task') {
    const gift = data.score.inbox.find((g) => g.id === body.id);
    data.score.inbox = data.score.inbox.filter((g) => g !== gift);
    if (body.take) data.tasks.push({ ...data.tasks[0], ...gift, status: 'not_started', checklist: [], completed_at: null, category_id: null, repeats: null, position: 9000, given_by: gift.name });
  }
  if (what === 'rpc/take_back') {
    const { own } = data.friends.given.find((g) => g.id === body.id);
    if (own) data.tasks.push(own);
    data.friends.given = data.friends.given.filter((g) => g.id !== body.id);
  }
  if (what === 'rpc/focus_start') data.score.focus = { id: 'f1', task_id: body.task, minutes: body.minutes, left: body.minutes * 60 };
  if (what === 'rpc/focus_stop') data.score.focus = null;
  if (what === 'rpc/buy') { data.things.push({ id: body.id, kind: body.what, price: 80, x: null, y: null, flipped: false, worn: false }); data.score.coins -= 80; }
  if (what === 'rpc/sell') { data.things = data.things.filter((t) => t.id !== body.thing); data.score.coins += 80; }
  if (what === 'rpc/wear') { data.things.find((t) => t.id === body.thing).worn = body.on; data.score.pet.wears = data.things.filter((t) => t.worn).map((t) => t.kind); }
  if (what === 'rpc/choose_pet') data.score.pet = { ...data.score.pet, kind: body.animal, name: body.called };
  if (what.startsWith('rpc/')) {
    data.score.finished = data.tasks.filter((t) => t.status === 'completed').length;
    return send(data.score);
  }
  if (what === 'categories') return send(data.cats);
  if (what === 'days') return send([]);
  if (what === 'rewards') return send(data.rewards);
  if (what === 'strikes') return send([]);
  if (what === 'lists') return send(data.lists);
  if (what === 'monsters') return send(data.monsters);
  if (what === 'things') {
    if (request.method() === 'GET') return send(data.things);
    Object.assign(data.things.find((t) => t.id === url.searchParams.get('id').replace('eq.', '')), body);
    return send(null, 200);
  }
  if (what === 'level_state') {
    if (request.method() === 'GET') return send(data.state ? [{ data: data.state }] : []);
    data.state = body.data;
    return send(null, 201);
  }
  if (what === 'tasks') {
    const id = url.searchParams.get('id')?.replace('eq.', '');
    if (request.method() === 'GET') return send(data.tasks);
    if (request.method() === 'DELETE') { data.tasks = data.tasks.filter((t) => t.id !== id); return send(null, 200); }
    let row = data.tasks.find((t) => t.id === (id ?? body.id));
    if (!row) data.tasks.push(row = {});
    Object.assign(row, body, { completed_at: body.status === 'completed' ? new Date().toISOString() : row.completed_at ?? null });
    return send(one ? row : [row]);
  }
  return send({}, 404);
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
if (shots) mkdirSync(shots, { recursive: true });

async function visit(label, level, width, height) {
  const phone = width < 700;
  const data = standIn(level);
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  const errors = [];
  const strangers = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(`${supabase}/`)) return answer(route, data);
    if (url === 'https://task-town.test/') return route.fulfill({ contentType: 'text/html', body: page$ });
    if (url === 'https://task-town.test/levels.json') return route.fulfill({ json: [N] });
    strangers.push(url);
    return route.abort();
  });
  // Instant syncing: accept the connection and stay quiet.
  await context.routeWebSocket((url) => url.href.startsWith(supabase.replace('https', 'wss')), (ws) => {
    ws.onMessage((text) => {
      const m = JSON.parse(String(text));
      const reply = { status: 'ok', response: {} };
      ws.send(JSON.stringify(Array.isArray(m)
        ? [m[0], m[1], m[2], 'phx_reply', reply]
        : { topic: m.topic, event: 'phx_reply', ref: m.ref, join_ref: m.join_ref, payload: reply }));
    });
  });
  const key = `sb-${new URL(supabase).hostname.split('.')[0]}-auth-token`;
  await context.addInitScript(([k, s]) => localStorage.setItem(k, s), [key, JSON.stringify(session)]);
  const p = await context.newPage();
  p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const picture = async (name) => { if (shots) await p.screenshot({ path: join(shots, `${label}-${name}.png`) }); };
  const step = async (name, action) => {
    try { check(`${label}: ${name}`, (await action()) !== false); }
    catch (e) { check(`${label}: ${name}`, false, String(e).split('\n').slice(0, 6).join(' ')); await picture(`FAILED-${name.replace(/\W+/g, '-')}`); }
  };
  const column = (name) => p.getByRole('region', { name, exact: true });
  const card = (title) => p.locator('[data-task]', { hasText: title });
  const inside = (name, title) => column(name).locator('[data-task]', { hasText: title }).waitFor();

  const columnsAreRight = async () => {
    const seen = await p.locator('.board > *').evaluateAll((all) => all.map((el) => {
      const h = el.querySelector('h2');
      const name = [...h.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
      h.scrollIntoView({ block: 'nearest', inline: 'center' });
      const r = document.createRange();
      r.selectNodeContents(h.firstChild);
      const box = r.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      const style = getComputedStyle(h);
      const extra = ['::before', '::after'].some((x) => /[\p{L}\p{N}]/u.test(getComputedStyle(h, x).content.replace(/^(none|normal|url\(.*\))$/, '')));
      return {
        name, shown: h.innerText.split('\n')[0].trim(), size: parseFloat(style.fontSize), extra,
        visible: h.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && box.width > 40 && h.contains(top),
        left: el.getBoundingClientRect().left + document.querySelector('.board').scrollLeft,
      };
    }));
    const text = JSON.stringify(seen);
    if (seen.length !== 4) throw new Error(`expected 4 columns: ${text}`);
    seen.forEach((c, i) => {
      if (c.name !== NAMES[i] || c.shown !== NAMES[i] || !c.visible || c.extra || c.size < 14) throw new Error(`column ${i + 1} is wrong: ${text}`);
      if (i && c.left <= seen[i - 1].left) throw new Error(`columns are out of order: ${text}`);
    });
    await p.locator('.board').evaluate((el) => { el.scrollLeft = 0; });
    await p.evaluate(() => scrollTo(0, 0));
  };

  await p.goto('https://task-town.test/');
  await step('the board opens', async () => { await p.locator('.board').waitFor(); await p.locator(`.app[data-level="${level}"]`).waitFor(); await p.waitForTimeout(700); });
  await picture('1-board');
  await step('the four columns are unchanged', columnsAreRight);
  await step('no sideways scrolling', () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await step('the first column is not pushed off the screen', async () => {
    const { y } = await column(NAMES[0]).boundingBox();
    if (y > height * (phone ? 0.75 : 0.6)) throw new Error(`it starts at ${Math.round(y)} of ${height} px`);
  });
  await step('add a task', async () => { await p.getByLabel('New task').click(); await p.keyboard.type('Water the plants'); await p.keyboard.press('Enter'); await inside(NAMES[0], 'Water the plants'); });
  await step('fast adding shows what it understood', async () => {
    await p.getByLabel('New task').click();
    await p.keyboard.type('Swim with Dana tomorrow 5pm');
    const seen = column(NAMES[0]).locator('.understood');
    await seen.getByText('5:00 PM').waitFor();
    await picture('1-fast');
    if (await seen.locator('button').count() !== 2) throw new Error('a day and a time expected');
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('the page scrolls sideways');
    await p.keyboard.press('Enter');
    await card('Swim with Dana').getByText('Due tomorrow, 5:00 PM').waitFor();
  });
  await step('a saved list becomes a task', async () => {
    await p.getByRole('button', { name: 'My lists' }).click();
    const d = p.getByRole('dialog');
    await d.getByRole('button', { name: 'Use Packing' }).click();
    await p.waitForTimeout(250);
    await picture('1-lists');
    await d.getByRole('button', { name: 'One task with a checklist' }).click();
    await card('Packing').getByText('0/3 steps').waitFor();
    await p.locator('.toast').getByRole('button', { name: 'Close message' }).click();
  });
  await step('edit a task', async () => {
    await p.getByRole('button', { name: 'Water the plants', exact: true }).click();
    const d = p.getByRole('dialog');
    await d.locator('.sizes').getByText('Large').click();
    await d.getByLabel('Notes').fill('Balcony too');
    await p.waitForTimeout(250);
    await picture('2-edit');
    await d.getByRole('button', { name: 'Done', exact: true }).click();
    await card('Water the plants').locator('.tags').getByText('Large').waitFor();
  });
  await step('a due date, a time and a repeat', async () => {
    await p.getByRole('button', { name: 'Water the plants', exact: true }).click();
    const d = p.getByRole('dialog');
    await d.getByLabel('Time (optional)').fill('23:59');
    await d.getByLabel('Repeat', { exact: true }).selectOption('days');
    await d.locator('.weekdays button[aria-pressed=false]').first().click();
    await p.waitForTimeout(250);
    await picture('2-repeat');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Done', exact: true }).click();
    await card('Water the plants').locator('.repeats').waitFor();
  });
  await step('the Today list opens and closes', async () => {
    await p.locator('.today-chip').click();
    const d = p.getByRole('dialog');
    await d.getByRole('region', { name: 'Late' }).getByText('Write a rather long').waitFor();
    await d.getByRole('region', { name: 'Due today' }).getByText('Water the plants').waitFor();
    await p.waitForTimeout(250);
    await picture('2-today');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Close', exact: true }).click();
  });
  await step('the quests open and close', async () => {
    await p.locator('.quest-chip').click();
    const d = p.getByRole('dialog');
    await d.getByText('Focus for 25 minutes').waitFor();
    await p.waitForTimeout(250);
    await picture('2-quests');
    if (await d.locator('.quests li').count() !== 3) throw new Error('3 quests expected');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Close', exact: true }).click();
  });
  await step('the monster of the week opens and closes', async () => {
    await p.locator('.monster-chip').click();
    const d = p.getByRole('dialog');
    await d.getByText('270 of 400 HP left').waitFor();
    await d.locator('.trophies li').nth(1).waitFor();
    await p.waitForTimeout(250);
    await picture('2-monster');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Close', exact: true }).click();
  });
  await step('a friend cheers, and sends a task that you take', async () => {
    data.score.cheers = [{ id: 'k1', name: FRIENDS[0].name, kind: 'great' }, { id: 'k2', name: FRIENDS[0].name, kind: 'keep-going' }];
    data.score.inbox = [{ id: '50000000-0000-4000-8000-000000000001', name: FRIENDS[0].name, title: 'Practice the song for Saturday', size: 'medium', due_date: data.score.team.last_day, due_time: '17:00:00', notes: 'The second part is still too fast.', steps: 0 }];
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const news = p.locator('.friend-news');
    await news.getByText('Great job! Keep going!').waitFor();
    await p.waitForTimeout(2200); // the confetti
    await picture('2-cheer');
    await news.getByRole('button', { name: 'Say thank you' }).click();
    await news.waitFor({ state: 'detached' });
    await columnsAreRight(); // the task from a friend is still announced above the board
    await p.locator('.level-banner.friend-task').getByRole('button', { name: 'Have a look' }).click();
    const d = p.getByRole('dialog');
    await p.waitForTimeout(250);
    await picture('2-gift');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: /^Take "Practice/ }).click();
    await d.waitFor({ state: 'detached' });
    await card('Practice the song').locator('.from').waitFor();
  });
  await step('a task goes to a friend, and comes back', async () => {
    await p.getByRole('button', { name: 'Swim with Dana', exact: true }).click();
    const d = p.getByRole('dialog');
    await d.getByRole('button', { name: 'Give to a friend' }).click();
    await p.waitForTimeout(250);
    await picture('2-give');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Somebody', exact: true }).click();
    await p.locator('.toast').getByText('Sent "Swim with Dana" to Somebody').waitFor();
    await card('Swim with Dana').waitFor({ state: 'detached' });
    await p.locator('.toast').getByRole('button', { name: 'Undo' }).click();
    await card('Swim with Dana').waitFor();
  });
  await step('the focus timer starts, stays in the corner and stops', async () => {
    await card('Write a rather long').getByRole('button', { name: /^Focus on/ }).click();
    const d = p.getByRole('dialog');
    await d.getByRole('button', { name: /^25/ }).click();
    await p.waitForTimeout(250);
    await picture('2-focus-start');
    await d.getByRole('button', { name: 'Start', exact: true }).click();
    await d.getByRole('timer').waitFor();
    await p.waitForTimeout(250);
    await picture('2-focus');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Back to my board' }).click();
    const bar = p.locator('.focus-bar');
    await bar.getByText(/^2[45]:\d\d$/).waitFor();
    await picture('2-focus-bar');
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('the page scrolls sideways');
    await bar.click();
    await d.getByRole('button', { name: 'Stop the timer' }).click();
    await bar.waitFor({ state: 'detached' });
    await d.waitFor({ state: 'detached' });
  });
  await step('move a task with its menu', async () => { await p.getByLabel('Move "Water the plants" to').selectOption('in_progress'); await inside(NAMES[1], 'Water the plants'); });
  if (!phone) {
    await step('drag a task', async () => {
      const a = await card('Book dentist').boundingBox();
      const b = await column(NAMES[1]).boundingBox();
      await p.mouse.move(a.x + 40, a.y + a.height - 8);
      await p.mouse.down();
      await p.mouse.move(a.x + 70, a.y + a.height, { steps: 4 });
      await p.mouse.move(b.x + b.width / 2, b.y + 120, { steps: 12 });
      await p.waitForTimeout(120);
      await picture('3-drag');
      await p.mouse.up();
      await inside(NAMES[1], 'Book dentist');
      await p.waitForTimeout(400);
    });
  }
  await step('send back', async () => { await card('Course assignment').getByRole('button', { name: 'Send back' }).click(); await inside(NAMES[1], 'Course assignment'); });
  await step('approve and celebrate', async () => {
    await p.getByLabel('Move "Course assignment" to').selectOption('needs_approval');
    await card('Course assignment').getByRole('button', { name: 'Approve' }).click();
    await inside(NAMES[3], 'Course assignment');
    await p.locator('.xp-bubble').waitFor();
    await p.waitForTimeout(450);
    await picture('4-finished');
  });
  await step('finish with the menu', async () => { await p.getByLabel('Move "Water the plants" to').selectOption('completed'); await inside(NAMES[3], 'Water the plants'); });
  await step('goal and streak open', async () => {
    await p.locator('.stat.goal').click(); await p.getByRole('dialog').getByRole('button', { name: 'Not now' }).click();
    await p.locator('.stat.streak').click(); await p.waitForTimeout(250); await picture('5-streak'); await p.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  });
  await step('the columns are still unchanged', columnsAreRight);
  await step('the town opens and shows every finished task', async () => {
    await p.getByRole('button', { name: phone ? /^Town/ : 'See the whole town' }).click();
    await p.locator('.town .lot').first().waitFor();
    await p.waitForTimeout(500);
    await picture('6-town');
    const lots = await p.locator('.town .lot').count();
    if (lots !== 37) throw new Error(`37 buildings expected, ${lots} shown`);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (wide) throw new Error('the town scrolls sideways');
  });
  await step('the shop sells something for the park, and it can be arranged', async () => {
    await p.locator('.coin-chip').click();
    const d = p.getByRole('dialog');
    await d.getByRole('button', { name: /^Buy Lantern/ }).click();
    await d.getByText('Lantern is yours!').waitFor();
    await p.waitForTimeout(250);
    await picture('6-shop');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Put it in my park' }).click();
    const park = p.getByRole('region', { name: 'Your park' });
    await park.locator('[data-box=lantern]').click();
    await park.getByRole('button', { name: 'Turn around' }).click();
    await p.waitForTimeout(250);
    await picture('6-park');
    if (await park.locator('.thing').count() !== 6) throw new Error('6 things expected in the park');
    await park.getByRole('button', { name: 'Done', exact: true }).click();
    if (!data.things.at(-1).flipped || data.things.at(-1).x === null) throw new Error('the place was not saved');
  });
  await step('the pet does a trick and tells about itself', async () => {
    const park = p.getByRole('region', { name: 'Your park' });
    const pet = park.getByRole('button', { name: /^Rusty, your fox/ });
    await pet.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
    await pet.click({ force: true }); // it may be walking
    await park.locator('.pet-bubble').waitFor();
    await p.waitForTimeout(200);
    await picture('6-pet');
    await park.getByRole('button', { name: 'Rusty', exact: true }).click();
    const d = p.getByRole('dialog');
    await d.getByText('Big fox').waitFor();
    await p.waitForTimeout(250);
    await picture('6-about-pet');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Close', exact: true }).click();
  });
  await step('a building tells its story', async () => {
    await p.getByRole('button', { name: /^Old task 33,/ }).click();
    await p.getByRole('dialog').getByRole('heading', { name: 'Old task 33' }).waitFor();
    await p.waitForTimeout(250);
    await picture('7-building');
    await p.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  });
  if (N > 1) await step('the level has its own neighborhood', () => p.evaluate((n) => {
    const names = [...document.querySelectorAll('.neighborhood:not(.park-part) h3')].map((h) => h.firstChild.textContent);
    return names.length === 2 && names[0] !== `Neighborhood ${n}` && names[0] !== names[1];
  }, N));
  await step('back to the board', async () => {
    await p.getByRole('button', { name: phone ? 'Board' : 'Back to the board', exact: true }).click();
    await p.locator('.board').waitFor();
    await columnsAreRight();
  });
  await step('the calendar shows the tasks and opens a day', async () => {
    await p.getByRole('button', { name: 'Calendar', exact: true }).click();
    await p.locator('.calendar-page .day.today').waitFor();
    await p.locator('.plan-side').getByRole('button', { name: 'Swim with Dana', exact: true }).waitFor({ state: 'detached' });
    await p.locator(`.day[data-day="${new Date(Date.now() + 864e5).toISOString().slice(0, 10)}"] .date`).click();
    await p.locator('.plan-side').getByRole('button', { name: 'Swim with Dana', exact: true }).waitFor();
    await p.waitForTimeout(250);
    for (const view of ['Month', 'Week']) {
      await p.getByRole('button', { name: view, exact: true }).click();
      await p.waitForTimeout(150);
      if (shots) await p.screenshot({ path: join(shots, `${label}-8-calendar-${view.toLowerCase()}.png`), fullPage: true });
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('the page scrolls sideways');
    }
    await p.getByRole('button', { name: phone ? 'Board' : 'Back to the board', exact: true }).click();
    await p.locator('.board').waitFor();
  });
  await step('my progress opens', async () => {
    await p.getByRole('button', { name: phone ? 'Progress' : 'My progress', exact: true }).click();
    await p.getByRole('region', { name: 'Friends this week' }).getByText('Test P. (you)').waitFor();
    await p.getByRole('region', { name: 'Calendar' }).locator('.now').waitFor();
    await p.getByRole('region', { name: 'Your weeks' }).getByText('This week').waitFor();
    await p.getByRole('region', { name: 'Your badges' }).getByText('Getting going').waitFor();
    await p.waitForTimeout(250);
    if (shots) await p.screenshot({ path: join(shots, `${label}-8-progress.png`), fullPage: true });
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('the page scrolls sideways');
    await p.getByRole('button', { name: phone ? 'Board' : 'Back to the board', exact: true }).click();
    await p.locator('.board').waitFor();
  });
  await step('friends: the team goal, a cheer and a new task', async () => {
    await p.locator('.team-chip').click();
    const part = p.getByRole('region', { name: 'Friends this week' });
    await part.getByText('14 of 25 tasks').waitFor();
    const d = p.getByRole('dialog');
    await part.getByRole('button', { name: 'Cheer for Somebody' }).click();
    await d.getByRole('button', { name: 'High five!' }).click();
    await d.getByText('Sent: High five!').waitFor();
    await p.waitForTimeout(2100); // the confetti
    await picture('8-cheer');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Done', exact: true }).click();
    await part.getByRole('button', { name: 'Give Somebody a task' }).click();
    await d.getByLabel('Task for Somebody').fill('Bring the snacks tomorrow 5pm');
    await p.keyboard.press('Enter');
    await d.getByText(/^Sent, due/).waitFor();
    await p.waitForTimeout(250);
    await picture('8-give');
    if (await d.evaluate((el) => el.scrollWidth > el.clientWidth)) throw new Error('the window scrolls sideways');
    await d.getByRole('button', { name: 'Done', exact: true }).click();
    await part.getByRole('button', { name: 'Take back "Bring the snacks"' }).waitFor();
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('the page scrolls sideways');
    await p.getByRole('button', { name: phone ? 'Board' : 'Back to the board', exact: true }).click();
    await p.locator('.board').waitFor();
  });
  await step('everything was saved', () => {
    const now = Object.fromEntries(data.tasks.map((t) => [t.title, t.status]));
    return data.tasks.length === 41 && now['Water the plants'] === 'completed' && now['Course assignment'] === 'completed';
  });
  if (level !== 1) {
    await step('go back to level 1', async () => {
      await p.locator('button.level').click();
      await p.getByRole('dialog').getByRole('listitem').filter({ hasText: 'Level 1:' }).getByRole('button', { name: 'Use' }).click();
      await p.locator('.app[data-level="1"]').waitFor();
      await p.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
      return (await p.locator('.overlay').count()) === 0;
    });
  }
  check(`${label}: no errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  check(`${label}: no outside requests`, strangers.length === 0, strangers.slice(0, 3).join(', '));
  await context.close();
}

await Promise.all([
  visit('computer', N, 1360, 820), visit('phone', N, 390, 800), visit('small-phone', N, 320, 640),
  visit('level-1-computer', 1, 1360, 820), visit('level-1-phone', 1, 390, 800),
]);
await browser.close();
stopIfBroken();
console.log(`\nLevel ${N} may be published.`);
