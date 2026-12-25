-- Checks the motivation rules on an EMPTY, THROWAWAY database. Never run it on the real project.
-- It replaces private.today with a clock the test can move.
do $$ begin
  if (select count(*) from auth.users) > 0 then raise exception 'This database has users. Stopping.'; end if;
end $$;
create table public.clock (day date); insert into public.clock values ('2027-01-04');
grant select on public.clock to authenticated;
create or replace function private.today(tz text) returns date
  language sql stable set search_path = '' as $$ select day from public.clock $$;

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
create function public.st(k text) returns text language sql as $$ select public.open_day('America/New_York') ->> k $$;
-- finishes n new tasks
create function public.done(n int, s text default 'medium') returns void language sql as $$
  insert into public.tasks (user_id, title, size, status) select auth.uid(), 't', s, 'completed' from generate_series(1, n) $$;
create function public.next_day(n int default 1) returns void language sql security definer as $$
  update public.clock set day = day + n $$;

select public.as_user('a');
insert into public.tasks (id, user_id, title, size, status) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'before', 'small', 'completed');
set role authenticated;
do $$
declare a uuid := '10000000-0000-0000-0000-0000000000a1'; b uuid := '10000000-0000-0000-0000-0000000000a2'; j jsonb; failed boolean;
begin
  perform expect('a task finished before this update still earns XP', st('xp'), '10');
  perform expect('start with 2 freezes', st('freezes'), '2');
  delete from tasks where id = '10000000-0000-0000-0000-000000000001';
  perform expect('deleting a finished task keeps its XP', st('xp'), '10');

  insert into tasks (id, title, size) values (a, 'A', 'small'), (b, 'B', 'large');
  perform expect('unfinished tasks earn nothing', st('xp'), '10');
  update tasks set status = 'completed' where id = a; perform expect('small +10', st('xp'), '20');
  update tasks set status = 'completed' where id = b; perform expect('large +50', st('xp'), '70');
  update tasks set status = 'needs_approval' where id = b; perform expect('undo -50', st('xp'), '20');
  update tasks set status = 'completed' where id = b; perform expect('again +50, once', st('xp'), '70');
  update tasks set title = 'B2', position = 5 where id = b; perform expect('editing earns nothing', st('xp'), '70');
  update tasks set size = 'medium' where id = b; perform expect('new size, new XP', st('xp'), '45');
  delete from tasks where id = b;
  insert into tasks (id, title, size, status) values (b, 'B', 'medium', 'completed');
  perform expect('delete and undo does not pay twice', st('xp'), '45');

  perform expect('no goal chosen', st('goal'), null::text);
  perform expect('goal 1 is assumed, streak 1 today', st('streak'), '1');
  j := set_goal(5); perform expect('raised goal not reached yet', j ->> 'streak', '0');
  begin perform set_goal(2); failed := false; exception when others then failed := true; end;
  perform expect('goal cannot go down after a finished task', failed, true);
  begin perform set_goal(0); failed := false; exception when others then failed := true; end;
  perform expect('goal 0 refused', failed, true);
  perform done(5 - st('finished')::int); perform expect('goal 5 reached', st('streak'), '1');
end $$;

select public.next_day();
do $$
begin
  perform expect('streak carries over, new day', st('streak') || '/' || st('finished'), '1/0');
  perform set_goal(4); perform set_goal(2);
  perform expect('goal free to change before the first task', st('goal'), '2');
  perform done(1); perform expect('1 of 2 is not enough', st('streak'), '1');
  perform done(1); perform expect('2 of 2', st('streak'), '2');
end $$;
select public.next_day(3);
do $$
begin
  perform expect('2 missed days keep the streak', st('streak') || '/' || st('freezes'), '2/0');
  perform expect('and are reported', st('frozen_unseen') || '/' || st('lost_unseen'), '2/0');
  perform seen_news(); perform expect('reported once', st('frozen_unseen'), '0');
end $$;
select public.next_day();
do $$
begin
  perform expect('a third resets it and gives 2 freezes', st('streak') || '/' || st('freezes'), '0/2');
  perform expect('the lost streak is reported', st('lost_unseen'), '2');
  perform seen_news();
end $$;
select public.next_day(40);
do $$
begin
  perform expect('freezes are not used at streak 0', st('freezes') || '/' || st('lost_unseen'), '2/0');
  perform done((500 - st('xp')::int + 24) / 25);
  perform expect('level 2 at 500 XP gives a freeze', st('level') || '/' || st('freezes'), '2/3');
  delete from tasks where status = 'not_started';
  update tasks set status = 'in_progress' where id in (select id from tasks where status = 'completed' limit 3);
  perform expect('undo never loses a level', st('level') || '/' || (st('xp')::int < 500), '2/true');
  update tasks set status = 'completed' where status = 'in_progress';
  perform expect('nor gives the freeze again', st('level') || '/' || st('freezes'), '2/3');
  perform done(17, 'large'); perform expect('level 3', st('level') || '/' || st('freezes'), '3/4');
  perform done(24, 'large'); perform expect('level 4', st('level') || '/' || st('freezes'), '4/5');
  perform done(30, 'large'); perform expect('no sixth freeze', st('level') || '/' || st('freezes'), '5/5');
end $$;
select public.next_day();
do $$
begin
  perform done(1);
  perform expect('a task finished after midnight counts for the new day', st('finished') || '/' || st('streak'), '1/2');
end $$;

-- Nobody can write their own score, or see someone else's.
do $$
declare failed boolean;
begin
  begin update progress set xp = 9999; failed := false; exception when insufficient_privilege then failed := true; end;
  perform expect('XP cannot be edited directly', failed, true);
  begin insert into rewards values (auth.uid(), gen_random_uuid(), 50, '2027-01-01'); failed := false; exception when insufficient_privilege then failed := true; end;
  perform expect('rewards cannot be edited directly', failed, true);
  begin perform private.recount(auth.uid()); failed := false; exception when insufficient_privilege then failed := true; end;
  perform expect('internal functions are closed', failed, true);
  begin perform set_time_zone('Mars/Base'); failed := false; exception when others then failed := true; end;
  perform expect('unknown time zone refused', failed, true);
  perform expect('time zone changes', set_time_zone('Asia/Jerusalem') ->> 'time_zone', 'Asia/Jerusalem');
end $$;
select public.as_user('b');
do $$
begin
  perform expect('second account starts fresh', st('xp') || '/' || st('level') || '/' || st('freezes'), '0/1/2');
  perform expect('and sees only its own rows', (select count(*) from progress) || '/' || (select count(*) from rewards), '1/0');
end $$;
reset role; set role anon;
do $$
declare failed boolean;
begin
  begin perform public.open_day('UTC'); failed := false; exception when insufficient_privilege then failed := true; end;
  if not failed then raise exception 'FAIL anon can call open_day'; end if;
  raise notice 'PASS logged-out visitors are refused';
end $$;
reset role;
delete from auth.users;
select public.expect('deleting an account removes everything', (select count(*) from public.progress) + (select count(*) from public.days) + (select count(*) from public.rewards) + (select count(*) from public.tasks), 0::bigint);
