-- Step 2: XP, levels, daily goal, streak and freezes.
-- The database keeps the score. The app may read it, and changes it only by finishing tasks
-- or through the functions at the end of this file.

create table public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),        -- highest level reached, never goes down
  streak integer not null default 0 check (streak >= 0),      -- up to and including settled_through
  freezes integer not null default 2 check (freezes between 0 and 5),
  time_zone text not null,
  settled_through date not null,                              -- the last day whose result is final
  frozen_unseen integer not null default 0,                   -- what happened while you were away
  lost_unseen integer not null default 0
);

create table public.days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  goal integer check (goal between 1 and 99),
  finished integer not null default 0 check (finished >= 0),
  result text check (result in ('reached', 'frozen', 'missed')),
  primary key (user_id, day)
);

-- One row per finished task, so a task can never earn its XP twice.
-- It stays when a finished task is deleted: the work was still done.
create table public.rewards (
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null,
  xp integer not null check (xp > 0),
  day date not null,
  primary key (user_id, task_id)
);
create index rewards_user_day on public.rewards (user_id, day);

alter table public.progress enable row level security;
alter table public.days enable row level security;
alter table public.rewards enable row level security;
create policy "Owner reads" on public.progress for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner reads" on public.days for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner reads" on public.rewards for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.progress, public.days, public.rewards from anon, authenticated;
grant select on public.progress, public.days, public.rewards to authenticated;

create function private.today(tz text) returns date
language sql stable set search_path = '' as $$ select (now() at time zone tz)::date $$;

create function private.xp_for(size text) returns integer
language sql immutable set search_path = '' as $$
  select case size when 'small' then 10 when 'medium' then 25 else 50 end
$$;

-- XP needed to go from this level to the next one. src/progress.ts holds the same numbers.
create function private.level_cost(level integer) returns integer
language sql immutable set search_path = '' as $$
  select coalesce((array[500, 825, 1175, 1500, 1875])[level], 2250)
$$;

