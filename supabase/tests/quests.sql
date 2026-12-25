-- Checks quests, badges, the focus timer, the progress page and the leaderboard on an EMPTY, THROWAWAY
-- database. Never run it on the real project.
do $$ begin
  if (select count(*) from auth.users) > 0 then raise exception 'This database has users. Stopping.'; end if;
end $$;
create table public.clock (day date); insert into public.clock values ('2027-01-06');  -- a Wednesday
grant select on public.clock to authenticated;
create or replace function private.today(tz text) returns date
  language sql stable set search_path = '' as $$ select day from public.clock $$;
insert into private.approved_emails values ('a@test.dev'), ('b@test.dev'), ('c@test.dev');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.dev', '{"full_name": "Ann Lee Stone"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.dev', '{"full_name": "Bo"}'), ('00000000-0000-0000-0000-00000000000c', 'c@test.dev', '{}');
insert into private.head_accounts values ('00000000-0000-0000-0000-00000000000a');  -- never judged, so tasks can be finished at once

create function public.expect(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, expected %', what, got, want; end if;
  raise notice 'PASS %', what;
end $$;
create function public.as_user(c text) returns void language sql as $$
  select set_config('request.jwt.sub', '00000000-0000-0000-0000-00000000000' || c, false) $$;
create function public.st(k text) returns text language sql as $$ select public.open_day('UTC') ->> k $$;
create function public.finish(s text default 'medium', title text default 'Real work') returns uuid language sql as $$
  insert into public.tasks (user_id, title, size, status) values (auth.uid(), title, s, 'completed') returning id $$;
create function public.next_day(n int default 1) returns void language sql security definer as $$ update public.clock set day = day + n $$;
-- today's quests become these
create function public.quests(k1 text, t1 int, k2 text, t2 int, k3 text, t3 int) returns void language sql security definer as $$
  delete from public.quests where user_id = auth.uid() and day = (select day from public.clock);
  insert into public.quests select auth.uid(), (select day from public.clock), v.s, v.k, v.t, v.s * 5 from (values (1, k1, t1), (2, k2, t2), (3, k3, t3)) v(s, k, t) $$;
create function public.quest(n int) returns text language sql as $$
  select (q ->> 'have') || '/' || (q ->> 'target') || case when (q ->> 'done')::boolean then ' done' else '' end
  from (select public.open_day('UTC') -> 'quests' -> (n - 1) as q) x $$;
create function public.refused(sql text) returns boolean language plpgsql as $$
begin execute sql; return false; exception when others then return true; end $$;

do $$
declare v jsonb; id1 uuid; id2 uuid; f uuid; kinds text[]; n int;
begin
  -- Which quests are given
  perform as_user('a');
  v := open_day('UTC') -> 'quests';
  perform expect('three quests a day', jsonb_array_length(v), 3);
  perform expect('easy, middle and hard', (v #>> '{0,xp}') || (v #>> '{1,xp}') || (v #>> '{2,xp}'), '51015');
  perform expect('the same all day', open_day('UTC') -> 'quests', v);
  kinds := '{}'; n := 0;
  for i in 1..60 loop
    perform next_day(); v := open_day('UTC') -> 'quests';
    select kinds || array_agg(q ->> 'kind'), n + (count(*) - count(distinct q ->> 'kind')) into kinds, n from jsonb_array_elements(v) q;
  end loop;
  perform expect('never the same one twice in a day', n, 0);
  perform expect('no impossible ones on an empty board', kinds && array['due', 'late', 'steps', 'old'], false);
  perform expect('they change from day to day', (select count(distinct k) from unnest(kinds) k) >= 6, true);
  perform expect('not the same easy one two days in a row', (select count(*) from public.quests a join public.quests b on b.user_id = a.user_id and b.slot = a.slot and b.day = a.day + 1 and b.kind = a.kind), 0::bigint);
  insert into public.tasks (user_id, title, due_date, checklist) values (auth.uid(), 'Has a day', (select day - 1 from public.clock), '[{"id":"1","text":"x","done":false},{"id":"2","text":"y","done":false}]');
  kinds := '{}';
  for i in 1..40 loop
    perform next_day(); select kinds || array_agg(q ->> 'kind') into kinds from jsonb_array_elements(open_day('UTC') -> 'quests') q;
  end loop;
  perform expect('a late task and a checklist bring their quests', kinds @> array['late', 'steps'], true);
  delete from public.tasks; perform next_day();

  -- Finishing them
  perform quests('small', 2, 'tasks', 3, 'large', 1);
  n := st('xp')::int;
  id1 := finish('small');
  perform expect('a small task counts', quest(1) || ', ' || quest(2) || ', ' || quest(3), '1/2, 1/3, 0/1');
  perform expect('no bonus yet', st('xp')::int - n, 10);
  id2 := finish('small');
  perform expect('a quest is done', quest(1), '2/2 done');
  perform expect('and gives its bonus once', st('xp')::int - n, 25);
  update public.tasks set status = 'in_progress' where id = id2;
  perform expect('undo takes the bonus back', quest(1) || ' ' || (st('xp')::int - n), '1/2 10');
  update public.tasks set status = 'completed' where id = id2;
  perform expect('doing it again gives it back', quest(1) || ' ' || (st('xp')::int - n), '2/2 done 25');
  update public.tasks set size = 'large' where id = id2;
  perform expect('another size counts as what it is', quest(1) || ', ' || quest(3) || ' ' || (st('xp')::int - n), '1/2, 1/1 done 75');
  update public.tasks set size = 'small' where id = id2;
  perform finish('medium'); perform finish('large');
  perform expect('all three', quest(1) || ', ' || quest(2) || ', ' || quest(3) || ' ' || (st('xp')::int - n), '2/2 done, 3/3 done, 1/1 done 125');
  delete from public.tasks where id = id1;
  perform finish('medium');
  perform expect('a deleted task still counted', quest(1), '2/2 done');
  perform next_day();
  perform quests('tasks', 1, 'small', 5, 'large', 5);
  update public.tasks set status = 'not_started' where id = id2; update public.tasks set status = 'completed' where id = id2;
  perform expect('moving an old task back and forth finishes no quest', quest(1), '0/1');

  -- Special quests
  perform quests('due', 1, 'late', 1, 'approved', 1);
  insert into public.tasks (user_id, title, due_date, status) values (auth.uid(), 'In time', (select day from public.clock), 'completed');
  perform expect('by its due date', quest(1) || ' ' || quest(2) || ' ' || quest(3), '1/1 done 0/1 0/1');
  insert into public.tasks (user_id, title, due_date, status) values (auth.uid(), 'Too late', (select day - 2 from public.clock), 'needs_approval') returning id into f;
  update public.tasks set status = 'completed' where id = f;
  perform expect('a late one, through Needs approval', quest(2) || ' ' || quest(3), '1/1 done 1/1 done');
  perform next_day();
  perform quests('steps', 1, 'old', 1, 'noon', 9);
  insert into public.tasks (user_id, title, checklist) values (auth.uid(), 'Steps', '[{"id":"1","text":"x","done":true},{"id":"2","text":"y","done":false}]') returning id into f;
  update public.tasks set status = 'completed' where id = f;
  perform expect('an open step does not count', quest(1), '0/1');
  insert into public.tasks (user_id, title, checklist) values (auth.uid(), 'Steps 2', '[{"id":"1","text":"x","done":true},{"id":"2","text":"y","done":true}]') returning id into f;
  update private.task_log set made_at = now() - interval '8 days' where task_id = f;
  update public.tasks set status = 'completed' where id = f;
  perform expect('all steps, and it waited a week', quest(1) || ' ' || quest(2), '1/1 done 1/1 done');
  perform expect('before noon follows the clock', left(quest(3), 1), case when extract(hour from now() at time zone 'UTC') < 12 then '2' else '0' end);

  -- The focus timer
  perform next_day(); perform quests('focus', 25, 'small', 9, 'large', 9);
  insert into public.tasks (user_id, title) values (auth.uid(), 'Write the report') returning id into f;
  v := focus_start(f, 25);
  perform expect('a round runs', (v #>> '{focus,task_id}')::uuid, f);
  perform expect('for 25 minutes', v #>> '{focus,left}', '1500');
  v := focus_stop();
  perform expect('stopped at once: nothing happened', (v ->> 'focus' is null) and (select count(*) from public.focus) = 0, true);
  perform focus_start(f, 25); update public.focus set started_at = now() - interval '10 minutes';
  perform expect('the time left does not need the clock of the device', open_day('UTC') #>> '{focus,left}', '900');
  v := focus_stop();
  perform expect('stopped early keeps the time', (select focus_seconds from public.tasks where id = f), 600);
  perform expect('and counts for the quest', quest(1), '10/25');
  perform focus_start(f, 15); update public.focus set started_at = now() - interval '897 seconds' where ended_at is null;
  perform focus_stop();
  perform expect('a device may be a little fast', (select focus_seconds from public.tasks where id = f), 1500);
  perform expect('the quest is done', quest(1), '25/25 done');
  perform focus_start(f, 25); update public.focus set started_at = now() - interval '3 hours' where ended_at is null;
  v := open_day('UTC');
  perform expect('a forgotten round ends by itself, with its own length', (v ->> 'focus' is null) and (select focus_seconds from public.tasks where id = f) = 3000, true);
  perform focus_start(f, 50); update public.focus set started_at = now() - interval '20 minutes' where ended_at is null;
  update public.tasks set status = 'completed' where id = f;
  perform expect('finishing the task ends the round', (open_day('UTC') ->> 'focus' is null) and (select focus_seconds from public.tasks where id = f) = 4200, true);
  perform expect('a finished task cannot start', refused(format('select focus_start(%L, 25)', f)), true);
  perform expect('nor a strange length', refused(format('select focus_start(%L, 500)', f)), true);
  insert into public.tasks (user_id, title) values (auth.uid(), 'One') returning id into id1;
  insert into public.tasks (user_id, title) values (auth.uid(), 'Two') returning id into id2;
  perform focus_start(id1, 25); update public.focus set started_at = now() - interval '5 minutes' where ended_at is null;
  v := focus_start(id2, 25);
  perform expect('another task takes over', (v #>> '{focus,task_id}')::uuid = id2 and (select focus_seconds from public.tasks where id = id1) = 300, true);
  delete from public.tasks where id = id2;
  perform expect('deleting the task ends the round', open_day('UTC') ->> 'focus', null::text);

  -- Badges
  v := open_day('UTC') -> 'badges';
  perform expect('badges for tasks, days, rescue and quests', v @> '["tasks-1", "tasks-10", "day-5", "sweep-1", "focus-60"]', true);
  perform expect('not the ones still ahead', v @> '["tasks-50"]' or v @> '["rescue-5"]', false);
  delete from public.rewards where user_id = auth.uid(); perform finish();
  perform expect('a badge stays', open_day('UTC') -> 'badges' @> '["tasks-10"]', true);
  perform as_user('b'); perform st('xp');
  -- 4 reached days, one missed with a freeze, then 3 more: a streak of 7
  insert into public.days (user_id, day, goal, finished, result) select auth.uid(), (select day from public.clock) - 9 + i, 1, 1, case when i = 4 then 'frozen' else 'reached' end from generate_series(0, 7) i;
  insert into public.days (user_id, day, finished, result) values (auth.uid(), (select day from public.clock) - 1, 0, 'missed') on conflict (user_id, day) do update set result = 'missed';
  perform expect('the best streak goes through freezes and ends at a missed day', my_progress() #>> '{counts,streak}', '7');

  -- The tracker guards quests too: b is judged
  perform quests('tasks', 1, 'small', 9, 'large', 9);
  perform finish('medium', 'sdfsdf');
  perform expect('a strike finishes no quest', quest(1) || ' ' || st('xp'), '0/1 0');
  perform finish('medium', 'asdasd'); perform finish('medium', 'qweqwe');
  perform expect('blocked', st('xp_blocked_at') is not null, true);
  insert into public.tasks (user_id, title) values (auth.uid(), 'Clean the garage') returning id into f;
  update private.task_log set made_at = now() - interval '2 hours' where task_id = f;
  update public.tasks set status = 'completed' where id = f;
  perform expect('nothing while XP is blocked', quest(1) || ' ' || st('xp'), '0/1 0');
  perform expect('and no badge for it', (open_day('UTC') -> 'badges')::text, '["streak-3", "streak-7"]');
  perform as_user('a'); perform head_xp('00000000-0000-0000-0000-00000000000b', 'mistake'); perform as_user('b');
  perform expect('a mistake gives the quest back too', quest(1) || ' ' || st('xp'), '1/1 done 105');

  -- XP taken back also takes today's quest back
  perform next_day(); perform quests('tasks', 2, 'small', 9, 'large', 9);
  for i in 1..2 loop
    insert into public.tasks (user_id, title) values (auth.uid(), 'Honest ' || case i when 1 then 'one' else 'two' end) returning id into f;
    update private.task_log set made_at = now() - interval '2 hours' where task_id = f;
    update public.tasks set status = 'completed' where id = f;
  end loop;
  perform expect('two real tasks', quest(1) || ' ' || st('xp'), '2/2 done 160');
  update public.rewards set xp = 0, withheld = xp where task_id = f; perform private.check_quests(auth.uid(), true); perform private.recount(auth.uid());
  perform expect('taken back', quest(1) || ' ' || st('xp'), '1/2 130');

  -- The progress page and the leaderboard
  v := my_progress();
  perform expect('XP by day', v -> 'xp' ->> (select day::text from public.clock), '25');
  perform expect('days', jsonb_array_length(v -> 'days') >= 10, true);
  v := leaderboard();
  perform expect('everybody with a board, best first', jsonb_array_length(v -> 'people') = 2 and (v #>> '{people,0,xp}')::int >= (v #>> '{people,1,xp}')::int, true);
  perform expect('short names, no email', v::text like '%"Ann S."%' and v::text like '%"Bo"%' and v::text not like '%test.dev%', true);
  perform expect('no task titles', v::text ~* '(garage|honest|report)', false);
  perform expect('it knows who I am', (select count(*) from jsonb_array_elements(v -> 'people') x where (x ->> 'me')::boolean and x ->> 'name' = 'Bo'), 1::bigint);
  perform expect('the week starts on Sunday', extract(dow from (v ->> 'from')::date), 0::numeric);
  perform show_me(false);
  perform expect('I still see myself', jsonb_array_length(leaderboard() -> 'people'), 2);
  perform as_user('a');
  perform expect('others do not', jsonb_array_length(leaderboard() -> 'people'), 1);
  perform as_user('b'); perform show_me(true); perform as_user('c'); perform st('xp');
  perform expect('without a name, still no email', (select count(*) from jsonb_array_elements(leaderboard() -> 'people') x where x ->> 'name' = 'Somebody'), 1::bigint);
  perform as_user('a'); perform set_week_start(1);
  perform as_user('b');
  perform expect('the week of the head account counts for all', extract(dow from (leaderboard() ->> 'from')::date), 1::numeric);
  perform next_day(7);
  v := leaderboard();
  perform expect('a new week starts at zero', (select sum((x ->> 'xp')::int) from jsonb_array_elements(v -> 'people') x), 0::bigint);
  perform expect('and tells who won', (v #>> '{last,xp}')::int > 0, true);

  -- Deleting an account must work with a round running
  perform as_user('a'); insert into public.tasks (user_id, title) values (auth.uid(), 'Running') returning id into f; perform focus_start(f, 25);
end $$;
delete from auth.users where email = 'a@test.dev';
select expect('an account can be deleted while a round runs', (select count(*) from public.focus where user_id = '00000000-0000-0000-0000-00000000000a'), 0::bigint);

-- As a browser: only your own rows, and no changes
set role authenticated;
select as_user('c');
select expect('no quests of others', (select count(*) from public.quests where user_id <> auth.uid()), 0::bigint);
select expect('nobody writes quests, badges or rounds', refused('insert into public.badges values (auth.uid(), ''tasks-1000'')')
  and refused('update public.quests set done_at = now()') and refused('insert into public.focus (user_id, task_id, minutes) values (auth.uid(), gen_random_uuid(), 25)')
  and refused('select private.total_xp(auth.uid())'), true);
insert into public.tasks (title) values ('Mine');
select expect('a browser can start and stop', (select focus_start((select id from public.tasks where title = 'Mine'), 25) #>> '{focus,minutes}') || coalesce(focus_stop() ->> 'focus', ' off'), '25 off');
reset role; set role anon;
select expect('strangers see nothing', refused('select public.leaderboard()') and refused('select public.my_progress()') and refused('select * from public.quests'), true);
