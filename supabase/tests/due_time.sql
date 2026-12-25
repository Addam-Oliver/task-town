-- Checks due times on an EMPTY, THROWAWAY database. Never run it on the real project.
do $$ begin
  if (select count(*) from auth.users) > 0 then raise exception 'This database has users. Stopping.'; end if;
end $$;
-- Quests give extra XP. They have their own tests (quests.sql), so there are none here.
create or replace function private.give_quests(who uuid) returns void language sql as $$ $$;
insert into private.approved_emails values ('a@test.dev');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.dev');
-- These tests finish many tasks at once. Fair play has its own tests (fair_play.sql), so it is off here.
create or replace function private.suspicions(t public.tasks, tz text) returns table (reason text, related uuid[])
language sql stable as $$ select null::text, null::uuid[] where false $$;
create function public.expect(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, expected %', what, got, want; end if;
  raise notice 'PASS %', what;
end $$;
select set_config('request.jwt.sub', '00000000-0000-0000-0000-00000000000a', false); set role authenticated;

insert into tasks (title, due_date) values ('day only', '2026-12-24');
select expect('a date works without a time', (select due_time is null and due_date = '2026-12-24' from tasks), true);
update tasks set due_time = '15:00';
select expect('a time can be added', (select due_time from tasks), '15:00'::time);
update tasks set due_date = '2026-12-25';
select expect('another date keeps the time', (select due_time from tasks), '15:00'::time);
update tasks set status = 'completed';
select expect('finishing keeps both and still records when', (select due_time = '15:00' and completed_at is not null from tasks), true);
update tasks set status = 'in_progress';
select expect('moving it back still clears when it was finished', (select completed_at is null from tasks), true);
update tasks set due_date = null;
select expect('removing the date removes the time', (select due_time is null from tasks), true);
insert into tasks (title, due_time) values ('time only', '09:00');
select expect('a time without a date is not kept', (select due_time is null from tasks where title = 'time only'), true);
reset role;
