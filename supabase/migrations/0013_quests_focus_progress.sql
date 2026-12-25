-- Quests, badges, the focus timer, the progress page and the leaderboard.
-- As with XP, the database decides everything and the browser only shows it.

alter table public.rewards add column facts text[];        -- what was special about finishing it, for quests. Null: does not count for quests
alter table private.task_log add column first_day date;    -- the first day it counted as finished
update private.task_log l set first_day = r.day from public.rewards r where r.user_id = l.user_id and r.task_id = l.task_id;
alter table public.tasks add column focus_seconds integer not null default 0 check (focus_seconds >= 0);
alter table public.progress add column on_leaderboard boolean not null default true;

create table public.quests (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  slot integer not null check (slot between 1 and 3),
  kind text not null,                     -- `src/quests.ts` has the texts
  target integer not null check (target > 0),
  xp integer not null check (xp >= 0),
  done_at timestamptz,
  primary key (user_id, day, slot)
);
create table public.badges (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge text not null,                    -- such as 'tasks-100'
  earned_at timestamptz not null default now(),
  primary key (user_id, badge)
);
create table public.focus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null,
  minutes integer not null check (minutes between 5 and 120),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  seconds integer not null default 0 check (seconds >= 0),
  day date                                -- the day it ended on
);
create unique index focus_running on public.focus (user_id) where ended_at is null;  -- one at a time
create index focus_user_day on public.focus (user_id, day);

alter table public.quests enable row level security;
alter table public.badges enable row level security;
alter table public.focus enable row level security;
create policy "Owner reads" on public.quests for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner reads" on public.badges for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner reads" on public.focus for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.quests, public.badges, public.focus from anon, authenticated;
grant select on public.quests, public.badges, public.focus to authenticated;

create trigger tell_devices after insert or delete on public.focus
  for each row execute function private.tell_devices('score');
create trigger tell_devices_update after update on public.focus
  for each row when (old.* is distinct from new.*) execute function private.tell_devices('score');

-- ---- Quests ------------------------------------------------------------------------------------------

/* Three quests for today: an easy one, a middle one and a hard one. Only quests that are possible right
   now are given, and not the same ones as yesterday when there is a choice. */
create function private.give_quests(who uuid) returns void
language plpgsql set search_path = '' as $$
declare tz text; today date; s integer;
begin
  select time_zone into tz from public.progress where user_id = who;
  today := private.today(tz);
  if exists (select 1 from public.quests where user_id = who and day = today) then return; end if;
  for s in 1..3 loop
    insert into public.quests (user_id, day, slot, kind, target, xp)
    select who, today, s, c.kind, c.target, s * 5
    from (values
        (1, 'noon', 1, extract(hour from now() at time zone tz) < 10),
        (1, 'approved', 1, true),
        (1, 'small', 2, true),
        (1, 'due', 1, exists (select 1 from public.tasks where user_id = who and status <> 'completed' and due_date >= today)),
        (2, 'tasks', 3, true),
        (2, 'medium', 2, true),
        (2, 'focus', 25, true),
        (2, 'steps', 1, exists (select 1 from public.tasks where user_id = who and status <> 'completed' and jsonb_array_length(checklist) >= 2)),
        (2, 'late', 1, exists (select 1 from public.tasks where user_id = who and status <> 'completed' and due_date < today)),
        (3, 'large', 1, true),
        (3, 'tasks', 5, true),
        (3, 'focus', 50, true),
        (3, 'old', 1, exists (select 1 from public.tasks t join private.task_log l on l.user_id = t.user_id and l.task_id = t.id
          where t.user_id = who and t.status <> 'completed' and l.made_at < now() - interval '7 days'))
      ) c(slot, kind, target, possible)
    where c.slot = s and c.possible
      and c.kind not in (select kind from public.quests where user_id = who and day = today)
    order by c.kind in (select kind from public.quests where user_id = who and day = today - 1),
      md5(who::text || today::text || c.kind || s::text)
    limit 1;
  end loop;
end $$;

/* What was special about finishing this task. Null when it was finished on an earlier day already, so
   that moving the same task back and forth does not finish the quests of every day. */
