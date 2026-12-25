-- Fair play: tasks that look made up only for points give 0 XP (a strike). Three strikes in 7 days
-- block all XP, take back what was earned with the same trick, and create a report for the head account.
-- Everything is decided here, so the browser cannot get around it.

create table private.head_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade  -- filled by hand, never from the app
);
create function private.is_head(who uuid) returns boolean
language sql stable set search_path = '' as $$ select exists (select 1 from private.head_accounts where user_id = who) $$;

create table private.settings (name text primary key, value text not null);

-- When a task was really made and finished. The browser sends `created_at` itself, and a finished
-- task can be deleted, so neither can be trusted for this.
create table private.task_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null,
  made_at timestamptz not null default now(),
  finished_at timestamptz,
  key text,                               -- the title without capitals and punctuation
  spent boolean not null default false,   -- its XP was withheld once, so finishing it again gives nothing
  primary key (user_id, task_id)
);
create index task_log_finished on private.task_log (user_id, finished_at) where finished_at is not null;

create table private.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  by_head boolean not null default false,
  xp_taken integer not null default 0,
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  handled_at timestamptz,
  mistake boolean not null default false,
  emailed_at timestamptz, pushed_at timestamptz,
  attempts integer not null default 0, attempted_at timestamptz, last_error text
);
create index reports_user on private.reports (user_id, created_at);

create table public.strikes (
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null,
  title text not null,
  xp integer not null,                    -- what it would have given
  reasons text[] not null,
  related uuid[] not null default '{}',   -- earlier tasks that were part of the same trick
  at timestamptz not null default now(),
  report_id uuid references private.reports (id) on delete set null,
  primary key (user_id, task_id)
);
create index strikes_report on public.strikes (report_id);
alter table public.strikes enable row level security;
create policy "Owner reads" on public.strikes for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.strikes from anon, authenticated;
grant select (user_id, task_id, title, xp, reasons, at) on public.strikes to authenticated;

alter table public.progress add column xp_blocked_at timestamptz;
alter table public.rewards
  drop constraint rewards_xp_check,
  add constraint rewards_xp_check check (xp >= 0),
  add column withheld integer not null default 0 check (withheld >= 0),  -- XP that was not given, or taken back
  add column report_id uuid references private.reports (id) on delete set null;
create index rewards_report on public.rewards (report_id) where report_id is not null;

-- ---- Reading a title ---------------------------------------------------------------------------

create function private.title_key(title text) returns text
language sql immutable set search_path = '' as $$
  select trim(regexp_replace(lower(title), '[\s!-/:-@\[-`{-~]+', ' ', 'g'))
$$;

