-- The checkers know real words now, so "gegr" or "tshea" is seen as easily as "asdkjfh". The head
-- account hears what they find in its own tasks, but keeps its XP. And the head account can give
-- somebody all XP back that the checkers ever took.

-- ---- Words -------------------------------------------------------------------------------------

-- Filled from supabase/words.txt (made by scripts/make-words.mjs) with private.load_words.
create table private.words (word text primary key);

create function private.load_words(content text) returns integer
language plpgsql set search_path = '' as $$
declare n integer;
begin
  if content !~ '(^|\n)milk\s' then raise exception 'This is not the word file'; end if;
  delete from private.words;
  insert into private.words select distinct w from regexp_split_to_table(content, '[\r\n]+') w where w <> '';
  get diagnostics n = row_count;
  return n;
end $$;

-- Is this a word, as far as we know? Other alphabets always are.
create function private.is_word(raw text) returns boolean
language plpgsql stable set search_path = '' as $$
declare w text := lower(raw); ending text; odd integer;
begin
  if private.is_mash(raw) then return false; end if;
  if w !~ '^[a-z]+$' then return length(w) > 1; end if;
  if raw = upper(raw) and length(raw) between 2 and 3 then return true; end if;  -- an abbreviation
  if exists (select 1 from private.words x where x.word = w) then return true; end if;
  foreach ending in array array['s', 'es', 'ed', 'ing'] loop
    if length(w) > length(ending) + 2 and right(w, length(ending)) = ending
      and exists (select 1 from private.words x where x.word = left(w, -length(ending))) then return true; end if;
  end loop;
  if length(w) < 6 then return false; end if;
  -- A longer word we do not know is fine when it is built like one: three letters at a time.
  select count(*) into odd from generate_series(1, length(w)) i
    where not exists (select 1 from private.words x where x.word = '~' || substr('^' || w || '$', i, 3));
  return odd = 0 or odd = 1 and length(w) >= 8;
end $$;

-- True when nothing in a title is a word. One real word is enough, so names and slang do no harm.
create function private.no_words(title text[]) returns boolean
language plpgsql stable set search_path = '' as $$
declare words text[]; good text[];
begin
  if not exists (select 1 from private.words) then return false; end if;  -- not filled yet
  -- Without accents and apostrophes. "P.E." is "PE", and "room12" is "room".
  select array_agg(w) into words from regexp_split_to_table(regexp_replace(regexp_replace(
    normalize(array_to_string(title, ' '), nfkd), '[\u0300-\u036f''\u2019]', '', 'g'), '\m([[:alpha:]])\.', '\1', 'g'), '[^[:alpha:]]+') w where w <> '';
  if words is null then return false; end if;
  select coalesce(array_agg(w), '{}') into good from unnest(words) w where private.is_word(w);
  if cardinality(good) = cardinality(words) or cardinality(good) >= 2 or exists (select 1 from unnest(good) w where length(w) >= 3) then
    return false;
  end if;
  -- A sentence in a language we do not know: some of it is still built like words.
  return not (cardinality(words) >= 3 and exists (select 1 from unnest(words) w where w ~* '^[a-z]{4,}$' and not private.is_mash(w)
    and not exists (select 1 from generate_series(1, length(w)) i
      where not exists (select 1 from private.words x where x.word = '~' || substr('^' || lower(w) || '$', i, 3)))));
end $$;

create or replace function private.title_problem(title text) returns text
language plpgsql stable set search_path = '' as $$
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
    from regexp_split_to_table(title, '\s+') w
    where w !~* '(://|www\.|@|\w\.(com|org|net|edu|gov|io|co|ai|app|dev|me|tv|info|eu|us|uk|ca|au|il|de|fr|es|it|nl|pl)([/:?.]|$))';
  if words is null then return null; end if;
  if cardinality(words) >= 3 and (select count(distinct lower(w)) from unnest(words) w) = 1 then return 'random'; end if;
  select coalesce(sum(length(w)) filter (where private.is_mash(w)), 0), sum(length(w)) into bad, total from unnest(words) w;
  return case when bad > 0 and bad * 2 >= total or private.no_words(words) then 'random' end;
end $$;

-- ---- What was found, also for the head account ---------------------------------------------------

alter table public.rewards add column noticed text[];  -- only for the head account: why others would get no XP
alter table public.strikes add column facts text[];    -- for the quests, in case the XP is given back