create function private.facts(t public.tasks, was text, log private.task_log, tz text) returns text[]
language sql stable set search_path = '' as $$
  select case when coalesce(log.first_day, private.today(tz)) = private.today(tz) then array_remove(array[
    case when extract(hour from now() at time zone tz) < 12 then 'noon' end,
    case when t.due_date >= private.today(tz) then 'due' when t.due_date < private.today(tz) then 'late' end,
    case when was = 'needs_approval' then 'approved' end,
    case when jsonb_array_length(t.checklist) >= 2 and not t.checklist @> '[{"done": false}]' then 'steps' end,
    case when log.made_at < now() - interval '7 days' then 'old' end], null) end
$$;

create function private.quest_have(q public.quests) returns integer
language sql stable set search_path = '' as $$
  select case when q.kind = 'focus'
    then (select coalesce(sum(f.seconds), 0)::integer / 60 from public.focus f where f.user_id = q.user_id and f.day = q.day)
    else (select count(*)::integer from public.rewards r
      where r.user_id = q.user_id and r.day = q.day and r.withheld = 0 and r.facts is not null  -- strikes and blocked XP do not count
        and case q.kind when 'tasks' then true when 'small' then r.xp = 10 when 'medium' then r.xp = 25 when 'large' then r.xp = 50
          else q.kind = any (r.facts) end)
  end
$$;

create function private.check_quests(who uuid, may_undo boolean) returns void
language plpgsql set search_path = '' as $$
declare p public.progress;
begin
  select * into p from public.progress where user_id = who;
  if p.xp_blocked_at is null then
    update public.quests q set done_at = now() where q.user_id = who and q.day = private.today(p.time_zone)
      and q.done_at is null and private.quest_have(q) >= q.target;
  end if;
  if may_undo then
    update public.quests q set done_at = null where q.user_id = who and q.day = private.today(p.time_zone)
      and q.done_at is not null and private.quest_have(q) < q.target;
  end if;
end $$;

create function private.total_xp(who uuid) returns integer
language sql stable set search_path = '' as $$
  select (coalesce((select sum(xp) from public.rewards where user_id = who), 0)
    + coalesce((select sum(xp) from public.quests where user_id = who and done_at is not null), 0))::integer
$$;

-- ---- Badges ------------------------------------------------------------------------------------------

/* What badges count, and how many are needed. `src/badges.ts` has the names, a test compares them. */
create function private.badge_goals() returns table (kind text, steps integer[])
language sql immutable set search_path = '' as $$
  values ('tasks', array[1, 10, 50, 100, 250, 500, 1000]), ('streak', array[3, 7, 14, 30, 60, 100]),
    ('large', array[5, 25, 100]), ('day', array[5, 10]), ('quests', array[10, 50, 200]), ('sweep', array[1, 10]),
    ('focus', array[60, 600, 3000]), ('morning', array[10, 50]), ('rescue', array[5, 25]), ('level', array[2, 5, 10])
$$;

