-- Checks the fair play rules on an EMPTY, THROWAWAY database. Never run it on the real project.
do $$ begin
  if (select count(*) from auth.users) > 0 then raise exception 'This database has users. Stopping.'; end if;
end $$;
-- Quests give extra XP. They have their own tests (quests.sql), so there are none here.
create or replace function private.give_quests(who uuid) returns void language sql as $$ $$;
insert into private.approved_emails select x || '@test.dev' from unnest(array['a','b','c','d','e','f']) x;
insert into auth.users (id, email, raw_user_meta_data) select ('00000000-0000-0000-0000-00000000000' || x)::uuid, x || '@test.dev',
  case when x = 'b' then '{"full_name": "Bo Cheater"}'::jsonb else '{}' end from unnest(array['a','b','c','d','e','f']) x;
insert into private.head_accounts values ('00000000-0000-0000-0000-00000000000a');
create function public.expect(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, expected %', what, got, want; end if;
  raise notice 'PASS %', what;
end $$;
create function public.as_user(c text) returns void language sql as $$
  select set_config('request.jwt.sub', '00000000-0000-0000-0000-00000000000' || c, false) $$;
create function public.st(k text) returns text language sql as $$ select public.open_day('UTC') ->> k $$;
create function public.refused(command text) returns boolean language plpgsql as $$
begin execute command; return false; exception when others then return true; end $$;
-- Makes a task that is `age` old, finishes it, and says which rules it broke.
create function public.finish(what text, age interval, big text default 'medium') returns text language plpgsql security definer as $$
declare i uuid;
begin
  insert into public.tasks (user_id, title, size) values (auth.uid(), what, big) returning id into i;
  update private.task_log set made_at = now() - age where task_id = i;
  update public.tasks set status = 'completed' where id = i;
  return coalesce((select array_to_string(reasons, ',') from public.strikes where task_id = i), 'fine');
end $$;
-- Moves everything that was finished into the past.
create function public.later(by interval) returns void language sql security definer as $$
  update private.task_log set finished_at = finished_at - by, made_at = made_at - by where user_id = auth.uid();
  update public.strikes set at = at - by where user_id = auth.uid() $$;

-- Titles
\copy private.words from 'supabase/words.txt'
do $$ begin
  perform expect('the word file can be loaded again', private.load_words((select string_agg(word, E'\r\n') from private.words) || E'\n') > 20000, true);
  perform expect('a wrong file is refused', refused('select private.load_words(''404: Not Found'')') and (select count(*) > 20000 from private.words), true);
end $$;
select public.expect('made-up words are seen', array(select t from unnest(array['ancjewba', 'asjnckhabhv,jfnsd', 'ga', 'er', 'gwa', 're', 'rgea', 'aer', 'esher',
  'tshea', 'gegr', 'GEGR', 'ga er gwa', 'asd.asd', 'gegr12', 'Rgea!!', 'vrub plok']) t where private.title_problem(t) is distinct from 'random'), '{}'::text[]);
select public.expect('short, foreign and unusual titles are fine', array(select t from unnest(array['Anki', 'Duolingo', 'PE', 'P.E.', 'Vet', 'Yoga', 'Call Yossi', 'Room12', 'IKEA',
  'Einkaufen', 'Müll rausbringen', 'Außerdem', 'Comprar leche', 'Faire les courses', 'Résumé', 'Don''t forget', 'Challah', 'Mincha', 'learn ai on lets ai 12/22/2026',
  'task-town-gamma.vercel.app', 'WGBH gegr update', 'Zahnarzt', 'Купить молоко', 'Tidying', 'Quizlet', 'gegr rgea with Dana']) t where private.title_problem(t) is not null), '{}'::text[]);
select public.expect('normal titles are fine', array(select t from unnest(array['Call mom', 'Gym', 'HW', 'Buy milk', 'CV', 'Pay rent!!!', 'Read ch. 3',
  'לקנות מתנה לאמא', 'Strengths workshop', 'Knightsbridge catchphrase', 'Fix WGBH html css bug', 'https://www.xkcd.com/2347/ read', 'MRI at 3pm', 'Study for test',
  'Übung machen', 'Email Schmidt', 'Property tax', 'Wert prüfen', 'Rhythm practice', 'Dad', 'Bye bye party', '买菜', '🏋️', 'Sdk update', 'Fix asdkjfh bug in the login page',
  'Zoo', 'Math p. 12-14', 'Wednesday review', 'dvds back', 'Return the box to Jacqueline']) t where private.title_problem(t) is not null), '{}'::text[]);
select public.expect('random letters are seen', array(select t from unnest(array['asdf', 'sdfsdf', 'jkhkjh', 'asdkjfh', 'qweqwe', 'aaaa', 'hahaha', 'kjhgkjh dfgdfg',
  'ASDFGH', 'xkcqzv', 'a8sd7f6k', 'fjfjfj', 'clean clean clean', 'dasdsad', 'שדגכ']) t where private.title_problem(t) is distinct from 'random'), '{}'::text[]);
select public.expect('empty words are seen', array(select t from unnest(array['a', '.', '...', '1', '123', 'xx', 'test', 'Task 4', 'xp', 'Free XP!', 'stuff', '!!']) t
  where private.title_problem(t) is distinct from 'empty'), '{}'::text[]);

-- Honest use
select public.as_user('c');
select public.st('xp') is not null as ready \gset
do $$ begin
  perform expect('a normal task gives XP', finish('Clean the kitchen', '2 hours'), 'fine');
  for i in 1..9 loop perform expect('ticking off this morning''s list is fine', finish((array['Laundry','Email Sam','Pay rent','Groceries','Dentist','Homework','Water plants','Run','Read'])[i], '3 hours'), 'fine'); end loop;
  perform expect('all of it counts', st('xp') || '/' || st('finished'), '250/10');
  perform expect('chapter 1 to 4 is fine', array(select distinct finish('Read chapter ' || n, '2 hours') from generate_series(1, 4) n), array['fine']);
  perform finish('Walk the dog', '1 day'); perform later('5 hours');
  perform expect('the same task later the same day is fine', finish('Walk the dog', '1 day'), 'fine');
  perform expect('a large task after an hour is fine', finish('Paint the wall', '1 hour', 'large'), 'fine');
end $$;
do $$ declare i uuid; n uuid; begin -- a daily task from yesterday and the one of today, in a row
  insert into tasks (user_id, title, due_date, repeats) values (auth.uid(), 'Vitamins', current_date - 1, 'days:0123456') returning id into i;
  update private.task_log set made_at = now() - interval '1 day' where task_id = i;
  update tasks set status = 'completed' where id = i; select id into n from tasks where previous_id = i;
  update tasks set status = 'completed' where id = n;
  perform expect('catching up on a daily task is fine', (select count(*) from strikes where task_id in (i, n)), 0::bigint);
  update tasks set status = 'completed' where previous_id = n;
  perform expect('doing tomorrow''s already is not', (select reasons from strikes where title = 'Vitamins'), array['fast','same','early']);
end $$;

-- Strikes
select public.as_user('b');
select public.st('xp') is not null as ready \gset
do $$ declare i uuid; v jsonb; begin
  perform expect('a good task', finish('Mow the lawn', '1 day', 'large') || st('xp'), 'fine50');
  perform expect('too fast', finish('Fold towels', '9 minutes'), 'fast');
  perform expect('no XP, no goal and no building for it', st('xp') || '/' || st('finished') || '/' || (select count(*) from rewards where user_id = auth.uid()), '50/1/1');
  perform expect('the app can say why', open_day('UTC') #>> '{strikes,0,title}', 'Fold towels');
  update tasks set size = 'large' where title = 'Fold towels';
  perform expect('making it larger does not help', st('xp') || (select xp from strikes where title = 'Fold towels'), '5050');
  update tasks set status = 'in_progress' where title = 'Fold towels';
  perform expect('taking it back takes the strike away', jsonb_array_length(open_day('UTC') -> 'strikes'), 0);
  update private.task_log set made_at = now() - interval '11 minutes' where key = 'fold towels';
  update tasks set status = 'completed', size = 'small' where title = 'Fold towels';
  perform expect('and after 10 minutes it counts', st('xp') || '/' || jsonb_array_length(open_day('UTC') -> 'strikes'), '60/0');
  perform expect('a large task in 20 minutes', finish('Build a shed', '20 minutes', 'large'), 'large');
  select id into i from tasks where title = 'Build a shed'; delete from tasks where id = i;
  insert into tasks (id, user_id, title, size, status, created_at) values (i, auth.uid(), 'Build a shed', 'large', 'completed', now() - interval '9 days');
  perform expect('deleting it and undoing that does not help', st('xp') || '/' || jsonb_array_length(open_day('UTC') -> 'strikes'), '60/1');
  perform later('8 days');
  perform expect('a strike is forgotten after 7 days', jsonb_array_length(open_day('UTC') -> 'strikes'), 0);
  insert into tasks (user_id, title, created_at, status) values (auth.uid(), 'Sent as old', now() - interval '3 days', 'completed');
  perform expect('a made-up date does not help', (select reasons from strikes where title = 'Sent as old'), array['fast']);
  delete from strikes where user_id = auth.uid();
end $$;

-- The block
do $$ declare v jsonb; r private.reports; begin
  perform expect('the first is fine', finish('Drink water', '1 hour'), 'fine');
  perform expect('the second right after it is not', finish('drink  water!', '1 hour'), 'same');
  perform expect('nor the next', finish('Drink water', '1 hour'), 'same');
  perform expect('still not blocked', st('xp') || coalesce(st('xp_blocked_at'), ' open'), '85 open');
  perform expect('the third strike', finish('sdfsdfsdf', '1 hour'), 'random');
  perform expect('blocks the XP', st('xp_blocked_at') is not null and jsonb_array_length(open_day('UTC') -> 'strikes') = 3, true);
  perform expect('and makes one report', (select count(*) from private.reports), 1::bigint);
  perform expect('a good task gives nothing now', finish('Vacuum', '1 day') || st('xp'), 'fine85');
  perform expect('but the town, goal and streak go on', st('finished')::int, 4);  -- Mow, Fold, Drink, Vacuum
  update tasks set size = 'large' where title = 'Vacuum';
  perform expect('also not after making it larger', st('xp'), '85');
  perform finish('zxczxczxc', '1 hour'); perform finish('asdf', '1 hour'); perform finish('aaa', '1 hour');
  perform expect('more cheating joins the same report', (select count(*) from private.reports), 1::bigint);
end $$;
set role authenticated;
do $$ begin
  perform expect('people cannot give themselves XP', refused('update progress set xp_blocked_at = null') and refused('update rewards set xp = 50')
    and refused('delete from strikes') and refused('insert into private.head_accounts values (auth.uid())') and refused('select private.unblock_xp(gen_random_uuid(), true)'), true);
  perform expect('nor use the head account''s buttons', refused('select head_overview()') and refused('select head_xp(auth.uid(), ''on'')') and refused('select head_person(''z@test.dev'', true)') and refused('select head_test_phone()'), true);
  perform expect('nor read the messages', refused('select claim_reports()') and refused('select message_settings()') and refused('select report_id from strikes'), true);
  perform expect('nor give themselves anything back', refused('select private.give_back(auth.uid())') and refused('select private.load_words(''milk'')') and give_xp_back('nope') = '{"state": "unknown"}'
    and not exists (select 1 from rewards where noticed is not null) and open_day('UTC') -> 'noticed' = 'null', true);
  perform expect('they see their own strikes', (select count(*) from strikes) > 0, true);
end $$;
select public.as_user('c');
do $$ begin perform expect('not those of others', (select count(*) from strikes where title <> 'Vitamins'), 0::bigint); end $$;
reset role;

-- The message and its button
do $$ declare v jsonb; t text; begin
  v := claim_reports();
  perform expect('the message says who and why', (v -> 0 ->> 'name') || '/' || (v -> 0 ->> 'person') || '/' || (v -> 0 #>> '{tasks,0,reasons,0}'), 'Bo Cheater/b@test.dev/same');
  perform expect('it is handed out once', claim_reports(), '[]'::jsonb);
  perform report_emailed((v -> 0 ->> 'id')::uuid, 'no key');
  update private.reports set attempted_at = now() - interval '5 minutes';
  v := claim_reports();
  perform expect('and what failed is tried again', jsonb_array_length(v), 1);
  perform report_emailed((v -> 0 ->> 'id')::uuid, null);
  update private.reports set attempted_at = now() - interval '9 hours';
  perform expect('and what was sent is not', claim_reports(), '[]'::jsonb);

  perform expect('the phone message left once, with the button', (select count(*) from net.calls where url like '%ntfy.sh%' and body #>> '{title}' = 'Bo Cheater''s XP is blocked'
    and body #>> '{message}' like '6 tasks %' and body #>> '{actions,0,url}' = 'https://task-town-gamma.vercel.app/?xp-on=' || (v -> 0 ->> 'token')), 1::bigint);
  perform expect('without an email address or a task title', (select count(*) from net.calls where url like '%ntfy.sh%' and body::text ~* '(@|drink|sdf)'), 0::bigint);
  insert into net._http_response (id, status_code, content) select push_request, 429, 'limit reached' from private.reports;
  update private.reports set push_attempted_at = now() - interval '5 minutes'; perform private.send_reports();
  perform expect('a refused one is sent again', (select count(*) from net.calls where url like '%ntfy.sh%'), 2::bigint);
  insert into net._http_response (id, status_code) select push_request, 200 from private.reports; perform private.send_reports();
  update private.reports set push_attempted_at = now() - interval '9 hours'; perform private.send_reports();
  perform expect('until it arrives', (select count(*) from net.calls where url like '%ntfy.sh%') || '/' || (select count(*) from private.reports where pushed_at is not null), '2/1');
  perform expect('it goes to the head account', message_settings() -> 'to', '["a@test.dev"]'::jsonb);
  perform expect('a wrong link does nothing', turn_xp_on('nope') ->> 'state', 'unknown');
  perform set_config('test.token', v -> 0 ->> 'token', false);
end $$;
set role anon;
do $$ begin
  perform expect('the button works without logging in', turn_xp_on(current_setting('test.token')), '{"state": "done", "name": "Bo Cheater", "owed": 200}'::jsonb);
  perform expect('and says so when it was already used', turn_xp_on(current_setting('test.token')) ->> 'state', 'already');
end $$;
reset role;
select public.as_user('b');
do $$ begin
  perform expect('XP works again, what was taken stays gone', coalesce(st('xp_blocked_at'), 'open ') || st('xp') || finish('Wash the car', '1 day') || st('xp'), 'open 85fine110');
  perform expect('the strikes start again', jsonb_array_length(open_day('UTC') -> 'strikes'), 0);
  update tasks set status = 'in_progress' where title = 'Vacuum'; update tasks set status = 'completed' where title = 'Vacuum';
  perform expect('finishing a blocked task again gives nothing', st('xp'), '110');
  perform expect('the old button does not open a new block', (select count(*) from (select finish('qwerqwer', '1 day'), finish('asdasd', '1 day'), finish('fghfgh', '1 day')) x), 1::bigint);
  perform turn_xp_on(current_setting('test.token'));
  perform expect('it stays blocked', st('xp_blocked_at') is not null, true);
end $$;

-- Tricks that are only seen later: what they earned is taken back
select public.as_user('d');
select public.st('xp') is not null as ready \gset
do $$ begin
  for i in 1..4 loop perform finish((array['Sort socks','Dust shelf','Wipe sink','Fill bottle'])[i], '20 minutes'); end loop;
  perform expect('four quick ones earn', st('xp'), '100');
  perform expect('the fifth is a rush', finish('Feed cat', '20 minutes'), 'rush');
  perform finish('Lock door', '20 minutes');
  perform expect('two strikes so far', st('xp') || jsonb_array_length(open_day('UTC') -> 'strikes'), '1002');
  perform finish('Open door', '20 minutes');
  perform expect('the third takes back the first four', st('xp') || '/' || (select xp_taken from private.reports where user_id = auth.uid()), '0/100');
end $$;
select public.as_user('a');
do $$ declare v jsonb; begin
  v := head_overview();
  perform expect('the head account sees everybody', jsonb_array_length(v -> 'people') || '/' || jsonb_array_length(v -> 'waiting'), '6/0');
  perform expect('blocked people first', v #>> '{people,0,xp_blocked_at}' is not null, true);
  perform expect('it hears how many wait', st('reports'), '2');
  perform expect('and sees the streak with today in it', (select x ->> 'streak' from jsonb_array_elements(v -> 'people') x where x ->> 'email' = 'd@test.dev'), '1');
  v := head_xp('00000000-0000-0000-0000-00000000000d', 'mistake');
  perform expect('three made-up tasks in a row are fine for the head account', finish('asdf', '0') || finish('asdf', '0') || finish('asdf', '0') || st('xp'), 'finefinefine75');
  perform expect('but it hears what was found', jsonb_array_length(open_day('UTC') -> 'noticed') = 3 and open_day('UTC') -> 'noticed' @> '[{"title": "asdf", "reasons": ["random", "fast", "same"]}]', true);
  perform finish('Paint the fence', '1 day');
  perform expect('a good task is not noticed', jsonb_array_length(open_day('UTC') -> 'noticed'), 3);
  v := head_overview();
  perform expect('and sees it in People', (select jsonb_array_length(x -> 'found') || '/' || (x ->> 'owed') || '/' || (x ->> 'strikes') from jsonb_array_elements(v -> 'people') x where x ->> 'is_head' = 'true'), '3/0/0');
  update tasks set status = 'in_progress' where title = 'asdf' and user_id = auth.uid();
  perform expect('taking them back clears the notes', jsonb_array_length(open_day('UTC') -> 'noticed') || st('xp'), '025');
end $$;
select public.as_user('d');
do $$ begin
  perform expect('a mistake gives everything back', st('xp') || '/' || st('finished') || '/' || coalesce(st('xp_blocked_at'), 'open'), '175/7/open');
end $$;

-- Levels, numbers and many tasks
delete from public.level_builds; update public.progress set level = 1;  -- somebody above reached level 2 fairly
select public.as_user('e');
select public.st('xp') is not null as ready \gset
do $$ declare i int; begin
  for i in 1..4 loop perform finish('Page ' || i, '20 minutes', 'medium'); end loop;
  perform expect('page 5 is one too many', finish('Page 5', '2 hours'), 'numbers');
  delete from strikes where user_id = auth.uid(); perform later('2 days');
  update public.rewards set xp = 100 where user_id = auth.uid();
  perform finish('Write essay', '1 day', 'large'); perform finish('Fix roof', '1 day', 'large');
  perform expect('level 2 with some of it unfair', st('level') || '/' || st('xp') || '/' || st('freezes'), '2/500/3');
  perform expect('and the next level is requested', (select count(*) from level_builds where level = 2), 1::bigint);
  update private.task_log set key = 'x' where key = 'write essay'; -- as if it was the same trick
  insert into strikes (user_id, task_id, title, xp, reasons, related) select auth.uid(), gen_random_uuid(), 'x', 25, '{same}', array(select task_id from rewards where user_id = auth.uid() limit 3) from generate_series(1, 2);
  perform finish('asdasd', '1 day');
  perform expect('a level reached unfairly is taken back', st('level') || '/' || st('freezes'), '1/2');
  perform expect('and not built', (select count(*) from level_builds), 0::bigint);
end $$;
select public.as_user('f');
select public.st('xp') is not null as ready \gset
do $$ begin
  perform expect('30 tasks in a day are fine', array(select distinct finish('Chore ' || chr(64 + n / 5) || chr(65 + n % 5) || ' done', '1 day') from generate_series(5, 34) n), array['fine']);
  perform expect('the 31st is not', finish('Another chore', '1 day'), 'many');
end $$;

-- The head account's other buttons
select public.as_user('a');
do $$ declare v jsonb; begin
  v := head_xp('00000000-0000-0000-0000-00000000000f', 'block');
  perform expect('it can block somebody, without a message to itself', claim_reports() @> '[{"person": "f@test.dev"}]', false);
  v := head_xp('00000000-0000-0000-0000-00000000000f', 'on');
  perform expect('and open it again', (select xp_blocked_at is null from progress where user_id::text like '%f'), true);
  v := head_person(' New@Test.dev ', true);
  perform expect('it can add people', v -> 'waiting', '["new@test.dev"]'::jsonb);
  perform expect('a wrong address is refused', refused('select head_person(''nobody'', true)'), true);
  perform expect('it can send itself a test', head_test_phone(), true);
  v := head_person('new@test.dev', false);
  perform expect('and remove somebody who never came', v -> 'waiting', '[]'::jsonb);
  perform expect('but nobody who has a board', refused('select head_person(''b@test.dev'', false)'), true);
  perform set_goal(9); perform expect('its goal can go down', set_goal(2) ->> 'goal', '2');
end $$;

-- Giving everything back
insert into private.approved_emails values ('g@test.dev'), ('h@test.dev');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000010', 'g@test.dev'), ('00000000-0000-0000-0000-000000000011', 'h@test.dev');
create function public.of(c text, k text) returns text language sql security definer as $$
  select x ->> k from jsonb_array_elements(head_overview() -> 'people') x where x ->> 'email' = c || '@test.dev' $$;
select set_config('request.jwt.sub', '00000000-0000-0000-0000-000000000010', false);
select public.st('xp') is not null as ready \gset
do $$ begin
  update public.quests set done_at = null; delete from public.quests where user_id = auth.uid();
  insert into public.quests (user_id, day, slot, kind, target, xp) values (auth.uid(), private.today('UTC'), 1, 'medium', 3, 30);
  perform finish('Water the plants', '1 day');
  perform finish('gegr', '1 day'); perform finish('Fold towels', '2 minutes', 'large');
  perform expect('two strikes, not blocked', st('xp') || '/' || coalesce(st('xp_blocked_at'), 'open') || '/' || jsonb_array_length(open_day('UTC') -> 'strikes'), '25/open/2');
end $$;
select public.as_user('a');
do $$ declare v jsonb; begin
  perform expect('the head account sees what was found and what it is worth', of('g', 'strikes') || '/' || of('g', 'owed') || '/' || (of('g', 'found')::jsonb @> '[{"title": "gegr", "reasons": ["random"]}, {"title": "Fold towels"}]'), '2/75/true');
  v := head_xp('00000000-0000-0000-0000-000000000010', 'mistake');
  perform expect('it can give that back without a block', of('g', 'xp') || '/' || of('g', 'owed') || '/' || of('g', 'strikes') || '/' || of('g', 'found'), '100/0/0/[]');
end $$;
select set_config('request.jwt.sub', '00000000-0000-0000-0000-000000000010', false);
do $$ declare i uuid; begin
  perform expect('those tasks count for the goal again', st('finished'), '3');
  perform finish('tshea', '1 day'); perform finish('gwa', '1 day'); perform finish('rgea', '1 day');
  perform expect('a first block', st('xp_blocked_at') is not null, true);
  perform finish('Buy bread', '1 day');
  perform turn_xp_on((select token from private.reports where user_id = auth.uid()));
  update private.reports set created_at = created_at - interval '1 minute' where user_id = auth.uid();
  perform finish('esher', '1 day'); perform finish('aer', '1 day');
  select id into i from tasks where title = 'aer'; update tasks set status = 'in_progress' where id = i;
  perform finish('ancjewba', '1 day'); perform finish('ga', '1 day');
  perform expect('a second block', st('xp') || '/' || (select count(*) from private.reports where user_id = auth.uid()), '100/2');
  perform expect('an old message does not decide about the new block', give_xp_back((select token from private.reports where user_id = auth.uid() order by created_at limit 1)) ->> 'state', 'unknown');
  delete from tasks where title = 'rgea';
end $$;
do $$ declare k text := (select token from private.reports where user_id = auth.uid() order by created_at desc limit 1); r jsonb; begin
  r := turn_xp_on(k);
  perform expect('the button in the message says how much could come back', (r ->> 'state') || '/' || (r ->> 'owed'), 'done/175');
  perform expect('its page gives back everything, from every block', give_xp_back(k), '{"state": "back", "name": "g", "xp": 205}'::jsonb);  -- and the quest of 30
  perform expect('once', give_xp_back(k) ->> 'xp', '0');
  perform expect('the score, the goal, no strikes, not blocked', st('xp') || '/' || st('finished') || '/' || (open_day('UTC') ->> 'strikes') || '/' || coalesce(st('xp_blocked_at'), 'open'), '305/10/[]/open');
  update tasks set status = 'in_progress' where title = 'Buy bread'; update tasks set status = 'completed' where title = 'Buy bread';
  perform expect('a task that was finished while blocked counts normally again', st('xp'), '305');
end $$;

-- XP that was blocked by hand comes back too, and a level with it
select set_config('request.jwt.sub', '00000000-0000-0000-0000-000000000011', false);
select public.st('xp') is not null as ready \gset
select public.as_user('a');
select jsonb_typeof(public.head_xp('00000000-0000-0000-0000-000000000011', 'block')) as blocked \gset
select set_config('request.jwt.sub', '00000000-0000-0000-0000-000000000011', false);
do $$ begin
  perform finish('Trim the hedge', '1 day', 'large'); perform finish('tshea', '1 day', 'large'); perform later('3 days');
  update rewards set day = day - 3 where user_id = auth.uid(); update days set day = day - 3 where user_id = auth.uid() and day = private.today('UTC') and finished = 1;
  perform expect('nothing while blocked by hand', st('xp'), '0');
end $$;
select public.as_user('a');
do $$ declare v jsonb; begin
  perform expect('it all waits', of('h', 'owed'), '100');
  v := head_xp('00000000-0000-0000-0000-000000000011', 'mistake');
  perform expect('and comes back', of('h', 'xp') || '/' || of('h', 'owed') || '/' || coalesce(of('h', 'xp_blocked_at'), 'open'), '100/0/open');
  perform expect('for the day it was done', (select finished from days where user_id::text like '%011' and day = private.today('UTC') - 3), 2);
  v := head_xp('00000000-0000-0000-0000-000000000011', 'mistake');
  perform expect('pressing it again does nothing', of('h', 'xp'), '100');
end $$;
