-- Checks repeating tasks and shared checklists on an EMPTY, THROWAWAY database. Never run it on the real project.
do $$ begin
  if (select count(*) from auth.users) > 0 then raise exception 'This database has users. Stopping.'; end if;
end $$;
-- Quests give extra XP. They have their own tests (quests.sql), so there are none here.
create or replace function private.give_quests(who uuid) returns void language sql as $$ $$;
insert into private.approved_emails values ('a@test.dev'), ('b@test.dev');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.dev'), ('00000000-0000-0000-0000-00000000000b', 'b@test.dev');
-- These tests finish many tasks at once. Fair play has its own tests (fair_play.sql), so it is off here.
create or replace function private.suspicions(t public.tasks, tz text) returns table (reason text, related uuid[])
language sql stable as $$ select null::text, null::uuid[] where false $$;
create function public.expect(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, expected %', what, got, want; end if;
  raise notice 'PASS %', what;
end $$;

-- The same examples are in tests/repeat.test.ts. 2026-12-22 is a Tuesday.
select expect('next: ' || rule || ' due ' || due || ' on ' || today, private.next_due(rule, due::date, today::date), want::date) from (values
  ('days:0123456', '2026-12-22', '2026-12-22', '2026-12-23'), ('days:0123456', '2026-12-23', '2026-12-22', '2026-12-24'),
  ('days:0123456', '2026-12-19', '2026-12-22', '2026-12-22'), ('days:2', '2026-12-22', '2026-12-22', '2026-12-29'),
  ('days:2', '2026-12-22', '2026-12-20', '2026-12-29'), ('days:1', '2026-12-07', '2026-12-22', '2026-12-28'),
  ('days:12345', '2026-12-25', '2026-12-25', '2026-12-28'), ('days:06', '2026-12-26', '2026-12-26', '2026-12-27'),
  ('monthly:22', '2026-12-22', '2026-12-22', '2027-01-22'), ('monthly:31', '2027-01-31', '2027-01-31', '2027-02-28'),
  ('monthly:31', '2027-02-28', '2027-02-28', '2027-03-31'), ('monthly:30', '2028-01-30', '2028-01-30', '2028-02-29'),
  ('monthly:5', '2026-09-05', '2026-12-22', '2027-01-05')) v(rule, due, today, want);

select set_config('request.jwt.sub', '00000000-0000-0000-0000-00000000000a', false); set role authenticated;
select open_day('UTC') is not null as opened;

insert into categories (name, color) values ('Home', '#ff7a59');
insert into tasks (title, size, due_date, due_time, repeats, notes, checklist, category_id, position)
  select 'Plants', 'small', current_date, '09:00', 'days:0123456', 'Balcony', '[{"id":"a","text":"Water","done":true},{"id":"b","text":"Turn","done":false}]', id, 500 from categories;
insert into tasks (title, position) values ('Other', 7000);
update tasks set status = 'in_progress' where title = 'Plants';
select expect('moving it around does not repeat it', (select count(*) from tasks where title = 'Plants'), 1::bigint);
update tasks set status = 'completed' where title = 'Plants';
select expect('finishing it adds the next one', (select count(*) from tasks where title = 'Plants' and status = 'not_started'), 1::bigint);
select expect('the next one has everything, with an empty checklist', (select jsonb_build_object('s', n.size, 't', n.due_time, 'r', n.repeats, 'n', n.notes, 'c', n.category_id = p.category_id, 'l', n.checklist, 'done', n.completed_at)
  from tasks n join tasks p on p.id = n.previous_id), '{"s":"small","t":"09:00:00","r":"days:0123456","n":"Balcony","c":true,"done":null,"l":[{"id":"a","text":"Water","done":false},{"id":"b","text":"Turn","done":false}]}'::jsonb);
select expect('it is due tomorrow', (select due_date from tasks where title = 'Plants' and status = 'not_started'), current_date + 1);
select expect('it joins the end of its column', (select position from tasks where title = 'Plants' and status = 'not_started'), 8000::double precision);
select expect('only the finished one gives XP', (select xp from progress), 10);
update tasks set size = 'medium' where title = 'Plants' and status = 'completed';
update tasks set status = 'completed' where title = 'Plants' and status = 'completed';
select expect('saving a finished task again adds nothing', (select count(*) from tasks where title = 'Plants'), 2::bigint);
update tasks set status = 'in_progress' where title = 'Plants' and status = 'completed';
select expect('undo takes the next one away', (select count(*) from tasks where title = 'Plants'), 1::bigint);
update tasks set status = 'completed' where title = 'Plants';
reset role; update tasks set updated_at = updated_at, created_at = created_at - interval '1 minute' where title = 'Plants' and status = 'not_started'; set role authenticated;
update tasks set status = 'in_progress' where title = 'Plants' and status = 'completed';
select expect('but not when you already changed it', (select count(*) from tasks where title = 'Plants'), 2::bigint);
update tasks set status = 'completed' where title = 'Plants' and status = 'in_progress';
select expect('and finishing again does not add a second one', (select count(*) from tasks where title = 'Plants'), 2::bigint);
do $$ declare old tasks; begin
  select * into old from tasks where title = 'Plants' and status = 'completed';
  delete from tasks where title = 'Plants' and status = 'not_started';
  old.completed_at := now() - interval '1 hour';
  delete from tasks where id = old.id; insert into tasks select old.*;
end $$;
select expect('a finished task that is put back does not repeat again', (select count(*) from tasks where title = 'Plants'), 1::bigint);
insert into tasks (title, due_date, repeats, status) values ('Quick', current_date, 'days:0123456', 'completed');
select expect('a new task finished before its first save repeats too', (select count(*) from tasks where title = 'Quick'), 2::bigint);
update tasks set due_date = null where title = 'Quick' and status = 'not_started';
select expect('no date means no repeat', (select repeats is null from tasks where title = 'Quick' and status = 'not_started'), true);
do $$ begin
  begin update tasks set repeats = 'days:' where title = 'Quick' and status = 'completed'; raise exception 'FAIL an empty rule was accepted';
  exception when check_violation then raise notice 'PASS an empty rule is refused'; end;
  begin update tasks set repeats = 'monthly:32' where title = 'Quick' and status = 'completed'; raise exception 'FAIL day 32 was accepted';
  exception when check_violation then raise notice 'PASS day 32 is refused'; end;
end $$;

-- Checklists. A and B are saved, `base` is what the screen started from.
create function pg_temp.saved() returns text language sql as $$ select string_agg((s ->> 'text') || case when (s ->> 'done')::boolean then '+' else '' end, ',' order by n) from tasks, jsonb_array_elements(checklist) with ordinality e(s, n) where title = 'Other' $$;
create function pg_temp.l(variadic v text[]) returns jsonb language sql as $$ select coalesce(jsonb_agg(jsonb_build_object('id', left(x, 1), 'text', rtrim(x, '+'), 'done', x like '%+') order by n), '[]') from unnest(v) with ordinality u(x, n) $$;
create function pg_temp.try(start jsonb, base jsonb, mine jsonb) returns text language plpgsql as $$ declare back jsonb; begin
  update tasks set checklist = start where title = 'Other'; select save_steps(id, base, mine) into back from tasks where title = 'Other';
  if back <> (select checklist from tasks where title = 'Other') then raise exception 'FAIL it returned something else than it saved'; end if;
  return coalesce(pg_temp.saved(), ''); end $$;
select expect(what, pg_temp.try(l1, l2, l3), want) from (values
  ('a step ticked here and a step added there both stay', pg_temp.l('A','B'), pg_temp.l('A'), pg_temp.l('A+'), 'A+,B'),
  ('two added steps both stay', pg_temp.l('A','B'), pg_temp.l('A'), pg_temp.l('A','C'), 'A,C,B'),
  ('a removed step goes, a new one from elsewhere stays', pg_temp.l('A','B','C'), pg_temp.l('A','B'), pg_temp.l('A'), 'A,C'),
  ('a step removed elsewhere does not come back', pg_temp.l('B'), pg_temp.l('A','B'), pg_temp.l('A','B+'), 'B+'),
  ('unless you just changed it', pg_temp.l('B'), pg_temp.l('A','B'), pg_temp.l('A+','B'), 'A+,B'),
  ('text from here and a tick from there go together', pg_temp.l('A+'), pg_temp.l('A'), pg_temp.l('Apple'), 'Apple+'),
  ('sending the same change twice is harmless', pg_temp.l('A+','C','B'), pg_temp.l('A'), pg_temp.l('A+','C'), 'A+,C,B'),
  ('the last step can be removed', pg_temp.l('A'), pg_temp.l('A'), '[]', ''),
  ('a first step can be added', '[]', '[]', pg_temp.l('A'), 'A')) v(what, l1, l2, l3, want);
select expect('a task that is gone gives nothing', save_steps(gen_random_uuid(), '[]', '[]'), null::jsonb);
create temp table t as select id from tasks where title = 'Other'; grant select on t to authenticated;
select set_config('request.jwt.sub', '00000000-0000-0000-0000-00000000000b', false);
select expect('nobody else can change your steps', (select save_steps(id, '[]', '[{"id":"z","text":"z","done":true}]') from t), null::jsonb);
select set_config('request.jwt.sub', '00000000-0000-0000-0000-00000000000a', false);
select expect('and they did not', pg_temp.saved(), 'A');
reset role;
