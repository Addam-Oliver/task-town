-- Step 3: the town. Every finished task is a building. The row in `rewards` that gives a task its XP
-- is also its place in the town, so an undone task takes its building away and a deleted one does not.
-- The weekly clear stores nothing: the app shows tasks finished this week on the board, and all
-- finished tasks in the town.

alter table public.rewards
  add column neighborhood integer not null default 1 check (neighborhood >= 1),  -- the newest level you had opened
  add column placed_at timestamptz;
update public.rewards r set placed_at = coalesce(
  (select t.completed_at from public.tasks t where t.id = r.task_id), r.day::timestamp at time zone 'UTC' + interval '12 hours');
alter table public.rewards alter column placed_at set default now(), alter column placed_at set not null;

alter table public.progress
  add column week_start integer not null default 0 check (week_start in (0, 1));  -- 0 Sunday, 1 Monday

create or replace function private.reward_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.progress;
begin
  if tg_op = 'UPDATE' then
    if old.status = new.status and old.size = new.size then return null; end if;
    if old.status <> 'completed' and new.status <> 'completed' then return null; end if;
  elsif new.status <> 'completed' then
    return null;
  end if;
  p := private.settle(new.user_id);
  if p.user_id is null then return null; end if;  -- first visit has not happened yet, open_day catches up
  if new.status = 'completed' then
    insert into public.rewards (user_id, task_id, xp, day, neighborhood)
      values (new.user_id, new.id, private.xp_for(new.size), private.today(p.time_zone), p.unlocked)
      on conflict (user_id, task_id) do update set xp = excluded.xp;
  else
    delete from public.rewards where user_id = new.user_id and task_id = new.id;
  end if;
  perform private.recount(new.user_id);
  return null;
end $$;

create or replace function public.open_day(device_time_zone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid(); tz text;
begin
  if who is null then raise exception 'Not logged in'; end if;
  if not exists (select 1 from public.progress where user_id = who) then
    tz := case when private.is_time_zone(device_time_zone) then device_time_zone else 'UTC' end;
    insert into public.progress (user_id, time_zone, settled_through)
      values (who, tz, private.today(tz) - 1) on conflict do nothing;
    if found then
      insert into public.rewards (user_id, task_id, xp, day, placed_at)
        select who, id, private.xp_for(size), (completed_at at time zone tz)::date, completed_at
        from public.tasks where user_id = who and status = 'completed'
        on conflict do nothing;
      perform private.recount(who);
    end if;
  end if;
  perform private.settle(who);
  return private.summary(who);
end $$;

create or replace function private.summary(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'today', t.today, 'time_zone', p.time_zone, 'week_start', p.week_start,
    'xp', p.xp, 'level', p.level, 'freezes', p.freezes,
    'goal', d.goal, 'finished', coalesce(d.finished, 0),
    'streak', p.streak + case when p.settled_through < t.today
      and coalesce(d.finished, 0) >= coalesce(d.goal, 1) then 1 else 0 end,
    'frozen_unseen', p.frozen_unseen, 'lost_unseen', p.lost_unseen,
    'active', p.active, 'unlocked', p.unlocked,
    'build_started_at', (select b.started_at from public.level_builds b
      where b.level = p.unlocked + 1 and p.level > p.unlocked))
  from public.progress p
  cross join lateral (select private.today(p.time_zone) as today) t
  left join public.days d on d.user_id = p.user_id and d.day = t.today
  where p.user_id = who
$$;

create function public.set_week_start(day integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress;
begin
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  if day is null or day not in (0, 1) then raise exception 'Choose Sunday or Monday'; end if;
  update public.progress set week_start = day where user_id = p.user_id;
  return private.summary(p.user_id);
end $$;
revoke execute on function public.set_week_start(integer) from public, anon;
grant execute on function public.set_week_start(integer) to authenticated;