-- Does this word look like fingers dropped on the keyboard? Tuned on 30,000 common English words and
-- 8,000 each of six other languages. Tests: supabase/tests/fair_play.sql
create function private.is_mash(word text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare w text := lower(word); letters integer; odd integer;
begin
  if w ~ '(שדגכ|דגכע|גכעי|כעיח|עיחל|זסבה)' then return true; end if;
  if w !~ '^[a-z]+$' then
    -- Letters and digits all mixed up, such as a8sd7f6k.
    return w ~ '^[a-z0-9]{7,}$' and (select count(*) from regexp_matches(w, '[a-z](?=[0-9])|[0-9](?=[a-z])', 'g')) >= 4;
  end if;
  select count(distinct c) into letters from regexp_split_to_table(w, '') c;
  if length(w) >= 3 and letters = 1 or length(w) >= 6 and letters = 2 then return true; end if;
  if length(w) = 3 then return w in ('asd', 'sdf', 'dfg', 'fgh', 'ghj', 'hjk', 'jkl', 'qwe', 'zxc', 'xcv', 'cvb', 'vbn', 'bnm', 'dsa', 'ewq', 'fds', 'gfd'); end if;
  if length(w) < 4 then return false; end if;
  -- Four neighbours on a row of the keyboard. "erty" (property) and "trew" (strewn) are real.
  if w ~ '(qwer|rtyu|tyui|yuio|uiop|asdf|sdfg|dfgh|fghj|ghjk|hjkl|zxcv|xcvb|cvbn|vbnm|rewq|ytre|uytr|iuyt|oiuy|poiu|fdsa|gfds|hgfd|jhgf|kjhg|lkjh|vcxz|bvcx|nbvc|mnbv)' then return true; end if;
  if w ~ '^[asdfg]{6,}$' then return true; end if;
  -- Pairs of letters that real words hardly ever have, after taking out Dutch "ij" and Polish "cz".
  w := regexp_replace(replace(w, 'ij', 'y'), '(cz|sz|rz|dz)', 'c', 'g');
  select count(*) into odd from generate_series(1, length(w) - 1) i
    where substr(w, i, 2) ~ '^(q[^ui]|[bcfghjkmpvwxz]q|j[^aeiouy]|[bcfghkmpqvwxyz]j|v[bcdfghjkmpqtwxz]|[bcfghjkmpqtwxz]v|x[bdfgjkmnrsvxz]|[bcdfghjkmpqstvwz]x|z[bcdfgjkmnpqrstvx]|[bcfghjkmpqvwx]z|f[bcdghjkmnpqvwxz]|[bcghjkmpqvwxz]f|[bcfhjkmpqvwxz]g|g[bcdfjkpqvwxz]|sd|k[cdfgpqtvxz]|[dfgjmpqvxz]k|h[bcdfghjkpqsvxz]|[bfhjkmqvxz]h|d[bcfhjkpqtvxz]|[bcfgjkmpqtvxz]d|w[bcfgjmpqvxz]|[bcfghjkmpqvxz]w)$';
  if odd >= (case when length(w) = 4 then 3 else 2 end) and odd * 3 >= length(w) - 1 then return true; end if;
  -- No vowels at all. Short capitals are abbreviations.
  if length(w) >= 5 and w !~ '[aeiouy]' and not (word = upper(word) and length(w) <= 6) then return true; end if;
  return regexp_replace(w, '(tch|sch|ch|sh|th|ph|gh|ck|ng|str|st|sp|sc|sk|sl|sm|sn|sw|[bcdfgkpt]r|[bcfgkp]l|ts|tz|[ln][dtks]|r[dtkmnsl]|m[pbs]|[cpf]t|ps|ks|ds|([bcdfgklmnprstz])\2)', 'C', 'g')
    ~ '[bcdfghjklmnpqrstvwxzC]{5,}';
end $$;

-- 'random', 'empty' or null.
create function private.title_problem(title text) returns text
language plpgsql immutable set search_path = '' as $$
declare k text := private.title_key(title); bare text := replace(k, ' ', ''); words text[]; bad integer; total integer;
begin
  if length(bare) < 2 or bare ~ '^[0-9]+$' or bare ~ '^(.)\1$' then return 'empty'; end if;
  if trim(regexp_replace(k, '[0-9 ]+', ' ', 'g')) in ('test', 'tests', 'testing', 'test test', 'task', 'tasks', 'new task', 'my task',
    'a task', 'todo', 'to do', 'thing', 'things', 'stuff', 'some stuff', 'something', 'anything', 'nothing', 'whatever', 'random', 'blah',
    'blah blah', 'bla', 'bla bla', 'xp', 'get xp', 'more xp', 'free xp', 'for xp', 'points', 'get points', 'more points', 'free points',
    'abc', 'abcd', 'abcde', 'foo', 'foo bar', 'idk', 'lol', 'hi', 'hello', 'ok', 'okay', 'yes', 'no', 'none', 'na', 'n a', 'x', 'a', 'b')
    then return 'empty'; end if;
  -- Web addresses are full of odd letters and say nothing about cheating.
  select array_agg(trim(both '!"#$%&''()*+,-./:;<=>?@[\]^_`{|}~' from w)) into words
    from regexp_split_to_table(title, '\s+') w where w !~ '(://|www\.|\w\.\w|@)';
  if words is null then return null; end if;
  if cardinality(words) >= 3 and (select count(distinct lower(w)) from unnest(words) w) = 1 then return 'random'; end if;
  select coalesce(sum(length(w)) filter (where private.is_mash(w)), 0), sum(length(w)) into bad, total from unnest(words) w;
  return case when bad > 0 and bad * 2 >= total then 'random' end;
end $$;

-- ---- Judging a finished task ---------------------------------------------------------------------

/* All reasons why finishing this task looks like it was only for points, each with the earlier tasks
   that were part of the same trick. No rows means it is fine. `src/fair.ts` has the texts. */
create function private.suspicions(t public.tasks, tz text) returns table (reason text, related uuid[])
language plpgsql stable set search_path = '' as $$
declare
  k text := private.title_key(t.title);
  shape text := regexp_replace(k, '[0-9]+', '#', 'g');
  today date := private.today(tz);
  day_began timestamptz := today::timestamp at time zone tz;
  made timestamptz := coalesce((select made_at from private.task_log l where l.user_id = t.user_id and l.task_id = t.id), now());
  age interval := now() - made;
  -- The next one of a repeating task that is already due, for example yesterday's and today's in a row.
  catching_up boolean := t.previous_id is not null and t.due_date <= today
    and exists (select 1 from private.task_log l where l.user_id = t.user_id and l.task_id = t.previous_id and l.finished_at is not null);
begin
  -- 1 and 2: random letters, or words that say nothing.
  reason := private.title_problem(t.title); related := '{}';
  if reason is not null then return next; end if;

  -- 3: finished less than 10 minutes after it was made. 4: a large task in less than 30 minutes.
  if age < interval '10 minutes' and not catching_up then reason := 'fast'; return next;
  elsif age < interval '30 minutes' and t.size = 'large' and not catching_up then reason := 'large'; return next; end if;

  -- 5: the same task right after itself, or for the third time in a day. The first time was fine.
  if (not catching_up and exists (
        select 1 from (select l.key, l.finished_at from private.task_log l
          where l.user_id = t.user_id and l.finished_at is not null and l.task_id <> t.id
          order by l.finished_at desc limit 1) last
        where last.key = k and last.finished_at > now() - interval '3 hours'))
    or (select count(*) from private.task_log l where l.user_id = t.user_id and l.finished_at >= day_began and l.key = k and l.task_id <> t.id) >= 2
  then
    reason := 'same';
    related := array(select l.task_id from private.task_log l
      where l.user_id = t.user_id and l.finished_at >= day_began and l.key = k and l.task_id <> t.id order by l.finished_at offset 1);
    return next;
  end if;

  -- 6: a repeating task done again before its next day has come.
  if t.previous_id is not null and t.due_date > today and exists (select 1 from private.task_log l
      where l.user_id = t.user_id and l.task_id = t.previous_id and l.finished_at >= day_began) then
    reason := 'early'; related := '{}'; return next;
  end if;

  -- 7: the same words with another number for the fifth time in a day (task 1, task 2, task 3...).
  if shape <> k and (select count(distinct l.key) from private.task_log l where l.user_id = t.user_id and l.finished_at >= day_began
      and l.key <> k and regexp_replace(l.key, '[0-9]+', '#', 'g') = shape) >= 4 then
    reason := 'numbers';
    related := array(select l.task_id from private.task_log l where l.user_id = t.user_id and l.finished_at >= day_began
      and l.task_id <> t.id and regexp_replace(l.key, '[0-9]+', '#', 'g') = shape order by l.finished_at offset 1);
    return next;
  end if;

  -- 8: the fifth task within 10 minutes that was made less than an hour before. Ticking off a list
  -- from this morning is fine.
  if age < interval '1 hour' and (select count(*) from private.task_log l where l.user_id = t.user_id and l.task_id <> t.id
      and l.finished_at > now() - interval '10 minutes' and l.finished_at - l.made_at < interval '1 hour') >= 4 then
    reason := 'rush';
    related := array(select l.task_id from private.task_log l where l.user_id = t.user_id and l.task_id <> t.id
      and l.finished_at > now() - interval '10 minutes' and l.finished_at - l.made_at < interval '1 hour');
    return next;
  end if;

  -- 9: more than 30 finished tasks in one day.
  if (select count(*) from private.task_log l where l.user_id = t.user_id and l.finished_at >= day_began and l.task_id <> t.id) >= 30 then
    reason := 'many'; related := '{}'; return next;
  end if;
end $$;

create function private.log_task() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.task_log (user_id, task_id) values (new.user_id, new.id) on conflict do nothing;  -- undoing a delete keeps the first time
  return null;
end $$;
create trigger log_task after insert on public.tasks for each row execute function private.log_task();  -- runs before reward_task
insert into private.task_log (user_id, task_id, made_at, finished_at, key)
  select user_id, id, created_at, completed_at, private.title_key(title) from public.tasks;

-- Blocks XP and takes back what the strikes of the last 7 days earned with the same trick.
create function private.block_xp(who uuid, by_head boolean) returns uuid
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

  -- A level that was only reached with that XP is taken back too, unless it was already opened.
  select * into p from public.progress where user_id = who;
  lvl := greatest(p.unlocked, private.level_for(coalesce((select sum(xp) from public.rewards where user_id = who), 0)::integer));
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

-- Lets somebody earn XP again. What was taken stays gone, unless it was all a mistake.
create function private.unblock_xp(report uuid, was_mistake boolean) returns void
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
  perform private.recount(r.user_id);
end $$;

create or replace function private.reward_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.progress; worth integer := private.xp_for(new.size); found_reasons text[]; found_related uuid[];
  open_report uuid; no_xp boolean;
begin
  if tg_op = 'UPDATE' then
    if old.status = new.status and old.size = new.size then return null; end if;
    if old.status <> 'completed' and new.status <> 'completed' then return null; end if;
  elsif new.status <> 'completed' then
    return null;
  end if;
  p := private.settle(new.user_id);
  if p.user_id is null then return null; end if;  -- first visit has not happened yet, open_day catches up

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
      where user_id = new.user_id and task_id = new.id returning spent into no_xp;
    if p.xp_blocked_at is not null then
      select id into open_report from private.reports where user_id = new.user_id and handled_at is null order by created_at desc limit 1;
    end if;
    if found_reasons is null then
      no_xp := coalesce(no_xp, false) or p.xp_blocked_at is not null;
      insert into public.rewards (user_id, task_id, xp, withheld, report_id, day, neighborhood)
        values (new.user_id, new.id, case when no_xp then 0 else worth end, case when no_xp then worth else 0 end, open_report,
          private.today(p.time_zone), p.unlocked);
      if no_xp then update private.task_log set spent = true where user_id = new.user_id and task_id = new.id; end if;
    else
      insert into public.strikes (user_id, task_id, title, xp, reasons, related, report_id)
        values (new.user_id, new.id, new.title, worth, found_reasons, coalesce(found_related, '{}'), open_report);
      if p.xp_blocked_at is null and (select count(*) from public.strikes
          where user_id = new.user_id and report_id is null and at > now() - interval '7 days') >= 3 then
        perform private.block_xp(new.user_id, false);
      end if;
    end if;
  end if;
  perform private.recount(new.user_id);
  return null;
end $$;

create trigger tell_devices after insert or delete on public.strikes
  for each row execute function private.tell_devices('score');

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
    'reports', case when private.is_head(who) then (select count(*) from private.reports where handled_at is null and not by_head) else 0 end)
  from public.progress p
  cross join lateral (select private.today(p.time_zone) as today) t
  left join public.days d on d.user_id = p.user_id and d.day = t.today
  where p.user_id = who
