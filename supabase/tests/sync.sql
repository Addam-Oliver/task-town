-- Checks instant syncing on an EMPTY, THROWAWAY database. Never run it on the real project.
-- Outside Supabase, first create a stand-in for realtime.messages, realtime.send and realtime.topic.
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
-- What was sent since the last look, for example "a board, a score".
create function public.heard() returns text language sql security definer as $$
  with gone as (delete from realtime.messages returning topic, payload, private, event)
  select coalesce(string_agg(right(topic, 1) || ' ' || (payload ->> 'part'), ', ' order by topic, payload ->> 'part'), '')
  from gone where private and event = 'changed' $$;

select public.as_user('a'); set role authenticated;
select open_day('UTC'); select heard();

select open_day('UTC');
select expect('opening the app again stays silent, so two screens cannot wake each other', heard(), '');
insert into tasks (id, title) values ('10000000-0000-0000-0000-000000000001', 'secret title');
select expect('a new task', heard(), 'a board');
update tasks set notes = 'secret note';
select expect('an edited task', heard(), 'a board');
update tasks set status = 'completed';
select expect('a finished task also changes the score', heard(), 'a board, a score');
select set_goal(5);
select expect('a new goal', heard(), 'a score');
select use_level(1);
select expect('choosing the same level again stays silent', heard(), '');
insert into categories (id, name, color) values ('20000000-0000-0000-0000-000000000001', 'Work', '#112233');
select expect('a new category', heard(), 'a board');
insert into tasks (title, category_id) select 't' || n, '20000000-0000-0000-0000-000000000001' from generate_series(1, 50) n;
select expect('fifty tasks in one go send one message', heard(), 'a board');
delete from categories;
select expect('deleting a category that has tasks sends one message', heard(), 'a board');
delete from tasks where title = 't1';
select expect('a deleted task', heard(), 'a board');

insert into tasks (title) values ('secret title');
reset role;
select expect('no task text is ever sent', (select count(*) from realtime.messages where to_jsonb(messages)::text like '%secret%'), 0::bigint);
set role authenticated;
select set_config('realtime.topic', 'user:00000000-0000-0000-0000-00000000000a', false);
select expect('you may listen to your own channel', (select count(*) > 0 from realtime.messages), true);
select as_user('b');
select expect('nobody else may', (select count(*) from realtime.messages), 0::bigint);
do $$ begin
  insert into realtime.messages (topic, extension, payload, event, private)
    values ('user:00000000-0000-0000-0000-00000000000b', 'broadcast', '{}', 'changed', true);
  raise exception 'FAIL a browser could send a message';
exception when insufficient_privilege then raise notice 'PASS the browser cannot send messages'; end $$;

reset role;
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void
  language plpgsql as $$ begin raise exception 'realtime is down'; end $$;
select as_user('a'); set role authenticated;
insert into tasks (title, status) values ('saved anyway', 'completed');
select expect('tasks are saved even when syncing is broken', (select count(*) from tasks where title = 'saved anyway'), 1::bigint);
reset role;