create function private.counts(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  with p as (select *, private.today(time_zone) as today from public.progress where user_id = who),
  r as (select w.* from public.rewards w where w.user_id = who and w.withheld = 0),
  d as (select e.day, coalesce(e.result, case when e.day = p.today and e.finished >= coalesce(e.goal, 1) then 'reached' end) as result
    from public.days e, p where e.user_id = who),
  -- A missed day ends a streak, a day with a freeze does not.
  runs as (select result, count(*) filter (where result = 'missed') over (order by day) as run from d),
  q as (select day, count(*) as done from public.quests where user_id = who and done_at is not null group by day)
  select jsonb_build_object(
    'tasks', (select count(*) from r),
    'streak', greatest(p.streak, coalesce((select max(n) from (select count(*) filter (where result = 'reached') as n from runs group by run) x), 0)),
    'large', (select count(*) from r where r.xp = 50),
    'day', coalesce((select max(n) from (select count(*) as n from r group by r.day) x), 0),
    'quests', coalesce((select sum(done) from q), 0),
    'sweep', (select count(*) from q where done >= 3),
    'focus', coalesce((select sum(seconds) from public.focus where user_id = who), 0) / 60,
    'morning', (select count(*) from r where extract(hour from r.placed_at at time zone p.time_zone) < 12),
    'rescue', (select count(*) from r where 'late' = any (r.facts)),
    'level', p.level)
  from p
$$;

/* A badge stays forever, also when the number goes down again. */
create function private.give_badges(who uuid) returns void
language sql set search_path = '' as $$
  insert into public.badges (user_id, badge)
    select who, g.kind || '-' || s from (select private.counts(who) as have) c, private.badge_goals() g, unnest(g.steps) s
    where (c.have ->> g.kind)::integer >= s
    on conflict do nothing
$$;

-- ---- The focus timer ------------------------------------------------------------------------------------

/* Finishing a task locks the task first and the score second. This keeps the same order. */
create function private.lock_focus(who uuid) returns void
language sql set search_path = '' as $$
  select 1 from public.tasks where user_id = who and id = (select task_id from public.focus where user_id = who and ended_at is null) for update
$$;

/* Ends the running round and adds its time to the task. Returns true when a round ended. */
create function private.close_focus(who uuid, only_when_over boolean) returns boolean
language plpgsql set search_path = '' as $$
declare f public.focus; spent integer; tz text;
begin
  select * into f from public.focus where user_id = who and ended_at is null for update;
  if not found then return false; end if;
  spent := least(f.minutes * 60, extract(epoch from now() - f.started_at)::integer);
  if spent >= f.minutes * 60 - 5 then spent := f.minutes * 60;  -- a device may count a little too fast
  elsif only_when_over then return false; end if;
  if spent < 60 then  -- started by accident
    delete from public.focus where id = f.id;
    return true;
  end if;
  select time_zone into tz from public.progress where user_id = who;
  update public.focus set seconds = spent, ended_at = f.started_at + spent * interval '1 second',
    day = case when only_when_over then ((f.started_at + spent * interval '1 second') at time zone tz)::date else private.today(tz) end where id = f.id;
  update public.tasks set focus_seconds = focus_seconds + spent where user_id = who and id = f.task_id;
  return true;
end $$;

create function public.focus_start(task uuid, minutes integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress;
begin
  perform private.lock_focus(auth.uid());
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  if minutes is null or minutes not between 5 and 120 then raise exception 'Choose 5 to 120 minutes'; end if;
  if not exists (select 1 from public.tasks t where t.user_id = p.user_id and t.id = focus_start.task and t.status <> 'completed') then
    raise exception 'This task is not on your board';
  end if;
  perform private.close_focus(p.user_id, false);
  insert into public.focus (user_id, task_id, minutes) values (p.user_id, focus_start.task, focus_start.minutes);
  perform private.check_quests(p.user_id, false);
  perform private.recount(p.user_id);
  return private.summary(p.user_id);
end $$;

create function public.focus_stop() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress;
begin
  perform private.lock_focus(auth.uid());
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  if private.close_focus(p.user_id, false) then
    perform private.check_quests(p.user_id, false);
    perform private.recount(p.user_id);
  end if;
  return private.summary(p.user_id);
end $$;

create function private.end_focus_of_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.focus where user_id = old.user_id and task_id = old.id and ended_at is null) then
    perform private.close_focus(old.user_id, false);
  end if;
  return null;
end $$;
create trigger end_focus after delete on public.tasks for each row execute function private.end_focus_of_deleted();

-- ---- The progress page and the leaderboard --------------------------------------------------------------

create function public.my_progress() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare who uuid := auth.uid();
begin
  if not exists (select 1 from public.progress where user_id = who) then raise exception 'Not logged in'; end if;
  return jsonb_build_object(
    'counts', private.counts(who),
    'badges', (select coalesce(jsonb_object_agg(badge, earned_at), '{}') from public.badges where user_id = who),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'goal', goal, 'finished', finished, 'result', result) order by day), '[]')
      from public.days where user_id = who),
    'xp', (select coalesce(jsonb_object_agg(day, xp), '{}') from (select day, sum(xp) as xp from (
        select day, xp from public.rewards where user_id = who
        union all select day, xp from public.quests where user_id = who and done_at is not null) a group by day) b),
    'focus', (select coalesce(jsonb_object_agg(day, m), '{}') from (
        select day, sum(seconds) / 60 as m from public.focus where user_id = who and day is not null group by day) c));
end $$;