$$;

-- ---- The head account ------------------------------------------------------------------------------

create function private.name_of(who uuid) returns text
language sql stable set search_path = '' as $$
  select coalesce(nullif(trim(raw_user_meta_data ->> 'full_name'), ''), nullif(trim(raw_user_meta_data ->> 'name'), ''), split_part(email, '@', 1))
  from auth.users where id = who
$$;

create function private.report_details(r private.reports) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'at', r.created_at, 'by_head', r.by_head, 'xp_taken', r.xp_taken,
    'open', r.handled_at is null, 'mistake', r.mistake,
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('title', s.title, 'reasons', s.reasons, 'at', s.at, 'xp', s.xp) order by s.at)
      from public.strikes s where s.report_id = r.id), '[]'))
$$;

/* Everybody who may use the app. Other people's boards stay private: only tasks that looked like
   cheating are listed. */
create function public.head_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_head(auth.uid()) then raise exception 'Only for the head account'; end if;
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', u.id, 'name', private.name_of(u.id), 'email', u.email, 'is_head', private.is_head(u.id),
        'level', coalesce(p.level, 1), 'xp', coalesce(p.xp, 0), 'streak', coalesce(p.streak, 0),
        'finished', (select count(*) from public.rewards w where w.user_id = u.id and w.placed_at > now() - interval '7 days'),
        'xp_blocked_at', p.xp_blocked_at,
        'strikes', (select count(*) from public.strikes s where s.user_id = u.id and s.report_id is null and s.at > now() - interval '7 days'),
        'report', (select private.report_details(r) from private.reports r where r.user_id = u.id order by r.created_at desc limit 1))
      order by p.xp_blocked_at nulls last, u.email), '[]')
      from auth.users u left join public.progress p on p.user_id = u.id),
    'waiting', (select coalesce(jsonb_agg(a.email order by a.email), '[]') from private.approved_emails a
      where not exists (select 1 from auth.users u where lower(u.email) = a.email)),
    'phone_topic', (select value from private.settings where name = 'phone_topic'));
