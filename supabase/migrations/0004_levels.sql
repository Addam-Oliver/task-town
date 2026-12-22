-- Step 6: levels that build themselves.
-- Reaching a level records one build request. The Edge Function start-level hands it to Claude Code.
-- Whether a level is finished is not stored here: the published app knows which levels it contains.

create table public.level_builds (
  level integer primary key check (level >= 0),   -- one build per level for all accounts. 0 is a test of the chain
  requested_at timestamptz not null default now(),
  attempted_at timestamptz,
  started_at timestamptz,
  attempts integer not null default 0,
  session_url text,
  last_error text
);
alter table public.level_builds enable row level security;  -- no policies: only the server reads it
revoke all on public.level_builds from anon, authenticated;

-- A place where levels can keep their own small things, so a level never needs a database change.
create table public.level_state (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  level integer not null check (level >= 0),
  data jsonb not null check (pg_column_size(data) < 50000),
  primary key (user_id, level)
);
alter table public.level_state enable row level security;
create policy "Owner only" on public.level_state for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.level_state from anon, authenticated;
grant select, insert, update, delete on public.level_state to authenticated;

alter table public.progress
  add column active integer not null default 1 check (active >= 1),      -- the level you are looking at
  add column unlocked integer not null default 1 check (unlocked >= 1);  -- the highest level you opened

insert into public.level_builds (level)
  select generate_series(2, (select max(level) from public.progress));

create or replace function private.recount(who uuid) returns void
language plpgsql set search_path = '' as $$
declare p public.progress; total integer; reached integer; today date;
begin
  select * into p from public.progress where user_id = who;
  today := private.today(p.time_zone);
  select coalesce(sum(xp), 0) into total from public.rewards where user_id = who;
  reached := greatest(p.level, private.level_for(total));
  update public.progress set xp = total, level = reached, freezes = least(5, p.freezes + reached - p.level)
    where user_id = who;
  if reached > p.level then
    insert into public.level_builds (level) select generate_series(p.level + 1, reached) on conflict do nothing;
  end if;
  insert into public.days (user_id, day, finished)
    select who, today, count(*) from public.rewards where user_id = who and day = today
    on conflict (user_id, day) do update set finished = excluded.finished;
end $$;

-- Adds the levels, and the build of the next level you have reached but not opened.
create or replace function private.summary(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'today', t.today, 'time_zone', p.time_zone, 'xp', p.xp, 'level', p.level, 'freezes', p.freezes,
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

-- Opens the next level, or goes back to one you already opened. Changes nothing else.
create function public.use_level(wanted integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress;
begin
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  if wanted is null or wanted < 1 or wanted > least(p.level, p.unlocked + 1) then
    raise exception 'This level is not open yet';
  end if;
  update public.progress set active = wanted, unlocked = greatest(unlocked, wanted) where user_id = p.user_id;
  return private.summary(p.user_id);
end $$;

-- Hands out one build, never twice at the same moment. A level waits until somebody opened the one
-- before it. A build that started is handed out again only on request, after 24 hours.
create function public.claim_build(retry integer default null) returns integer
language sql security definer set search_path = '' as $$
  update public.level_builds set started_at = now(), attempted_at = now(), attempts = attempts + 1, last_error = null
  where level = (
    select b.level from public.level_builds b
    where b.attempts < 10
      and (b.attempted_at is null or b.attempted_at < now() - interval '1 minute')
      and (b.started_at is null or (b.level = retry and b.started_at < now() - interval '24 hours'))
      and (b.level <= 2 or exists (select 1 from public.progress p where p.unlocked >= b.level - 1))
    order by b.level limit 1 for update skip locked)
  returning level
$$;

create function public.report_build(built integer, url text, problem text) returns void
language sql security definer set search_path = '' as $$
  update public.level_builds set session_url = coalesce(url, session_url), last_error = left(problem, 500),
    started_at = case when problem is null then started_at end
  where level = built
$$;

revoke execute on function public.use_level(integer), public.claim_build(integer),
  public.report_build(integer, text, text) from public, anon, authenticated;
grant execute on function public.use_level(integer) to authenticated;
grant execute on function public.claim_build(integer), public.report_build(integer, text, text) to service_role;
