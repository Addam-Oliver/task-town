-- Friends: one goal a week for everybody together, cheers, and giving each other tasks.
-- Boards stay private. A friend sees only first names, the numbers of the leaderboard, and a task that was
-- given to them. Everything here lives in the private schema and is reached only through the functions.

-- ---- One goal a week for everybody together -----------------------------------------------------------

create table private.team_weeks (
  week date primary key,                    -- its first day
  goal integer not null check (goal > 0),   -- tasks
  reached_at timestamptz
);
create table private.team_prizes (          -- who helped, in weeks where the goal was reached
  week date not null references private.team_weeks (week) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  coins integer not null default 50,
  primary key (week, user_id)
);
create index team_prizes_user on private.team_prizes (user_id);

/* The week of the leaderboard: it starts on the day the head account chose. */
create function private.team_week(today date) returns date
language sql stable set search_path = '' as $$
  select today - ((extract(dow from today)::integer
    - coalesce((select p.week_start from public.progress p join private.head_accounts h using (user_id) limit 1), 0) + 7) % 7)
$$;

/* Tasks that count for the team: finished for the first time, with XP, by people who show themselves.
   Somebody who hides after the goal was reached still counts, so the others keep their prize. */
create function private.team_tasks(from_day date, to_day date) returns table (user_id uuid, tasks bigint)
language sql stable set search_path = '' as $$
  select r.user_id, count(*) from public.rewards r join public.progress p using (user_id)
  where (p.on_leaderboard or exists (select 1 from private.team_prizes z where z.week = from_day and z.user_id = r.user_id)) and r.day between from_day and to_day and r.xp > 0 and r.facts is not null group by r.user_id
$$;

/* A goal a bit above what everybody together usually does. It needs at least two people. */
create function private.give_team_goal(who uuid) returns void
language plpgsql set search_path = '' as $$
declare p public.progress; began date; members integer; first_day date; usual numeric;
begin
  select * into p from public.progress where user_id = who;
  if not p.on_leaderboard then return; end if;
  began := private.team_week(private.today(p.time_zone));
  if exists (select 1 from private.team_weeks where week = began) then return; end if;
  select count(*) into members from public.progress where on_leaderboard;
  if members < 2 then return; end if;
  select min(day) into first_day from public.rewards where day >= began - 28;
  select coalesce(sum(tasks), 0) / least(4, greatest(1, ceil((began - first_day) / 7.0))) into usual from private.team_tasks(began - 28, began - 1);
  insert into private.team_weeks (week, goal) values (began, greatest(members * 5, ceil(coalesce(usual, 0) * 1.1 / 5) * 5)) on conflict do nothing;
end $$;

/* Tells the open screens of somebody else that there is something new. */
create function private.tell(who uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform realtime.send('{"part": "score"}', 'changed', 'user:' || who::text, true);
exception when others then null;
end $$;

/* Everybody who finished at least one task gets the prize. Until the week is over, undoing can take it back. */
create function private.check_team(who uuid) returns void
language plpgsql set search_path = '' as $$
declare p public.progress; t private.team_weeks; done integer;
begin
  perform private.give_team_goal(who);
  select * into p from public.progress where user_id = who;
  if not p.on_leaderboard then return; end if;
  select * into t from private.team_weeks where week = private.team_week(private.today(p.time_zone)) for update;  -- one at a time
  if not found then return; end if;
  select coalesce(sum(tasks), 0) into done from private.team_tasks(t.week, t.week + 6);
  if done >= t.goal then
    insert into private.team_prizes (week, user_id) select t.week, user_id from private.team_tasks(t.week, t.week + 6) on conflict do nothing;
  end if;
  delete from private.team_prizes z where z.week = t.week
    and (done < t.goal or (z.user_id = who and who not in (select user_id from private.team_tasks(t.week, t.week + 6))));
  if (done >= t.goal) <> (t.reached_at is not null) then
    update private.team_weeks set reached_at = case when done >= t.goal then now() end where week = t.week;
    perform private.tell(user_id) from public.progress where on_leaderboard and user_id <> who;
  end if;
end $$;

create function private.team(p public.progress) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('week', w.week, 'last_day', w.week + 6, 'goal', w.goal, 'reached', w.reached_at is not null, 'coins', 50,
      'done', coalesce((select sum(tasks) from private.team_tasks(w.week, w.week + 6)), 0),
      'mine', coalesce((select tasks from private.team_tasks(w.week, w.week + 6) where user_id = p.user_id), 0))
    from private.team_weeks w where p.on_leaderboard and w.week = private.team_week(private.today(p.time_zone))
$$;

create or replace function private.coins(p public.progress) returns integer
language sql stable set search_path = '' as $$
  select (p.xp + coalesce((select sum(m.coins) from public.monsters m where m.user_id = p.user_id and m.beaten_at is not null), 0)
    + coalesce((select sum(z.coins) from private.team_prizes z where z.user_id = p.user_id), 0)
    - coalesce((select sum(t.price) from public.things t where t.user_id = p.user_id), 0))::integer
$$;

-- ---- Cheers ------------------------------------------------------------------------------------------------

/* Only these, so nobody can write something unkind. `src/friends.ts` has the words. */
create table private.cheers (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('great', 'you-can', 'high-five', 'wow', 'keep-going', 'thanks')),
  sent_at timestamptz not null default now(),
  seen_at timestamptz
);
create index cheers_to on private.cheers (to_id) where seen_at is null;
create index cheers_from on private.cheers (from_id, sent_at);

