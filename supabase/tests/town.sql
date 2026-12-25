-- Checks the town rules on an EMPTY, THROWAWAY database. Never run it on the real project.
do $$ begin
  if (select count(*) from auth.users) > 0 then raise exception 'This database has users. Stopping.'; end if;
end $$;
-- Quests give extra XP. They have their own tests (quests.sql), so there are none here.
create or replace function private.give_quests(who uuid) returns void language sql as $$ $$;
insert into private.approved_emails values ('a@test.dev'), ('b@test.dev');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.dev'), ('00000000-0000-0000-0000-00000000000b', 'b@test.dev');
-- These tests finish many tasks at once. Fair play has its own tests (fair_play.sql), so it is off here.
create or replace function private.suspicions(t public.tasks, tz text) returns table (reason text, related uuid[])
language sql stable as $$ select null::text, null::uuid[] where false $$;
create function public.expect(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, expected %', what, got, want; end if;
  raise notice 'PASS %', what;
end $$;
create function public.as_user(c text) returns void language sql as $$
  select set_config('request.jwt.sub', '00000000-0000-0000-0000-00000000000' || c, false) $$;
create function public.refused(command text) returns boolean language plpgsql as $$
begin execute command; return false; exception when others then return true; end $$;
create function public.place(what text) returns text language sql as $$
  select r.neighborhood || '/' || r.xp from public.rewards r join public.tasks t on t.id = r.task_id where t.title = what $$;

-- Tasks finished before the first visit keep their own date.
insert into public.tasks (user_id, title, size, status, completed_at)
  values ('00000000-0000-0000-0000-00000000000a', 'early', 'small', 'completed', '2026-01-05 10:00Z');
select public.as_user('a'); set role authenticated;
select open_day('UTC');
select expect('an older finished task has a building', place('early'), '1/10');
select expect('with the date it was finished', (select placed_at from rewards), '2026-01-05 10:00Z'::timestamptz);

insert into tasks (title, size) values ('house', 'medium');
select expect('no building before the task is finished', place('house'), null);
update tasks set status = 'completed' where title = 'house';
select expect('a finished task gets a building', place('house'), '1/25');
reset role; update rewards set placed_at = '2026-02-01Z' where xp = 25; set role authenticated;
update tasks set size = 'large' where title = 'house';
select expect('another size changes the building', place('house'), '1/50');
select expect('but not its place', (select placed_at from rewards where xp = 50), '2026-02-01Z'::timestamptz);
update tasks set status = 'in_progress' where title = 'house';
select expect('undoing takes the building away', place('house'), null);
update tasks set status = 'completed' where title = 'house';
delete from tasks where title = 'house';
select expect('a deleted task keeps its building', (select count(*) from rewards where xp = 50), 1::bigint);

insert into tasks (title, size, status) select 'x' || n, 'large', 'completed' from generate_series(1, 9) n;
insert into tasks (title, status) values ('while waiting', 'completed');
select expect('level 2 is reached', (open_day('UTC') ->> 'level'), '2');
select expect('until you unlock it, the old neighborhood grows', place('while waiting'), '1/25');
select use_level(2);
insert into tasks (title, status) values ('after', 'completed');
select expect('then the new one', place('after'), '2/25');
select use_level(1);
insert into tasks (title, status) values ('back', 'completed');
select expect('also when you look at the old level', place('back'), '2/25');
update tasks set size = 'small' where title = 'x1';
select expect('an old building never moves to another neighborhood', place('x1'), '1/10');

select expect('the week starts on Sunday', (open_day('UTC') ->> 'week_start'), '0');
select expect('or on Monday', (set_week_start(1) ->> 'week_start'), '1');
select expect('and on no other day', refused('select set_week_start(3)'), true);
select expect('the town cannot be changed directly', refused('update rewards set neighborhood = 5'), true);
select expect('nor filled directly', refused('insert into rewards (user_id, task_id, xp, day) values (auth.uid(), gen_random_uuid(), 50, current_date)'), true);
select as_user('b');
select expect('nobody else sees your town', (select count(*) from rewards), 0::bigint);
reset role;