-- The newest tasks that the checkers stopped, or for the head account: would have stopped.
create function private.found(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('task_id', f.task_id, 'title', f.title, 'reasons', f.reasons, 'at', f.at) order by f.at desc), '[]')
  from (select * from (
      select s.task_id, s.title, s.reasons, s.at from public.strikes s where s.user_id = who
      union all
      select w.task_id, t.title, w.noticed, w.placed_at from public.rewards w join public.tasks t on t.id = w.task_id and t.user_id = w.user_id
        where w.user_id = who and w.noticed is not null and w.placed_at > now() - interval '7 days') a
    order by a.at desc limit 30) f
$$;

create or replace function private.reward_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.progress; worth integer := private.xp_for(new.size); found_reasons text[]; found_related uuid[];
  open_report uuid; no_xp boolean; today date; log private.task_log;
  noted text[]; true_facts text[];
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
    select array_agg(s.reason), (select array_agg(distinct x) from private.suspicions(new, p.time_zone) q, unnest(q.related) x)
      into found_reasons, found_related from private.suspicions(new, p.time_zone) s;
    -- The head account only hears what was found. It always keeps its XP.
    if private.is_head(new.user_id) then noted := found_reasons; found_reasons := null; end if;
    update private.task_log set finished_at = clock_timestamp(), key = private.title_key(new.title)
      where user_id = new.user_id and task_id = new.id returning * into log;
    no_xp := log.spent;
    true_facts := private.facts(new, case when tg_op = 'UPDATE' then old.status end, log, p.time_zone);
    if p.xp_blocked_at is not null then
      select id into open_report from private.reports where user_id = new.user_id and handled_at is null order by created_at desc limit 1;
    end if;
    if found_reasons is null then
      no_xp := coalesce(no_xp, false) or p.xp_blocked_at is not null;
      insert into public.rewards (user_id, task_id, xp, withheld, report_id, day, neighborhood, facts, noticed)
        values (new.user_id, new.id, case when no_xp then 0 else worth end, case when no_xp then worth else 0 end, open_report,
          today, p.unlocked, true_facts, noted);
      update private.task_log set spent = no_xp, first_day = coalesce(first_day, today) where user_id = new.user_id and task_id = new.id;
    else
      insert into public.strikes (user_id, task_id, title, xp, reasons, related, report_id, facts)
        values (new.user_id, new.id, new.title, worth, found_reasons, coalesce(found_related, '{}'), open_report, true_facts);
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

-- ---- Giving XP back ------------------------------------------------------------------------------

-- How much XP of finished tasks somebody did not get, or lost again.
create function private.owed(who uuid) returns integer
language sql stable set search_path = '' as $$
  select (coalesce((select sum(withheld) from public.rewards where user_id = who), 0)
    + coalesce((select sum(s.xp) from public.strikes s join private.task_log l using (user_id, task_id)
        where s.user_id = who and l.finished_at is not null), 0))::integer
$$;

-- The checkers were wrong: XP on, everything back, no strikes. Gives back how much it was.
create function private.give_back(who uuid) returns integer
language plpgsql set search_path = '' as $$
declare p public.progress; before integer; affected date[];
begin
  p := private.settle(who);
  if p.user_id is null then return 0; end if;
  before := private.total_xp(who);
  update public.progress set xp_blocked_at = null where user_id = who;
  update private.reports set handled_at = coalesce(handled_at, now()), mistake = true where user_id = who;

  select array_agg(distinct d) into affected from (
    select w.day from public.rewards w where w.user_id = who and w.withheld > 0
    union all select (l.finished_at at time zone p.time_zone)::date from public.strikes s join private.task_log l using (user_id, task_id)
      where s.user_id = who and l.finished_at is not null) x(d);
  update public.rewards set xp = xp + withheld, withheld = 0, report_id = null where user_id = who and withheld > 0;
  insert into public.rewards (user_id, task_id, xp, day, neighborhood, placed_at, facts)
    select s.user_id, s.task_id, s.xp, (l.finished_at at time zone p.time_zone)::date, p.unlocked, l.finished_at, s.facts
    from public.strikes s join private.task_log l using (user_id, task_id)
    where s.user_id = who and l.finished_at is not null on conflict do nothing;
  delete from public.strikes where user_id = who;
  update private.task_log set spent = false where user_id = who and spent;

  -- The goals and the quests of those days count these tasks too now.
  update public.days d set finished = (select count(*) from public.rewards w where w.user_id = who and w.day = d.day)
    where d.user_id = who and d.day = any (affected);
  update public.quests q set done_at = now() where q.user_id = who and q.day = any (affected)
    and q.done_at is null and private.quest_have(q) >= q.target;
  perform private.recount(who);
  return private.total_xp(who) - before;
