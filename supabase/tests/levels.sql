-- Checks the level rules on an EMPTY, THROWAWAY database. Never run it on the real project.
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
create function public.st(k text) returns text language sql as $$ select public.open_day('UTC') ->> k $$;
create function public.done(n int) returns void language sql as $$
  insert into public.tasks (user_id, title, size, status) select auth.uid(), 't', 'large', 'completed' from generate_series(1, n) $$;
create function public.refused(command text) returns boolean language plpgsql as $$
begin execute command; return false; exception when others then return true; end $$;

select public.as_user('a'); set role authenticated;
do $$ begin
  perform st('xp'); perform done(9);
  perform expect('nothing is requested before the level is reached', st('level') || '/' || st('unlocked'), '1/1');
  perform expect('a level cannot be opened early', refused('select use_level(2)'), true);
end $$;
reset role; select public.expect('no build yet', public.claim_build(), null::int); set role authenticated;
do $$ begin perform done(1); perform expect('level 2 reached', st('level'), '2'); end $$;
select public.as_user('b');
do $$ begin perform st('xp'); perform done(30); perform expect('second account reaches 2 and 3', st('level'), '3'); end $$;
reset role;
select public.expect('one request per level, for all accounts', (select string_agg(level::text, ',' order by level) from public.level_builds), '2,3');
set role service_role;
select public.expect('level 2 is handed out', public.claim_build(), 2);
select public.expect('once, and level 3 waits', public.claim_build(), null::int);
select public.expect('no early retry', public.claim_build(2), null::int);
select public.report_build(2, null, 'HTTP 500');
reset role;
select public.expect('a failed start is not marked as building', (select started_at is null and last_error = 'HTTP 500' from public.level_builds where level = 2), true);
update public.level_builds set attempted_at = now() - interval '2 minutes';
select public.expect('and can start again', public.claim_build(), 2);
select public.report_build(2, 'https://claude.ai/code/x', null);
select public.as_user('a'); set role authenticated;
do $$ begin
  perform expect('the app sees that it is being built', st('build_started_at') is not null, true);
  perform expect('open level 2', use_level(2) ->> 'active', '2');
  perform expect('go back', (use_level(1) ->> 'active') || '/' || st('unlocked'), '1/2');
  perform expect('XP and tasks are unchanged', st('xp') || '/' || (select count(*) from tasks), '500/10');
  perform expect('level 3 is not reached yet', refused('select use_level(3)'), true);
  insert into level_state (level, data) values (2, '{"pet":"cat"}');
  perform expect('levels can keep small things', (select data ->> 'pet' from level_state), 'cat');
  perform expect('builds cannot be started or read by accounts', refused('select claim_build()') and refused('select * from level_builds'), true);
end $$;
select public.as_user('b');
do $$ begin
  perform expect('level state is private', (select count(*) from level_state), 0::bigint);
  perform expect('levels open in order', refused('select use_level(3)'), true);
end $$;
reset role;
select public.expect('level 3 starts now that 2 was opened', public.claim_build(), 3);
update public.level_builds set started_at = now() - interval '25 hours', attempted_at = now() - interval '25 hours';
select public.expect('nothing restarts by itself', public.claim_build(), null::int);
select public.expect('try again works after 24 hours', public.claim_build(3), 3);
update public.level_builds set started_at = null, attempts = 10, attempted_at = now() - interval '10 minutes' where level = 3;
select public.expect('after 10 failed starts it takes a break', public.claim_build(), null::int);
update public.level_builds set attempted_at = now() - interval '61 minutes' where level = 3;
select public.expect('but never gives up for good', public.claim_build(), 3);
