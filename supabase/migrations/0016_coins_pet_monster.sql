-- Coins and the shop, a pet, and a monster every week.
-- Coins are not stored anywhere: you have one for every XP, plus the prizes of beaten monsters, minus
-- what your things cost. So taking a finished task back also takes its coins back.

create table public.things (                -- everything somebody bought
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,                       -- `src/goods.ts` has the names, `src/ThingPicture.tsx` the drawings
  price integer not null check (price >= 0),
  -- The place in the park, 1200 wide and 360 high: the middle of its lower edge. Null while it is in the box.
  x integer check (x between 0 and 1200),
  y integer check (y between 40 and 360),
  flipped boolean not null default false,
  worn boolean not null default false,      -- for the pet
  bought_at timestamptz not null default now(),
  check ((x is null) = (y is null))
);
create index things_user on public.things (user_id);

create table public.pets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  kind text not null check (kind in ('cat', 'dog', 'bunny', 'fox', 'panda', 'penguin', 'dragon', 'unicorn')),
  name text not null check (char_length(trim(name)) between 1 and 20),
  began_xp integer not null,                -- it grows with the XP you earn after it moved in
  since timestamptz not null default now()
);

create table public.monsters (
  user_id uuid not null references auth.users (id) on delete cascade,
  week date not null,                       -- its first day
  kind integer not null check (kind between 0 and 15),
  hp integer not null check (hp > 0),
  coins integer not null check (coins >= 0),
  came_at timestamptz not null default now(),
  beaten_at timestamptz,
  primary key (user_id, week)
);

alter table public.things enable row level security;
alter table public.pets enable row level security;
alter table public.monsters enable row level security;
create policy "Owner reads" on public.things for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner moves" on public.things for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owner reads" on public.pets for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner reads" on public.monsters for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.things, public.pets, public.monsters from anon, authenticated;
grant select on public.things, public.pets, public.monsters to authenticated;
grant update (x, y, flipped) on public.things to authenticated;  -- the rest goes through the functions below

do $$ declare t text; begin
  foreach t in array array['things', 'pets', 'monsters'] loop
    execute format('create trigger tell_devices after insert or delete on public.%I for each row execute function private.tell_devices(''score'')', t);
  end loop;
  foreach t in array array['pets', 'monsters'] loop
    execute format('create trigger tell_devices_update after update on public.%I for each row when (old.* is distinct from new.*) execute function private.tell_devices(''score'')', t);
  end loop;
end $$;
create trigger tell_devices_worn after update on public.things for each row when (old.worn <> new.worn) execute function private.tell_devices('score');
create trigger tell_devices_moved after update on public.things for each row
  when ((old.x, old.y, old.flipped) is distinct from (new.x, new.y, new.flipped)) execute function private.tell_devices('board');

-- ---- Coins and the shop -------------------------------------------------------------------------------

/* What the shop sells. A test compares this with `src/goods.ts`. Things for the pet have the part of the
   body they are worn on. */
create function private.goods() returns table (kind text, price integer, place text)
language sql immutable set search_path = '' as $$
  values ('flowers', 40, 'park'), ('bush', 40, 'park'), ('mushrooms', 50, 'park'), ('fence', 50, 'park'),
    ('mailbox', 70, 'park'), ('lantern', 80, 'park'), ('gnome', 90, 'park'), ('picnic', 100, 'park'),
    ('campfire', 110, 'park'), ('appletree', 120, 'park'), ('balloons', 130, 'park'), ('snowman', 140, 'park'),
    ('blossom', 150, 'park'), ('lights', 160, 'park'), ('pond', 200, 'park'), ('swing', 220, 'park'),
    ('tent', 240, 'park'), ('slide', 280, 'park'), ('fountain', 400, 'park'), ('statue', 500, 'park'),
    ('treehouse', 700, 'park'), ('carousel', 1000, 'park'), ('wheel', 1300, 'park'), ('airballoon', 1600, 'park'),
    ('rainbow', 2000, 'park'), ('rocket', 2500, 'park'),
    ('partyhat', 80, 'head'), ('cap', 100, 'head'), ('flowercrown', 140, 'head'), ('wizardhat', 300, 'head'), ('crown', 900, 'head'),
    ('glasses', 100, 'eyes'), ('sunglasses', 180, 'eyes'), ('starglasses', 260, 'eyes'),
    ('bowtie', 80, 'neck'), ('scarf', 120, 'neck'), ('medal', 350, 'neck'), ('cape', 600, 'neck')
$$;

create function private.coins(p public.progress) returns integer
language sql stable set search_path = '' as $$
  select (p.xp + coalesce((select sum(m.coins) from public.monsters m where m.user_id = p.user_id and m.beaten_at is not null), 0)
    - coalesce((select sum(t.price) from public.things t where t.user_id = p.user_id), 0))::integer
$$;