end $$;

/* 'on': can earn XP again. 'mistake': the same, and everything that was taken comes back. 'block'. */
create function public.head_xp(person uuid, what text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress; report uuid;
begin
  if not private.is_head(auth.uid()) then raise exception 'Only for the head account'; end if;
  p := private.settle(person);
  if p.user_id is null then raise exception 'This person has not opened the app yet'; end if;
  select id into report from private.reports where user_id = person order by created_at desc limit 1;
  if what = 'block' and p.xp_blocked_at is null then perform private.block_xp(person, true);
  elsif what = 'on' and p.xp_blocked_at is not null then perform private.unblock_xp(report, false);
  elsif what = 'mistake' and report is not null then perform private.unblock_xp(report, true);
  end if;
  return public.head_overview();
end $$;

create function public.head_person(new_email text, allowed boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare address text := lower(trim(new_email));
begin
  if not private.is_head(auth.uid()) then raise exception 'Only for the head account'; end if;
  if address is null or address !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'This is not an email address'; end if;
  if allowed then
    insert into private.approved_emails (email) values (address) on conflict do nothing;
  elsif exists (select 1 from auth.users where lower(email) = address) then
    raise exception 'This person already has a board';  -- removing them would delete their tasks
  else
    delete from private.approved_emails where email = address;
  end if;
  return public.head_overview();
end $$;

/* The button in the message. The link holds a secret of 64 characters that works for one report. */
create function public.turn_xp_on(key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.reports;
begin
  select * into r from private.reports where token = turn_xp_on.key;
  if not found then return '{"state": "unknown"}'; end if;
  if r.handled_at is null then perform private.unblock_xp(r.id, false); end if;
  return jsonb_build_object('state', case when r.handled_at is null then 'done' else 'already' end, 'name', private.name_of(r.user_id));
end $$;

-- The head account may also lower its goal after the first finished task.
create or replace function public.set_goal(tasks integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress; today date; d public.days;
begin
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  if tasks is null or tasks not between 1 and 99 then raise exception 'Choose a goal from 1 to 99'; end if;
  today := private.today(p.time_zone);
  select * into d from public.days where user_id = p.user_id and day = today;
  if coalesce(d.finished, 0) > 0 and tasks < coalesce(d.goal, 1) and not private.is_head(p.user_id) then
    raise exception 'The goal can only go up after your first finished task';
  end if;
  insert into public.days (user_id, day, goal) values (p.user_id, today, tasks)
    on conflict (user_id, day) do update set goal = excluded.goal;
  return private.summary(p.user_id);
end $$;

-- ---- For the Edge Function that sends the messages -------------------------------------------------

/* Hands out reports that still have to be sent, each at most once every few minutes. */
create function public.claim_reports() returns jsonb
language sql security definer set search_path = '' as $$
  with mine as (
    update private.reports set attempted_at = now(), attempts = attempts + 1
    where id in (select id from private.reports
      where handled_at is null and (emailed_at is null or pushed_at is null) and created_at > now() - interval '14 days'
        and (attempted_at is null or attempted_at < now() - least(attempts * interval '4 minutes', interval '6 hours'))
      order by created_at limit 5 for update skip locked)
    returning *)
  select coalesce(jsonb_agg(private.report_details(m) || jsonb_build_object(
    'name', private.name_of(m.user_id), 'person', (select email from auth.users where id = m.user_id), 'token', m.token,
    'email', m.emailed_at is null, 'push', m.pushed_at is null)), '[]') from mine m
$$;
create function public.report_sent(report uuid, emailed boolean, pushed boolean, problem text) returns void
language sql security definer set search_path = '' as $$
  update private.reports set emailed_at = case when emailed then now() else emailed_at end,
    pushed_at = case when pushed then now() else pushed_at end, last_error = left(problem, 500) where id = report
$$;
create function public.message_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(name, value), '{}') || jsonb_build_object('to',
    (select coalesce(jsonb_agg(u.email), '[]') from private.head_accounts h join auth.users u on u.id = h.user_id)) from private.settings
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.only_approved_accounts() to supabase_auth_admin;
revoke execute on function public.head_overview(), public.head_xp(uuid, text), public.head_person(text, boolean), public.turn_xp_on(text),
  public.claim_reports(), public.report_sent(uuid, boolean, boolean, text), public.message_settings() from public, anon, authenticated;
grant execute on function public.head_overview(), public.head_xp(uuid, text), public.head_person(text, boolean) to authenticated;
grant execute on function public.turn_xp_on(text) to anon, authenticated;
grant execute on function public.claim_reports(), public.report_sent(uuid, boolean, boolean, text), public.message_settings() to service_role;