/* "Dana Kaplan" becomes "Dana K.". Never an email address. */
create function private.short_name(who uuid) returns text
language sql stable set search_path = '' as $$
  select coalesce((select w[1] || case when cardinality(w) > 1 then ' ' || left(w[cardinality(w)], 1) || '.' else '' end
    from (select regexp_split_to_array(trim(coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name', '')), '\s+') as w
      from auth.users where id = who) x where w[1] <> ''), 'Somebody')
$$;

/* Names and scores of this week and the winner of last week, never a task. The week starts on the same
   day for everybody: the one the head account chose. */
create function public.leaderboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.progress; first_day integer; began date;
begin
  select * into me from public.progress where user_id = auth.uid();
  if not found then raise exception 'Not logged in'; end if;
  first_day := coalesce((select p.week_start from public.progress p join private.head_accounts h using (user_id) limit 1), 0);
  began := private.today(me.time_zone) - ((extract(dow from private.today(me.time_zone))::integer - first_day + 7) % 7);
  return (
    with earned as (
      select user_id, day, xp, case when withheld = 0 then 1 else 0 end as tasks from public.rewards where day >= began - 7
      union all select user_id, day, xp, 0 from public.quests where day >= began - 7 and done_at is not null),
    score as (
      select p.user_id, p.level, coalesce(sum(e.xp) filter (where e.day >= began), 0) as xp, coalesce(sum(e.tasks) filter (where e.day >= began), 0) as tasks,
        coalesce(sum(e.xp) filter (where e.day < began), 0) as before
      from public.progress p left join earned e using (user_id)
      where p.on_leaderboard or p.user_id = me.user_id group by p.user_id, p.level)
    select jsonb_build_object('from', began, 'shown', me.on_leaderboard,
      'people', (select jsonb_agg(jsonb_build_object('name', private.short_name(user_id), 'me', user_id = me.user_id, 'level', level, 'xp', xp, 'tasks', tasks)
        order by xp desc, tasks desc, user_id) from score),
      'last', (select jsonb_build_object('name', private.short_name(user_id), 'me', user_id = me.user_id, 'xp', before)
        from score where before > 0 order by before desc, user_id limit 1)));
end $$;

create function public.show_me(show boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.progress set on_leaderboard = coalesce(show, true) where user_id = auth.uid();
  return public.leaderboard();
end $$;

-- ---- The same functions as before, now with quests, badges and focus -------------------------------------

create or replace function private.recount(who uuid) returns void
language plpgsql set search_path = '' as $$
declare p public.progress; total integer; reached integer; today date;
begin
  select * into p from public.progress where user_id = who;
  today := private.today(p.time_zone);
  total := private.total_xp(who);
  reached := greatest(p.level, private.level_for(total));
  update public.progress set xp = total, level = reached, freezes = least(5, p.freezes + reached - p.level)
    where user_id = who;
  if reached > p.level then
    insert into public.level_builds (level) select generate_series(p.level + 1, reached) on conflict do nothing;
  end if;
  insert into public.days (user_id, day, finished)
    select who, today, count(*) from public.rewards where user_id = who and day = today
    on conflict (user_id, day) do update set finished = excluded.finished;
  perform private.give_badges(who);
end $$;

create or replace function private.settle(who uuid) returns public.progress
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
  perform private.give_quests(who);
  return p;
end $$;

create or replace function private.reward_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.progress; worth integer := private.xp_for(new.size); found_reasons text[]; found_related uuid[];
  open_report uuid; no_xp boolean; today date; log private.task_log;
begin
  if tg_op = 'UPDATE' then
    if old.status = new.status and old.size = new.size then return null; end if;
    if old.status <> 'completed' and new.status <> 'completed' then return null; end if;
  elsif new.status <> 'completed' then
    return null;
  end if;
  p := private.settle(new.user_id);
  if p.user_id is null then return null; end if;  -- first visit has not happened yet, open_day catches up
  today := private.today(p.time_zone);

  if new.status <> 'completed' then
    delete from public.rewards where user_id = new.user_id and task_id = new.id;
    delete from public.strikes where user_id = new.user_id and task_id = new.id and report_id is null;
    update private.task_log set finished_at = null where user_id = new.user_id and task_id = new.id;
  elsif tg_op = 'UPDATE' and old.status = 'completed' then  -- only the size changed
    update public.rewards set xp = case when withheld = 0 then worth else 0 end, withheld = case when withheld = 0 then 0 else worth end
      where user_id = new.user_id and task_id = new.id;
    update public.strikes set xp = worth where user_id = new.user_id and task_id = new.id;
  elsif not exists (select 1 from public.rewards where user_id = new.user_id and task_id = new.id)
    and not exists (select 1 from public.strikes where user_id = new.user_id and task_id = new.id) then
    if not private.is_head(new.user_id) then
      select array_agg(s.reason), (select array_agg(distinct x) from private.suspicions(new, p.time_zone) q, unnest(q.related) x)
        into found_reasons, found_related from private.suspicions(new, p.time_zone) s;
    end if;
    update private.task_log set finished_at = clock_timestamp(), key = private.title_key(new.title)
      where user_id = new.user_id and task_id = new.id returning * into log;
    no_xp := log.spent;
    if p.xp_blocked_at is not null then
      select id into open_report from private.reports where user_id = new.user_id and handled_at is null order by created_at desc limit 1;
    end if;
    if found_reasons is null then
      no_xp := coalesce(no_xp, false) or p.xp_blocked_at is not null;
      insert into public.rewards (user_id, task_id, xp, withheld, report_id, day, neighborhood, facts)
        values (new.user_id, new.id, case when no_xp then 0 else worth end, case when no_xp then worth else 0 end, open_report,
          today, p.unlocked, private.facts(new, case when tg_op = 'UPDATE' then old.status end, log, p.time_zone));
      update private.task_log set spent = no_xp, first_day = coalesce(first_day, today) where user_id = new.user_id and task_id = new.id;
    else
      insert into public.strikes (user_id, task_id, title, xp, reasons, related, report_id)
        values (new.user_id, new.id, new.title, worth, found_reasons, coalesce(found_related, '{}'), open_report);
      if p.xp_blocked_at is null and (select count(*) from public.strikes
          where user_id = new.user_id and report_id is null and at > now() - interval '7 days') >= 3 then
        perform private.block_xp(new.user_id, false);
      end if;
    end if;
  end if;
  if new.status = 'completed' and exists (select 1 from public.focus where user_id = new.user_id and task_id = new.id and ended_at is null) then
    perform private.close_focus(new.user_id, false);
  end if;
  perform private.check_quests(new.user_id, tg_op = 'UPDATE');
  perform private.recount(new.user_id);
  return null;
end $$;

create or replace function private.block_xp(who uuid, by_head boolean) returns uuid
language plpgsql set search_path = '' as $$
declare report uuid; taken integer; p public.progress; lvl integer; head uuid;
begin
  insert into private.reports (user_id, by_head, emailed_at, pushed_at)
    values (who, by_head, case when by_head then now() end, case when by_head then now() end) returning id into report;
  update public.strikes set report_id = report where user_id = who and report_id is null and at > now() - interval '7 days';
  with back as (
    update public.rewards r set withheld = r.xp, xp = 0, report_id = report
    where r.user_id = who and r.xp > 0 and r.task_id in (select unnest(s.related) from public.strikes s where s.report_id = report)
    returning r.task_id, r.withheld), marked as (
    update private.task_log l set spent = true from back where l.user_id = who and l.task_id = back.task_id)
  select coalesce(sum(withheld), 0) into taken from back;
  update private.reports set xp_taken = taken where id = report;

  perform private.check_quests(who, true);

  -- A level that was only reached with that XP is taken back too, unless it was already opened.
  select * into p from public.progress where user_id = who;
  lvl := greatest(p.unlocked, private.level_for(private.total_xp(who)));
  update public.progress set xp_blocked_at = now(), level = least(level, lvl), freezes = greatest(0, freezes - greatest(0, level - lvl))
    where user_id = who;
  delete from public.level_builds b where b.started_at is null and b.level > 1 and b.level > (select max(level) from public.progress);
  perform private.recount(who);
  -- The head account hears it at once when the app is open.
  begin
    for head in select user_id from private.head_accounts loop
      perform realtime.send('{"part": "score"}', 'changed', 'user:' || head::text, true);
    end loop;
  exception when others then null;
  end;
  return report;
end $$;

create or replace function private.unblock_xp(report uuid, was_mistake boolean) returns void
language plpgsql set search_path = '' as $$
declare r private.reports; p public.progress;
begin
  select * into r from private.reports where id = report for update;
  if not found then raise exception 'Unknown report'; end if;
  p := private.settle(r.user_id);
  if r.handled_at is null then
    update public.progress set xp_blocked_at = null where user_id = r.user_id;
  end if;
  update private.reports set handled_at = coalesce(handled_at, now()), mistake = mistake or was_mistake where id = report;
  if not was_mistake or r.mistake then return; end if;
  update private.task_log l set spent = false where l.user_id = r.user_id and (
    l.task_id in (select task_id from public.rewards where report_id = report) or l.task_id in (select task_id from public.strikes where report_id = report));
  update public.rewards set xp = withheld, withheld = 0, report_id = null where report_id = report and withheld > 0;
  insert into public.rewards (user_id, task_id, xp, day, neighborhood, placed_at)
    select s.user_id, s.task_id, s.xp, (l.finished_at at time zone p.time_zone)::date, p.unlocked, l.finished_at
    from public.strikes s join private.task_log l using (user_id, task_id)
    where s.report_id = report and l.finished_at is not null on conflict do nothing;
  update public.days d set finished = (select count(*) from public.rewards w where w.user_id = d.user_id and w.day = d.day)
    where d.user_id = r.user_id and d.day in (select (at at time zone p.time_zone)::date from public.strikes where report_id = report);
  delete from public.strikes where report_id = report;
  perform private.check_quests(r.user_id, false);
  perform private.recount(r.user_id);
end $$;

create or replace function public.open_day(device_time_zone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid(); tz text;
begin
  if who is null then raise exception 'Not logged in'; end if;
  perform private.lock_focus(who);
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
  if private.close_focus(who, true) then  -- a round that ended while the app was closed
    perform private.check_quests(who, false);
    perform private.recount(who);
  end if;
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
      where b.level = p.unlocked + 1 and p.level > p.unlocked),
    'xp_blocked_at', p.xp_blocked_at,
    -- The strikes that count now: those of the last 7 days, or the ones that blocked the XP.
    'strikes', coalesce((select jsonb_agg(jsonb_build_object('task_id', s.task_id, 'title', s.title, 'reasons', s.reasons, 'at', s.at) order by s.at desc)
      from public.strikes s where s.user_id = who and case when p.xp_blocked_at is null
        then s.report_id is null and s.at > now() - interval '7 days'
        else s.report_id in (select r.id from private.reports r where r.user_id = who and r.handled_at is null) end), '[]'),
    'is_head', private.is_head(who),
    'reports', case when private.is_head(who) then (select count(*) from private.reports where handled_at is null and not by_head) else 0 end,
    'quests', coalesce((select jsonb_agg(jsonb_build_object('kind', q.kind, 'target', q.target, 'xp', q.xp,
        'have', least(q.target, private.quest_have(q)), 'done', q.done_at is not null) order by q.slot)
      from public.quests q where q.user_id = who and q.day = t.today), '[]'),
    'badges', coalesce((select jsonb_agg(b.badge order by b.earned_at, b.badge) from public.badges b where b.user_id = who), '[]'),
    -- Seconds left, so that a wrong clock on the device does not matter.
    'focus', (select jsonb_build_object('id', f.id, 'task_id', f.task_id, 'minutes', f.minutes,
        'left', greatest(0, f.minutes * 60 - extract(epoch from now() - f.started_at)::integer))
      from public.focus f where f.user_id = who and f.ended_at is null))
  from public.progress p
  cross join lateral (select private.today(p.time_zone) as today) t
  left join public.days d on d.user_id = p.user_id and d.day = t.today
  where p.user_id = who
$$;

-- Badges for what was done before today.
select private.give_badges(user_id) from public.progress;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.only_approved_accounts() to supabase_auth_admin;
revoke execute on function public.focus_start(uuid, integer), public.focus_stop(), public.my_progress(), public.leaderboard(),
  public.show_me(boolean) from public, anon;
grant execute on function public.focus_start(uuid, integer), public.focus_stop(), public.my_progress(), public.leaderboard(),
  public.show_me(boolean) to authenticated;