/* The app chooses the id, so that a purchase that is sent twice is paid once. */
create function public.buy(id uuid, what text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress; g record;
begin
  p := private.settle(auth.uid());  -- also locks the score, so two screens cannot spend the same coins
  if p.user_id is null then raise exception 'Not logged in'; end if;
  if exists (select 1 from public.things t where t.id = buy.id and t.user_id = p.user_id) then return private.summary(p.user_id); end if;
  select * into g from private.goods() where kind = what;
  if not found then raise exception 'The shop does not have this'; end if;
  if g.place <> 'park' and exists (select 1 from public.things t where t.user_id = p.user_id and t.kind = what) then raise exception 'You already have this'; end if;
  if (select count(*) from public.things t where t.user_id = p.user_id) >= 120 then raise exception 'You have no room for more things'; end if;
  select * into p from public.progress where user_id = p.user_id;
  if private.coins(p) < g.price then raise exception 'Not enough coins'; end if;
  insert into public.things (id, user_id, kind, price) values (buy.id, p.user_id, what, g.price);
  if g.place <> 'park' then perform private.wear_it(p.user_id, buy.id, true); end if;
  return private.summary(p.user_id);
end $$;

/* You always get back what you paid. */
create function public.sell(thing uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress;
begin
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  delete from public.things where user_id = p.user_id and id = thing;
  return private.summary(p.user_id);
end $$;

-- ---- The pet ------------------------------------------------------------------------------------------

/* One thing on every part of the body. */
create function private.wear_it(who uuid, thing uuid, "on" boolean) returns void
language sql set search_path = '' as $$
  update public.things t set worn = "on" and t.id = thing
  from private.goods() g, public.things chosen, private.goods() c
  where t.user_id = who and g.kind = t.kind and chosen.id = thing and chosen.user_id = who and c.kind = chosen.kind
    and c.place <> 'park' and g.place = c.place and t.worn is distinct from ("on" and t.id = thing)
$$;
create function public.wear(thing uuid, "on" boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress;
begin
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  perform private.wear_it(p.user_id, thing, coalesce("on", false));
  return private.summary(p.user_id);
end $$;

/* The first time it moves in. Later this changes the animal or the name, and it stays as big as it is. */
create function public.choose_pet(animal text, called text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.progress;
begin
  p := private.settle(auth.uid());
  if p.user_id is null then raise exception 'Not logged in'; end if;
  insert into public.pets (user_id, kind, name, began_xp) values (p.user_id, animal, trim(called), p.xp)
    on conflict (user_id) do update set kind = excluded.kind, name = excluded.name;
  return private.summary(p.user_id);
end $$;

-- ---- The monster --------------------------------------------------------------------------------------

/* A new one every week. It is a bit stronger than what you usually do in a week. If it comes in the
   middle of a week, it is weaker, because there is less time. */
create function private.give_monster(who uuid) returns void
language plpgsql set search_path = '' as $$
declare p public.progress; today date; began date; first_day date; typical numeric; power integer;
begin
  select * into p from public.progress where user_id = who;
  today := private.today(p.time_zone);
  if exists (select 1 from public.monsters where user_id = who and week + 6 >= today) then return; end if;
  began := today - ((extract(dow from today)::integer - p.week_start + 7) % 7);
  select min(day) into first_day from public.rewards where user_id = who;
  select coalesce(sum(xp), 0) / least(4, greatest(1, ceil((began - first_day) / 7.0))) into typical
    from public.rewards where user_id = who and day >= began - 28 and day < began;
  power := greatest(50, round(least(3000, greatest(250, coalesce(typical, 0) * 1.1)) * (began + 7 - today) / 7 / 25) * 25);
  insert into public.monsters (user_id, week, kind, hp, coins)
    values (who, began, ((((began - date '2026-01-04') / 7) % 16) + 16) % 16, power, 50 + power / 5) on conflict do nothing;
end $$;

/* Every task that was finished since it came hits it with its XP. A task that was already finished on an
   earlier day does not count again (see `private.facts`), and neither does blocked XP. */
create function private.monster_hit(m public.monsters) returns integer
language sql stable set search_path = '' as $$
  select coalesce(sum(r.xp), 0)::integer from public.rewards r
  where r.user_id = m.user_id and r.placed_at >= m.came_at and r.day between m.week and m.week + 6 and r.facts is not null
$$;

/* A trophy of an earlier week stays. This week, taking a task back can also wake the monster up again. */
create function private.check_monsters(who uuid) returns void
language sql set search_path = '' as $$
  update public.monsters m set beaten_at = n.beaten from (
    select w.week, case when private.monster_hit(w) >= w.hp then coalesce(w.beaten_at, now())
        when w.week + 6 >= private.today(p.time_zone) then null else w.beaten_at end as beaten
      from public.monsters w join public.progress p using (user_id)
      where w.user_id = who and w.week > private.today(p.time_zone) - 35) n
  where m.user_id = who and m.week = n.week and m.beaten_at is distinct from n.beaten
$$;

create function private.extras(p public.progress, today date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'coins', private.coins(p),
    'pet', (select jsonb_build_object('kind', a.kind, 'name', a.name, 'grown', greatest(0, p.xp - a.began_xp),
        'wears', coalesce((select jsonb_agg(t.kind order by t.kind) from public.things t where t.user_id = p.user_id and t.worn), '[]'))
      from public.pets a where a.user_id = p.user_id),
    'monster', (select jsonb_build_object('week', m.week, 'kind', m.kind, 'hp', m.hp, 'hit', least(m.hp, private.monster_hit(m)), 'last_day', m.week + 6,
        'coins', m.coins, 'beaten', m.beaten_at is not null)
      from public.monsters m where m.user_id = p.user_id and m.week + 6 >= today order by m.week desc limit 1))
$$;

-- ---- The same functions as before, now with the monster and the coins ----------------------------------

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
    || private.extras(p, t.today)
  from public.progress p
  cross join lateral (select private.today(p.time_zone) as today) t
  left join public.days d on d.user_id = p.user_id and d.day = t.today
  where p.user_id = who
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.only_approved_accounts() to supabase_auth_admin;
revoke execute on function public.buy(uuid, text), public.sell(uuid), public.wear(uuid, boolean), public.choose_pet(text, text) from public, anon;
grant execute on function public.buy(uuid, text), public.sell(uuid), public.wear(uuid, boolean), public.choose_pet(text, text) to authenticated;
