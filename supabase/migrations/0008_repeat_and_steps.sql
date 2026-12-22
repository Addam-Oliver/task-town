-- Repeating tasks, and checklists that two screens can change at the same moment.

alter table public.tasks
  -- 'days:1' is every Monday, 'days:0123456' every day, 'monthly:31' the last day of shorter months.
  add column repeats text check (repeats ~ '^(days:(?=[0-6])0?1?2?3?4?5?6?|monthly:([1-9]|[12][0-9]|3[01]))$'),
  -- The finished task that this one follows. That task may be deleted later, so it is not a foreign key.
  add column previous_id uuid;
create index tasks_previous on public.tasks (user_id, previous_id) where previous_id is not null;

/* The first matching day after the due date that is not in the past. `src/repeat.ts` has the same rule. */
create function private.next_due(rule text, due date, today date) returns date
language sql immutable set search_path = '' as $$
  select case
    when rule like 'days:%' then (
      select s.d + i from generate_series(0, 6) i
      where position(extract(dow from s.d + i)::integer::text in split_part(rule, ':', 2)) > 0
      order by i limit 1)
    else (
      select least(m.first + split_part(rule, ':', 2)::integer - 1, (m.first + interval '1 month')::date - 1)
      from (select (make_date(extract(year from s.d)::integer, extract(month from s.d)::integer, 1)
                    + make_interval(months => i))::date as first from generate_series(0, 1) i) m
      where least(m.first + split_part(rule, ':', 2)::integer - 1, (m.first + interval '1 month')::date - 1) >= s.d
      order by 1 limit 1)
    end
  from (select greatest(due + 1, today) as d) s
$$;

create or replace function public.stamp_task() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.due_date is null then
    new.due_time := null;  -- a time or a repeat means nothing without a day
    new.repeats := null;
  end if;
  if new.status <> 'completed' then
    new.completed_at := null;
  elsif tg_op = 'UPDATE' and old.status = 'completed' then
    new.completed_at := old.completed_at;
  elsif tg_op = 'UPDATE' or new.completed_at is null then
    new.completed_at := now();
  end if;
  return new;
end $$;

-- Finishing a repeating task puts the next one on the board. Undoing that takes it away again,
-- unless you already changed it.
create function private.repeat_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare tz text;
begin
  if tg_op = 'UPDATE' then
    if old.status = 'completed' and new.status <> 'completed' then
      delete from public.tasks where user_id = new.user_id and previous_id = new.id
        and status = 'not_started' and updated_at = created_at;
      return null;
    elsif old.status = 'completed' then
      return null;
    end if;
  elsif new.completed_at is distinct from now() then
    return null;  -- a deleted task that was put back
  end if;
  if new.status <> 'completed' or new.repeats is null then return null; end if;
  if exists (select 1 from public.tasks where user_id = new.user_id and previous_id = new.id) then return null; end if;
  select time_zone into tz from public.progress where user_id = new.user_id;
  insert into public.tasks (user_id, title, size, due_date, due_time, repeats, category_id, notes, checklist, previous_id, position)
  values (new.user_id, new.title, new.size, private.next_due(new.repeats, new.due_date, private.today(coalesce(tz, 'UTC'))),
    new.due_time, new.repeats, new.category_id, new.notes,
    (select coalesce(jsonb_agg(s.step || '{"done": false}' order by s.n), '[]')
       from jsonb_array_elements(new.checklist) with ordinality s(step, n)),
    new.id,
    (select coalesce(max(position), 0) + 1000 from public.tasks where user_id = new.user_id and status = 'not_started'));
  return null;
end $$;
revoke execute on function private.repeat_task() from public, anon, authenticated;
revoke execute on function private.next_due(text, date, date) from public, anon, authenticated;

create trigger repeat_task after insert or update of status on public.tasks
  for each row execute function private.repeat_task();

/* Saves only what this screen changed in a checklist. `base` is the list the screen started from and
   `mine` is the list it has now, so steps from another screen stay. It runs with the rights of the
   person who calls it, so everybody reaches only their own tasks. Returns the checklist as saved. */
create function public.save_steps(task uuid, base jsonb, mine jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare theirs jsonb; merged jsonb;
begin
  select checklist into theirs from public.tasks where id = task for update;
  if not found then return null; end if;
  with b as (select value as step from jsonb_array_elements(base)),
       m as (select value as step, ordinality as n from jsonb_array_elements(mine) with ordinality),
       t as (select value as step, ordinality as n from jsonb_array_elements(theirs) with ordinality),
       kept as (
         -- My steps. Of a step that is also saved, only the parts I changed replace the saved ones.
         select 0 as part, m.n, case when t.step is null then m.step else t.step || (
           select coalesce(jsonb_object_agg(e.key, e.value), '{}') from jsonb_each(m.step) e
           where e.value is distinct from b.step -> e.key) end as step
         from m
         left join b on b.step ->> 'id' = m.step ->> 'id'
         left join t on t.step ->> 'id' = m.step ->> 'id'
         where t.step is not null or b.step is null or b.step <> m.step  -- else it was removed elsewhere
         union all
         -- Steps added on another screen. A step that I started with and no longer have, I removed.
         select 1, t.n, t.step from t
         where not exists (select 1 from m where m.step ->> 'id' = t.step ->> 'id')
           and not exists (select 1 from b where b.step ->> 'id' = t.step ->> 'id'))
  select coalesce(jsonb_agg(step order by part, n), '[]') into merged from kept;
  if merged is distinct from theirs then
    update public.tasks set checklist = merged where id = task;
  end if;
  return merged;
end $$;
revoke execute on function public.save_steps(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_steps(uuid, jsonb, jsonb) to authenticated;
