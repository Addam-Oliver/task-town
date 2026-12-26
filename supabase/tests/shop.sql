-- Checks coins, the shop, the pet and the monster on an EMPTY, THROWAWAY database. Never run it on the real project.
do $$ begin
  if (select count(*) from auth.users) > 0 then raise exception 'This database has users. Stopping.'; end if;
end $$;
create table public.clock (day date); insert into public.clock values ('2027-01-06');  -- a Wednesday
grant select on public.clock to authenticated;
create or replace function private.today(tz text) returns date
  language sql stable set search_path = '' as $$ select day from public.clock $$;
-- Quests give extra XP. They have their own tests (quests.sql), so there are none here.
create or replace function private.give_quests(who uuid) returns void language sql as $$ $$;
insert into private.approved_emails values ('a@test.dev'), ('b@test.dev'), ('c@test.dev');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.dev'), ('00000000-0000-0000-0000-00000000000b', 'b@test.dev'), ('00000000-0000-0000-0000-00000000000c', 'c@test.dev');
insert into private.head_accounts values ('00000000-0000-0000-0000-00000000000a');  -- never judged, so tasks can be finished at once

create function public.expect(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, expected %', what, got, want; end if;
  raise notice 'PASS %', what;
end $$;
create function public.as_user(c text) returns void language sql as $$
  select set_config('request.jwt.sub', '00000000-0000-0000-0000-00000000000' || c, false) $$;
create function public.at(p text) returns text language sql as $$ select public.open_day('UTC') #>> string_to_array(p, '.') $$;
create function public.finish(s text default 'medium', title text default 'Real work') returns uuid language sql as $$
  insert into public.tasks (user_id, title, size, status) values (auth.uid(), title, s, 'completed') returning id $$;
create function public.next_day(n int default 1) returns void language sql security definer as $$ update public.clock set day = day + n $$;
create function public.refused(what text, command text, because text default null) returns void language plpgsql as $$
begin
  begin execute command; exception when others then
    if because is not null and sqlerrm not like '%' || because || '%' then raise exception 'FAIL %: refused because %', what, sqlerrm; end if;
    raise notice 'PASS %', what; return;
  end;
  raise exception 'FAIL %: it was allowed', what;
end $$;
create function public.n(i int) returns uuid language sql immutable as $$ select ('30000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;

select as_user('a'); set role authenticated;

-- ---- The monster -----------------------------------------------------------------------------------------
select expect('a monster comes with the first visit', at('monster.week') || ' ' || at('monster.last_day'), '2027-01-03 2027-01-09');
select expect('in the middle of a week it is weaker', at('monster.hp'), '150');  -- 250 * 4/7
select expect('its prize', at('monster.coins'), '80');
select expect('everybody has the same one that week', at('monster.kind'), '4');
select finish('large', 'one'), finish('medium', 'two');
select expect('every finished task hits it with its XP', at('monster.hit') || at('monster.beaten'), '75false');
select expect('and gives coins', at('coins'), '75');
update tasks set size = 'small' where title = 'two';
select expect('a changed size changes the hit', at('monster.hit'), '60');
select finish('large', 'three'), finish('large', 'four');
select expect('it is beaten, never below nothing', at('monster.hit') || at('monster.beaten'), '150true');
select expect('the prize is paid', at('coins'), '240');  -- 160 XP + 80
update tasks set status = 'in_progress' where title = 'four';
select expect('taking a task back wakes it up', at('monster.hit') || at('monster.beaten') || ' ' || at('coins'), '110false 110');
update tasks set status = 'completed' where title = 'four';
select expect('and finishing it again beats it again', at('monster.beaten') || ' ' || at('coins'), 'true 240');
select set_week_start(1);
select expect('another first day of the week brings no second monster', (select count(*) from monsters), 1::bigint);
select set_week_start(0);
select next_day(3);
select expect('it stays until its last day', at('monster.week'), '2027-01-03');
select next_day(1);
select expect('then a new one comes', at('monster.week') || ' ' || at('monster.kind') || ' ' || at('monster.beaten'), '2027-01-10 5 false');
select expect('as strong as a normal week needs', at('monster.hp') || ' ' || at('monster.coins'), '250 100');
select expect('the trophy and the coins stay', (select count(*) from monsters where beaten_at is not null)::text || at('coins'), '1240');
update tasks set status = 'in_progress' where title = 'one';
select expect('taking back a task of last week does not', (select count(*) from monsters where beaten_at is not null), 1::bigint);
update tasks set status = 'completed' where title = 'one';
select expect('a task that was finished last week does not hit this one', at('monster.hit'), '0');
select finish('large', 'w' || i) from generate_series(1, 20) i;
select expect('a busy week', at('monster.hit'), '250');
select next_day(7);
select expect('makes the next one stronger', at('monster.hp')::int, 650);  -- (1000 + 160) / 2 * 1.1, in steps of 25
select next_day(70);
select expect('a quiet time makes it weak again', at('monster.hp'), '250');
select expect('no monsters for weeks away', (select count(*) from monsters), 4::bigint);
select refused('nobody beats it by hand', $$update monsters set beaten_at = now()$$);

-- ---- The shop ----------------------------------------------------------------------------------------------
select expect('coins: XP and prizes', at('coins'), (1160 + 80 + 100)::text);
select expect('buying costs coins', buy(n(1), 'fountain') ->> 'coins', '940');
select expect('a new thing waits in the box', (select x is null and not worn and price = 400 from things), true);
select expect('sent twice, paid once', buy(n(1), 'fountain') ->> 'coins', '940');
select expect('two of the same are fine for the park', buy(n(2), 'flowers') ->> 'coins' || (buy(n(3), 'flowers') ->> 'coins'), '900860');
select refused('not enough coins', $$select buy(n(4), 'carousel')$$, 'Not enough coins');
select refused('the shop does not have everything', $$select buy(n(4), 'spaceship')$$, 'does not have this');
select expect('a refused purchase costs nothing', at('coins'), '860');
update things set x = 300, y = 250, flipped = true where id = n(1);
select expect('it can be put in the park', (select x || ' ' || y from things where id = n(1)), '300 250');
select refused('not outside of it', $$update things set x = 1300, y = 250$$);
select refused('and not halfway', $$update things set x = 100, y = null$$);
select refused('nobody changes the price', $$update things set price = 0$$);
select refused('or what it is', $$update things set kind = 'rocket'$$);
select refused('or takes things without paying', $$insert into things (user_id, kind, price) values (auth.uid(), 'rocket', 0)$$);
select refused('or throws them away without the shop', $$delete from things$$);
select expect('selling gives everything back', sell(n(1)) ->> 'coins', '1260');
select expect('selling again gives nothing', sell(n(1)) ->> 'coins', '1260');
update tasks set status = 'in_progress' where title like 'w%';
select expect('coins of tasks that are taken back are gone', at('coins')::int, 260);
select buy(n(5), 'picnic'), buy(n(6), 'campfire');
update tasks set status = 'in_progress' where title in ('one', 'three', 'four');
select expect('spending first and taking back later leaves a debt', at('coins')::int, -100);
select refused('then nothing can be bought', $$select buy(n(7), 'flowers')$$, 'Not enough coins');
update tasks set status = 'completed';
select expect('until the work is done again', at('coins')::int, 1050);

-- ---- The pet -----------------------------------------------------------------------------------------------
select expect('no pet yet', at('pet'), null);
select expect('a pet moves in, small', choose_pet('fox', ' Rusty ') #> '{pet}', '{"kind": "fox", "name": "Rusty", "grown": 0, "wears": []}'::jsonb);
select finish('large', 'for the pet');
select expect('it grows with every task', at('pet.grown'), '50');
select expect('another animal stays as big', choose_pet('dragon', 'Rusty') #>> '{pet,grown}', '50');
select refused('only animals from the list', $$select choose_pet('shark', 'Bob')$$);
select refused('it needs a name', $$select choose_pet('cat', '  ')$$);
update tasks set status = 'in_progress' where title in ('for the pet', 'one');
select expect('it never gets smaller than when it came', at('pet.grown'), '0');
update tasks set status = 'completed';
select expect('it wears what you buy at once', buy(n(10), 'partyhat') #>> '{pet,wears}', '["partyhat"]');
select expect('one hat at a time', buy(n(11), 'cap') #>> '{pet,wears}', '["cap"]');
select expect('and glasses with it', buy(n(12), 'glasses') #>> '{pet,wears}', '["cap", "glasses"]');
select refused('one of each is enough', $$select buy(n(13), 'cap')$$, 'already have');
select expect('the other hat again', wear(n(10), true) #>> '{pet,wears}', '["glasses", "partyhat"]');
select expect('and nothing', (select wear(n(10), false) #>> '{pet,wears}' from (select wear(n(12), false)) x), '[]');
select expect('a fountain is not a hat', wear(n(5), true) #>> '{pet,wears}', '[]');

-- ---- Other people --------------------------------------------------------------------------------------------
reset role; insert into private.task_log select '00000000-0000-0000-0000-00000000000b', gen_random_uuid() where false; set role authenticated;
select as_user('b'); select open_day('UTC');
select expect('nobody sees the things of somebody else', (select count(*) from things) + (select count(*) from pets), 0::bigint);
update things set x = 5, y = 100;
select expect('or sells them', sell(n(2)) ->> 'coins', '0');
select wear(n(11), true);
select as_user('a');
select expect('they are all still there', (select count(*) from things where id in (n(2), n(11)) and x is null and not worn), 2::bigint);
-- Somebody who is judged: a task that gives no XP gives no coins and does not hit.
select as_user('b');
select finish('large', 'Quickly made');
select expect('a strike gives no coins and no hit', at('coins') || at('monster.hit') || jsonb_array_length(open_day('UTC') -> 'strikes'), '001');
reset role; set role anon;
select refused('without a login there is no shop', $$select public.buy(gen_random_uuid(), 'flowers')$$, 'permission denied');
reset role;