/* Somebody you can see and who can see you. */
create function private.are_friends(a uuid, b uuid) returns boolean
language sql stable set search_path = '' as $$
  select a <> b and (select count(*) from public.progress where user_id in (a, b) and on_leaderboard) = 2
$$;

create function public.cheer(friend uuid, what text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(private.are_friends(auth.uid(), friend), false) then raise exception 'This is not one of your friends'; end if;
  perform 1 from public.progress where user_id = auth.uid() for update;  -- one at a time, so the limit holds
  if (select count(*) from private.cheers where from_id = auth.uid() and to_id = friend and sent_at > now() - interval '1 day') >= 5 then
    raise exception 'That was enough cheering for today';
  end if;
  insert into private.cheers (from_id, to_id, kind) values (auth.uid(), friend, what);
  perform private.tell(friend);
end $$;

create function public.seen_cheers(ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update private.cheers set seen_at = now() where to_id = auth.uid() and id = any (ids) and seen_at is null
$$;

-- ---- Giving tasks --------------------------------------------------------------------------------------------

alter table public.tasks add column given_by text check (char_length(given_by) <= 100);  -- the first name of the friend it came from

create table private.sent_tasks (
  id uuid primary key,
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 300),
  size text not null check (size in ('small', 'medium', 'large')),
  notes text not null default '' check (char_length(notes) <= 10000),
  due_date date,
  due_time time(0),
  checklist jsonb not null default '[]' check (jsonb_typeof(checklist) = 'array'),
  -- waiting for an answer, accepted, declined, back (the giver took it back), finished, removed (deleted by the friend).
  -- A task that is declined, taken back or removed returns to the board of the giver, so it never gets lost.
  status text not null default 'waiting' check (status in ('waiting', 'accepted', 'declined', 'back', 'finished', 'removed')),
  own jsonb,                                -- the task as it was on the board of the giver, to put it back
  made_at timestamptz not null default now(),
  sent_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  answer_seen boolean not null default true -- by the giver
);
create index sent_tasks_to on private.sent_tasks (to_id, status);
create index sent_tasks_from on private.sent_tasks (from_id, sent_at);

/* Gives a task to a friend: one from your board (`from_board`), which leaves it, or a new one (`task`).
   The app chooses the id, so that sending twice gives one task. The accepted task has the same id. */
create function public.give_task(id uuid, friend uuid, from_board uuid default null, task jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t public.tasks; began timestamptz; steps jsonb;
begin
  if me is null then raise exception 'Not logged in'; end if;
  if exists (select 1 from private.sent_tasks s where s.id = give_task.id and s.from_id = me) then return private.summary(me); end if;
  if not coalesce(private.are_friends(me, friend), false) then raise exception 'This is not one of your friends'; end if;
  perform 1 from public.progress where user_id = me for update;
  if (select count(*) from private.sent_tasks s where s.from_id = me and s.to_id = friend and s.status = 'waiting') >= 10
    or (select count(*) from private.sent_tasks s where s.from_id = me and s.sent_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many tasks are waiting for an answer';
  end if;
  if from_board is not null then
    select * into t from public.tasks where tasks.id = from_board and user_id = me for update;
    if not found then raise exception 'This task is not on your board'; end if;
    if t.status = 'completed' then raise exception 'This task is already finished'; end if;
    if t.repeats is not null then raise exception 'A repeating task stays with you'; end if;
    if t.given_by is not null then raise exception 'This task was given to you'; end if;
    select made_at into began from private.task_log where user_id = me and task_id = t.id;
  else
    t.title := trim(task ->> 'title'); t.size := coalesce(task ->> 'size', 'medium'); t.notes := coalesce(task ->> 'notes', '');
    t.due_date := (task ->> 'due_date')::date; t.due_time := case when task ->> 'due_date' is not null then (task ->> 'due_time')::time end;
    t.checklist := coalesce(task -> 'checklist', '[]');
  end if;
  -- Only real steps travel to somebody else, whatever a browser sent.
  select coalesce(jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'text', left(coalesce(e ->> 'text', ''), 500), 'done', coalesce(e -> 'done' = 'true', false)) order by n), '[]')
    into steps from jsonb_array_elements(t.checklist) with ordinality x(e, n) where jsonb_typeof(e) = 'object' and n <= 100;
  insert into private.sent_tasks (id, from_id, to_id, title, size, notes, due_date, due_time, checklist, own, made_at)
    values (give_task.id, me, friend, t.title, t.size, left(t.notes, 10000), t.due_date, t.due_time, steps, case when from_board is not null then to_jsonb(t) end, coalesce(began, now()));
  if from_board is not null then delete from public.tasks where tasks.id = from_board and user_id = me; end if;
  perform private.tell(friend);
  return private.summary(me);
end $$;

/* Puts a given task back on the board of the giver, as it was. */
create function private.bring_home(s private.sent_tasks) returns void
language plpgsql set search_path = '' as $$
declare t public.tasks;
begin
  if not exists (select 1 from auth.users where id = s.from_id) then return; end if;
  if s.own is not null then
    t := jsonb_populate_record(null::public.tasks, s.own);
    if not exists (select 1 from public.categories where id = t.category_id and user_id = s.from_id) then t.category_id := null; end if;
  else
    t.id := gen_random_uuid(); t.title := s.title; t.size := s.size; t.notes := s.notes; t.due_date := s.due_date; t.due_time := s.due_time;
    t.checklist := s.checklist; t.status := 'not_started'; t.focus_seconds := 0; t.created_at := now();
    t.position := (select coalesce(max(position), 0) + 1000 from public.tasks where user_id = s.from_id and status = 'not_started');
    update private.sent_tasks set own = jsonb_build_object('id', t.id) where id = s.id;  -- only to find it again
  end if;
  insert into public.tasks (id, user_id, title, size, due_date, due_time, category_id, notes, checklist, status, position, previous_id, focus_seconds, given_by, created_at)
    values (t.id, s.from_id, t.title, t.size, t.due_date, t.due_time, t.category_id, t.notes, t.checklist, t.status, t.position, t.previous_id, t.focus_seconds, t.given_by, t.created_at)
    on conflict (id) do nothing;
end $$;

create function public.answer_task(id uuid, take boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); s private.sent_tasks;
begin
  select * into s from private.sent_tasks x where x.id = answer_task.id and x.to_id = me and x.status = 'waiting' for update;
  if found then
    update private.sent_tasks x set status = case when take then 'accepted' else 'declined' end, changed_at = now(), answer_seen = false where x.id = s.id;
    if take then
      insert into public.tasks (id, user_id, title, size, due_date, due_time, notes, checklist, given_by, position)
        values (s.id, me, s.title, s.size, s.due_date, s.due_time, s.notes, s.checklist, private.short_name(s.from_id),
          (select coalesce(max(position), 0) + 1000 from public.tasks where user_id = me and status = 'not_started'));
      -- For the checkers it is as old as it is for the giver.
      update private.task_log set made_at = least(made_at, s.made_at) where user_id = me and task_id = s.id;
    else
      perform private.bring_home(s);
    end if;
    perform private.tell(s.from_id);
  end if;
  return private.summary(me);
end $$;

/* As long as there is no answer, the giver can take it back. */
create function public.take_back(id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); s private.sent_tasks;
begin
  select * into s from private.sent_tasks x where x.id = take_back.id and x.from_id = me and x.status = 'waiting' for update;
  if found then
    update private.sent_tasks x set status = 'back', changed_at = now() where x.id = s.id;
    perform private.bring_home(s);
    perform private.tell(s.to_id);
  end if;
  return private.summary(me);
end $$;

create function public.seen_answers(ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update private.sent_tasks set answer_seen = true where from_id = auth.uid() and id = any (ids) and not answer_seen
$$;

/* The giver hears when the friend finishes the task, and gets it back when the friend deletes it. */
create function private.given_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s private.sent_tasks; now_is text;
begin
  select * into s from private.sent_tasks where id = coalesce(new.id, old.id) and to_id = coalesce(new.user_id, old.user_id) for update;
  if not found then return null; end if;
  now_is := case when tg_op = 'DELETE' then case when old.status = 'completed' then 'finished' else 'removed' end
    when new.status = 'completed' then 'finished' else 'accepted' end;
  if now_is = s.status or s.status not in ('accepted', 'finished', 'removed') then return null; end if;
  if s.status = 'removed' then  -- the friend undid the deleting
    delete from public.tasks where id = (select (own ->> 'id')::uuid from private.sent_tasks where id = s.id) and user_id = s.from_id and status <> 'completed';
  end if;
  update private.sent_tasks set status = now_is, changed_at = now(), answer_seen = now_is = 'accepted' where id = s.id;
  if now_is = 'removed' then perform private.bring_home(s); end if;
  perform private.tell(s.from_id);
  return null;
end $$;

/* When the account of the friend is removed, the giver gets the open tasks back. */
create function private.friend_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status in ('waiting', 'accepted') then perform private.bring_home(old); end if;
  return null;
end $$;
create trigger friend_left after delete on private.sent_tasks for each row execute function private.friend_left();
create trigger given_task after insert or delete or update of status on public.tasks for each row execute function private.given_task();

/* The leaderboard, now with the team, the friends you can cheer, and the tasks you gave. */
create or replace function public.leaderboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.progress; began date;
begin
  select * into me from public.progress where user_id = auth.uid();
  if not found then raise exception 'Not logged in'; end if;
  began := private.team_week(private.today(me.time_zone));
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
      'people', (select jsonb_agg(jsonb_build_object('name', private.short_name(user_id), 'me', user_id = me.user_id, 'level', level, 'xp', xp, 'tasks', tasks,
          'id', case when me.on_leaderboard and user_id <> me.user_id then user_id end,
          'cheers', 5 - (select count(*) from private.cheers c where c.from_id = me.user_id and c.to_id = score.user_id and c.sent_at > now() - interval '1 day'))
        order by xp desc, tasks desc, user_id) from score),
      'last', (select jsonb_build_object('name', private.short_name(user_id), 'me', user_id = me.user_id, 'xp', before)
        from score where before > 0 order by before desc, user_id limit 1),
      'team', private.team(me),
      'given', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', private.short_name(s.to_id), 'title', s.title, 'status', s.status, 'changed_at', s.changed_at) order by s.sent_at desc) from (
        select * from private.sent_tasks where from_id = me.user_id and status <> 'back' and (status in ('waiting', 'accepted') or changed_at > now() - interval '14 days') order by sent_at desc limit 30) s), '[]')));