create function private.level_for(xp integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare lvl integer := 1; rest integer := xp;
begin
  while rest >= private.level_cost(lvl) loop
    rest := rest - private.level_cost(lvl);
    lvl := lvl + 1;
  end loop;
  return lvl;
end $$;

-- Closes every day that has ended since the last visit. Works the same whether you were away
-- for one night or a month, so no nightly job is needed. Also locks the row, so two devices
-- cannot count at the same time.
create function private.settle(who uuid) returns public.progress
language plpgsql set search_path = '' as $$
declare p public.progress; d date; reached boolean; outcome text;
begin
  select * into p from public.progress where user_id = who for update;
  if not found then return null; end if;
  while p.settled_through < private.today(p.time_zone) - 1 loop
    d := p.settled_through + 1;
    select finished >= coalesce(goal, 1) into reached from public.days where user_id = who and day = d;
    if coalesce(reached, false) then
      p.streak := p.streak + 1;
      outcome := 'reached';
    elsif p.streak = 0 then
      outcome := 'missed';
    elsif p.freezes > 0 then
      p.freezes := p.freezes - 1;
      p.frozen_unseen := p.frozen_unseen + 1;
      outcome := 'frozen';
    else
      p.lost_unseen := p.streak;
      p.streak := 0;
      p.freezes := 2;
      outcome := 'missed';
    end if;
    insert into public.days (user_id, day, result) values (who, d, outcome)
      on conflict (user_id, day) do update set result = excluded.result;
    p.settled_through := d;
  end loop;
  update public.progress set streak = p.streak, freezes = p.freezes, settled_through = p.settled_through,
    frozen_unseen = p.frozen_unseen, lost_unseen = p.lost_unseen where user_id = who;
  return p;
end $$;

-- Adds up XP and today's finished tasks again, and gives one freeze for each new level (5 at most).
create function private.recount(who uuid) returns void
language plpgsql set search_path = '' as $$
declare p public.progress; total integer; reached integer; today date;
begin
  select * into p from public.progress where user_id = who;
  today := private.today(p.time_zone);
  select coalesce(sum(xp), 0) into total from public.rewards where user_id = who;
  reached := greatest(p.level, private.level_for(total));
  update public.progress set xp = total, level = reached, freezes = least(5, p.freezes + reached - p.level)
    where user_id = who;
  insert into public.days (user_id, day, finished)
    select who, today, count(*) from public.rewards where user_id = who and day = today
    on conflict (user_id, day) do update set finished = excluded.finished;
end $$;

create function private.reward_task() returns trigger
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
    insert into public.rewards (user_id, task_id, xp, day)
      values (new.user_id, new.id, private.xp_for(new.size), private.today(p.time_zone))
      on conflict (user_id, task_id) do update set xp = excluded.xp;
  else
    delete from public.rewards where user_id = new.user_id and task_id = new.id;
  end if;
  perform private.recount(new.user_id);
  return null;
end $$;

create trigger reward_task after insert or update of status, size on public.tasks
  for each row execute function private.reward_task();

-- What the app shows. Today counts toward the streak as soon as the goal is reached.
create function private.summary(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'today', t.today, 'time_zone', p.time_zone, 'xp', p.xp, 'level', p.level, 'freezes', p.freezes,
    'goal', d.goal, 'finished', coalesce(d.finished, 0),
    'streak', p.streak + case when p.settled_through < t.today
      and coalesce(d.finished, 0) >= coalesce(d.goal, 1) then 1 else 0 end,
    'frozen_unseen', p.frozen_unseen, 'lost_unseen', p.lost_unseen)
  from public.progress p
  cross join lateral (select private.today(p.time_zone) as today) t
  left join public.days d on d.user_id = p.user_id and d.day = t.today
  where p.user_id = who
$$;

create function private.is_time_zone(tz text) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  perform now() at time zone tz;
  return tz ~ '^[A-Za-z]+(/[A-Za-z0-9_+-]+)*$';
exception when others then return false;
end $$;

-- Called whenever the app opens or a task changes. The first call sets the home time zone and
-- gives XP for tasks that were already finished.
create function public.open_day(device_time_zone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid(); tz text;
begin
  if who is null then raise exception 'Not logged in'; end if;
  if not exists (select 1 from public.progress where user_id = who) then
    tz := case when private.is_time_zone(device_time_zone) then device_time_zone else 'UTC' end;
    insert into public.progress (user_id, time_zone, settled_through)
      values (who, tz, private.today(tz) - 1) on conflict do nothing;
    if found then
      insert into public.rewards (user_id, task_id, xp, day)
        select who, id, private.xp_for(size), (completed_at at time zone tz)::date
        from public.tasks where user_id = who and status = 'completed'
        on conflict do nothing;
      perform private.recount(who);
    end if;
  end if;
  perform private.settle(who);
  return private.summary(who);
end $$;

-- Before the first finished task of the day the goal is free to change. After it, it can only go up.
create function public.set_goal(tasks integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress; today date; d public.days;
begin
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  if tasks is null or tasks not between 1 and 99 then raise exception 'Choose a goal from 1 to 99'; end if;
  today := private.today(p.time_zone);
  select * into d from public.days where user_id = p.user_id and day = today;
  if coalesce(d.finished, 0) > 0 and tasks < coalesce(d.goal, 1) then
    raise exception 'The goal can only go up after your first finished task';
  end if;
  insert into public.days (user_id, day, goal) values (p.user_id, today, tasks)
    on conflict (user_id, day) do update set goal = excluded.goal;
  return private.summary(p.user_id);
end $$;

create function public.set_time_zone(tz text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress;
begin
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  if tz is null or not private.is_time_zone(tz) then raise exception 'Unknown time zone'; end if;
  update public.progress set time_zone = tz where user_id = p.user_id;
  perform private.settle(p.user_id);
  return private.summary(p.user_id);
end $$;

create function public.seen_news() returns void
language sql security definer set search_path = '' as $$
  update public.progress set frozen_unseen = 0, lost_unseen = 0 where user_id = auth.uid()
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.only_approved_accounts() to supabase_auth_admin;
revoke execute on function public.open_day(text), public.set_goal(integer), public.set_time_zone(text),
  public.seen_news() from public, anon;
grant execute on function public.open_day(text), public.set_goal(integer), public.set_time_zone(text),
  public.seen_news() to authenticated;