end $$;

-- Turns XP back on. If it was a mistake, everything that was taken comes back too.
create or replace function private.unblock_xp(report uuid, was_mistake boolean) returns void
language plpgsql set search_path = '' as $$
declare r private.reports;
begin
  select * into r from private.reports where id = report for update;
  if not found then raise exception 'Unknown report'; end if;
  perform private.settle(r.user_id);
  if r.handled_at is null then
    update public.progress set xp_blocked_at = null where user_id = r.user_id;
  end if;
  update private.reports set handled_at = coalesce(handled_at, now()) where id = report;
  if was_mistake then perform private.give_back(r.user_id); end if;
end $$;

create or replace function public.head_xp(person uuid, what text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress; report uuid;
begin
  if not private.is_head(auth.uid()) then raise exception 'Only for the head account'; end if;
  p := private.settle(person);
  if p.user_id is null then raise exception 'This person has not opened the app yet'; end if;
  select id into report from private.reports where user_id = person order by created_at desc limit 1;
  if what = 'block' and p.xp_blocked_at is null then perform private.block_xp(person, true);
  elsif what = 'on' and p.xp_blocked_at is not null then perform private.unblock_xp(report, false);
  elsif what = 'mistake' then perform private.give_back(person);
  end if;
  return public.head_overview();
end $$;

-- The page behind the button in a message: also how much XP could come back.
create or replace function public.turn_xp_on(key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.reports;
begin
  select * into r from private.reports where token = turn_xp_on.key;
  if not found then return '{"state": "unknown"}'; end if;
  if r.handled_at is null then perform private.unblock_xp(r.id, false); end if;
  return jsonb_build_object('state', case when r.handled_at is null then 'done' else 'already' end, 'name', private.name_of(r.user_id),
    'owed', case when private.is_newest(r) then private.owed(r.user_id) else 0 end);
end $$;

-- An old message must not decide about something newer.
create function private.is_newest(r private.reports) returns boolean
language sql stable set search_path = '' as $$
  select not exists (select 1 from private.reports n where n.user_id = r.user_id and n.created_at > r.created_at)
$$;

create function public.give_xp_back(key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.reports;
begin
  select * into r from private.reports where token = give_xp_back.key;
  if not found or not private.is_newest(r) then return '{"state": "unknown"}'; end if;
  return jsonb_build_object('state', 'back', 'name', private.name_of(r.user_id), 'xp', private.give_back(r.user_id));
end $$;

create or replace function public.head_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_head(auth.uid()) then raise exception 'Only for the head account'; end if;
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', u.id, 'name', private.name_of(u.id), 'email', u.email, 'is_head', private.is_head(u.id),
        'level', coalesce(p.level, 1), 'xp', coalesce(p.xp, 0), 'streak', coalesce((private.summary(u.id) ->> 'streak')::integer, 0),
        'finished', (select count(*) from public.rewards w where w.user_id = u.id and w.placed_at > now() - interval '7 days'),
        'xp_blocked_at', p.xp_blocked_at,
        'strikes', (select count(*) from public.strikes s where s.user_id = u.id and s.report_id is null and s.at > now() - interval '7 days'),
        'report', (select private.report_details(r) from private.reports r where r.user_id = u.id order by r.created_at desc limit 1),
        'found', private.found(u.id), 'owed', private.owed(u.id))
      order by p.xp_blocked_at nulls last, u.email), '[]')
      from auth.users u left join public.progress p on p.user_id = u.id),
    'waiting', (select coalesce(jsonb_agg(a.email order by a.email), '[]') from private.approved_emails a
      where not exists (select 1 from auth.users u where lower(u.email) = a.email)),
    'phone_topic', (select value from private.settings where name = 'phone_topic'));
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
    'noticed', case when private.is_head(who) then private.found(who) end,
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

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.only_approved_accounts() to supabase_auth_admin;
revoke execute on function public.give_xp_back(text) from public;
grant execute on function public.give_xp_back(text) to anon, authenticated;