end $$;

-- ---- The same functions as before, now with friends ------------------------------------------------------------

create or replace function private.extras(p public.progress, today date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'coins', private.coins(p),
    'pet', (select jsonb_build_object('kind', a.kind, 'name', a.name, 'grown', greatest(0, p.xp - a.began_xp),
        'wears', coalesce((select jsonb_agg(t.kind order by t.kind) from public.things t where t.user_id = p.user_id and t.worn), '[]'))
      from public.pets a where a.user_id = p.user_id),
    'monster', (select jsonb_build_object('week', m.week, 'kind', m.kind, 'hp', m.hp, 'hit', least(m.hp, private.monster_hit(m)), 'last_day', m.week + 6,
        'coins', m.coins, 'beaten', m.beaten_at is not null)
      from public.monsters m where m.user_id = p.user_id and m.week + 6 >= today order by m.week desc limit 1),
    'team', private.team(p),
    'friends', case when p.on_leaderboard then coalesce((select jsonb_agg(jsonb_build_object('id', o.user_id, 'name', private.short_name(o.user_id)) order by private.short_name(o.user_id), o.user_id)
      from public.progress o where o.on_leaderboard and o.user_id <> p.user_id), '[]') else '[]' end,
    'cheers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', private.short_name(c.from_id), 'kind', c.kind) order by c.sent_at) from (
      select * from private.cheers where to_id = p.user_id and seen_at is null and sent_at > now() - interval '14 days' order by sent_at desc limit 10) c), '[]'),
    'inbox', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', private.short_name(s.from_id), 'title', s.title, 'size', s.size, 'due_date', s.due_date, 'due_time', s.due_time,
        'notes', s.notes, 'steps', jsonb_array_length(s.checklist)) order by s.sent_at) from private.sent_tasks s where s.to_id = p.user_id and s.status = 'waiting'), '[]'),
    'answers', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', private.short_name(s.to_id), 'title', s.title, 'status', s.status) order by s.changed_at) from (
      select * from private.sent_tasks where from_id = p.user_id and not answer_seen and changed_at > now() - interval '30 days' order by changed_at desc limit 20) s), '[]'))
$$;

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
  perform private.give_monster(who);
  perform private.give_team_goal(who);
  return p;
end $$;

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
  perform private.check_monsters(who);
  perform private.check_team(who);
end $$;

revoke all on private.team_weeks, private.team_prizes, private.cheers, private.sent_tasks from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.only_approved_accounts() to supabase_auth_admin;
revoke execute on function public.cheer(uuid, text), public.seen_cheers(uuid[]), public.give_task(uuid, uuid, uuid, jsonb), public.answer_task(uuid, boolean),
  public.take_back(uuid), public.seen_answers(uuid[]), public.leaderboard() from public, anon;
grant execute on function public.cheer(uuid, text), public.seen_cheers(uuid[]), public.give_task(uuid, uuid, uuid, jsonb), public.answer_task(uuid, boolean),
  public.take_back(uuid), public.seen_answers(uuid[]), public.leaderboard() to authenticated;
