-- A due date can have a time. Without one, the task may be done until the end of that day.
-- The time is what the clock shows where you are, like the date, so it has no time zone.

alter table public.tasks add column due_time time(0);

create or replace function public.stamp_task() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.due_date is null then
    new.due_time := null;  -- a time means nothing without a day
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
