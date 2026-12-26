-- Checks the team goal, cheers and giving tasks on an EMPTY, THROWAWAY database. Never run it on the real project.
do $$ begin
  if (select count(*) from auth.users) > 0 then raise exception 'This database has users. Stopping.'; end if;
end $$;
create table public.clock (day date); insert into public.clock values ('2027-01-06');  -- a Wednesday
grant select on public.clock to authenticated;
create or replace function private.today(tz text) returns date
  language sql stable set search_path = '' as $$ select day from public.clock $$;
-- Quests give extra XP and monsters extra coins. They have their own tests, so there are none here.
create or replace function private.give_quests(who uuid) returns void language sql as $$ $$;
create or replace function private.give_monster(who uuid) returns void language sql as $$ $$;
insert into private.approved_emails values ('a@test.dev'), ('b@test.dev'), ('c@test.dev'), ('d@test.dev');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.dev', '{"full_name": "Ann Archer"}'), ('00000000-0000-0000-0000-00000000000b', 'b@test.dev', '{"full_name": "Ben Berg"}'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.dev', '{"full_name": "Cleo"}'), ('00000000-0000-0000-0000-00000000000d', 'd@test.dev', '{}');
insert into private.head_accounts values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');  -- never judged

create function public.expect(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, expected %', what, got, want; end if;
  raise notice 'PASS %', what;
end $$;
create function public.u(c text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-00000000000' || c)::uuid $$;
create function public.as_user(c text) returns void language sql as $$ select set_config('request.jwt.sub', u(c)::text, false) $$;
create function public.at(p text) returns text language sql as $$ select public.open_day('UTC') #>> string_to_array(p, '.') $$;
create function public.board(p text) returns text language sql as $$ select public.leaderboard() #>> string_to_array(p, '.') $$;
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
create function public.sent(i int) returns text language sql security definer as $$ select status || case when answer_seen then '' else ' news' end from private.sent_tasks where id = n(i) $$;
create function public.titles() returns text language sql as $$ select string_agg(title || ':' || status || coalesce(':' || given_by, ''), ', ' order by title) from public.tasks where user_id = auth.uid() $$;

select as_user('a'); set role authenticated;

-- ---- The team -------------------------------------------------------------------------------------------------
select expect('alone there is no team', at('team'), null::text);
select expect('and no friends', at('friends'), '[]');
select as_user('b');
select expect('with two there is a goal', at('team.goal') || ' ' || at('team.week') || ' ' || at('team.last_day'), '10 2027-01-03 2027-01-09');
select expect('friends have a first name and an id, nothing else', at('friends'), format('[{"id": "%s", "name": "Ann A."}]', u('a')));
select finish('small', 'b' || i) from generate_series(1, 6) i;
select expect('finished tasks count', at('team.done') || ' ' || at('team.mine') || ' ' || at('team.reached') || ' ' || at('coins'), '6 6 false 60');
select as_user('c');
select expect('somebody new joins the same goal', at('team.goal') || ' ' || at('team.done') || ' ' || at('team.mine'), '10 6 0');
select as_user('a');
select finish('small', 'a' || i) from generate_series(1, 3) i;
select expect('one more to go', at('team.done') || ' ' || at('team.reached') || ' ' || at('coins'), '9 false 30');
select finish('small', 'a4');
select expect('together they reach it', at('team.done') || ' ' || at('team.reached') || ' ' || at('coins'), '10 true 90');
select as_user('b');
select expect('the others get the prize too', at('coins') || ' ' || at('team.coins'), '110 50');
select as_user('c');
select expect('but not without helping', at('coins'), '0');
select as_user('a');
update tasks set status = 'in_progress' where title = 'a4';
select expect('undoing takes it back', at('team.reached') || ' ' || at('coins'), 'false 30');
select as_user('b');
select expect('from everybody', at('coins'), '60');
select as_user('a');
update tasks set status = 'completed' where title = 'a4';
select expect('and doing it again gives it once', at('team.done') || ' ' || at('coins'), '10 90');
select as_user('b');
select show_me(false);
select expect('who hides sees no team and no friends', concat(at('team'), at('friends')), '[]');
select expect('but keeps the prize', at('coins'), '110');
select as_user('a');
select finish('small', 'a5');
select expect('and still counts this week', at('team.done') || ' ' || at('team.reached') || ' ' || at('coins'), '11 true 100');
select as_user('b'); select show_me(true);
select as_user('c');
select finish('medium', 'Learn the first song');
select expect('a task without XP does not count', at('team.done') || ' ' || at('coins') || ' ' || jsonb_array_length(open_day('UTC') -> 'strikes'), '11 0 1');
select next_day(4);  -- Sunday
select as_user('a');
select expect('a new week, a new goal', at('team.week') || ' ' || at('team.done') || ' ' || at('team.goal') || ' ' || at('coins'), '2027-01-10 0 15 100');

-- ---- Cheers ---------------------------------------------------------------------------------------------------
select cheer(u('b'), 'wow'), cheer(u('b'), 'great');
select expect('three left for today', (select x ->> 'cheers' from jsonb_array_elements(leaderboard() -> 'people') x where x ->> 'name' = 'Ben B.'), '3');
select cheer(u('b'), 'thanks'), cheer(u('b'), 'thanks'), cheer(u('b'), 'thanks');
select refused('not more than five a day', $$select public.cheer(u('b'), 'wow')$$, 'enough');
select refused('only the words of the app', $$select public.cheer(u('c'), 'you are bad')$$, 'cheers_kind_check');
select refused('not yourself', $$select public.cheer(u('a'), 'wow')$$, 'friends');
select refused('not somebody who has no place here', $$select public.cheer(u('d'), 'wow')$$, 'friends');
select as_user('b');
select expect('the friend sees them', (select string_agg(x ->> 'name' || ' ' || (x ->> 'kind'), ', ' order by x ->> 'kind') from jsonb_array_elements(open_day('UTC') -> 'cheers') x), 'Ann A. great, Ann A. thanks, Ann A. thanks, Ann A. thanks, Ann A. wow');
select as_user('c');
select as_user('b');
select seen_cheers((select array_agg((x ->> 'id')::uuid) from jsonb_array_elements(open_day('UTC') -> 'cheers') x));
select expect('once', at('cheers'), '[]');
select show_me(false); select as_user('a');
select refused('nobody who hides', $$select public.cheer(u('b'), 'wow')$$, 'friends');
select as_user('b'); select show_me(true);

-- ---- Giving a task from the board ------------------------------------------------------------------------------
reset role; insert into public.categories (id, user_id, name, color) values (n(90), u('a'), 'Home', '#112233');
insert into public.tasks (id, user_id, title, size, status, position, category_id, notes, checklist, due_date, due_time) values
  (n(50), u('a'), 'Water the plants', 'large', 'in_progress', 77, n(90), 'the green can', '[{"id": "1", "text": "roof", "done": true}]', '2027-01-20', '17:00');
update private.task_log set made_at = now() - interval '2 days' where task_id = n(50);
select as_user('a'); set role authenticated;
select give_task(n(1), u('c'), from_board => n(50));
select expect('it leaves the board', titles() like '%Water%', false);
select expect('sending twice gives it once', board('given.0.title') || ' ' || jsonb_array_length(give_task(n(1), u('c'), from_board => n(50)) -> 'answers') || jsonb_array_length(leaderboard() -> 'given'), 'Water the plants 01');
select expect('and shows that it waits', board('given.0.name') || ' ' || board('given.0.status'), 'Cleo waiting');
select as_user('b');
select answer_task(n(1), true), take_back(n(1));
select expect('somebody else sees nothing of it and cannot answer', at('inbox') || board('given') || sent(1), '[][]waiting');
select as_user('c');
select expect('the friend is asked', at('inbox.0.name') || ' ' || at('inbox.0.title') || ' ' || at('inbox.0.size') || ' ' || at('inbox.0.due_date') || ' ' || at('inbox.0.steps') || ' ' || at('inbox.0.notes'), 'Ann A. Water the plants large 2027-01-20 1 the green can');
select expect('nothing is on the board yet', titles() like '%Water%', false);
select answer_task(n(1), true);
select expect('taken', (select status || ' ' || given_by || ' ' || due_time || ' ' || notes || ' ' || coalesce(category_id::text, 'no category') from tasks where id = n(1)), 'not_started Ann A. 17:00:00 the green can no category');
select expect('and answered', at('inbox'), '[]');
select as_user('a');
select expect('the giver hears it', at('answers.0.name') || ' ' || at('answers.0.title') || ' ' || at('answers.0.status'), 'Cleo Water the plants accepted');
select seen_answers(array[n(1)]);
select expect('once', at('answers'), '[]');
select take_back(n(1));
select expect('it is too late to take it back', sent(1), 'accepted');
select as_user('c');
update tasks set status = 'completed' where id = n(1);
select expect('the friend gets the XP, because for the checkers it is two days old', at('xp') || ' ' || jsonb_array_length(open_day('UTC') -> 'strikes'), '50 1');
select as_user('a');
select expect('the giver hears that it is finished', at('answers.0.status') || ' ' || sent(1), 'finished finished news');
select as_user('c'); update tasks set status = 'in_progress' where id = n(1);
select as_user('a'); select expect('not if it is undone', at('answers') || sent(1), '[]accepted');
select as_user('c'); delete from tasks where id = n(1);
select as_user('a');
select expect('what the friend deletes comes home, as it was', (select concat_ws(' ', title, status, position, category_id = n(90), notes, checklist -> 0 ->> 'done', due_time, given_by) from tasks where id = n(50)), 'Water the plants in_progress 77 t the green can true 17:00:00');
select expect('with a message', sent(1), 'removed news');
select as_user('c');
insert into tasks (id, user_id, title, size, given_by) values (n(1), u('c'), 'Water the plants', 'large', 'Ann A.');
select expect('undoing that brings it back to the friend', titles() like '%Water%' and sent(1) = 'accepted', true);
select as_user('a'); select expect('and only there', titles() like '%Water%', false);
select as_user('c'); update tasks set status = 'completed' where id = n(1); delete from tasks where id = n(1);
select as_user('a'); select expect('a finished task may be deleted', sent(1) || (titles() like '%Water%'), 'finished newsfalse');

-- ---- A new task for a friend, no thanks, and taking it back ------------------------------------------------------
select give_task(n(2), u('c'), task => '{"title": " Bring a cake ", "size": "small", "due_time": "10:00"}');
select expect('it never was on my board', titles() like '%cake%', false);
select as_user('c'); select answer_task(n(2), false);
select expect('no thanks', (titles() like '%cake%') || at('inbox'), 'false[]');
select as_user('a');
select expect('then it is mine to do', (select title || ' ' || size || ' ' || status || coalesce(due_time::text, '') from tasks where title like '%cake%'), 'Bring a cake small not_started');
select expect('and I hear why', (select string_agg(concat_ws(' ', x ->> 'status', x ->> 'title'), ', ' order by x ->> 'status') from jsonb_array_elements(open_day('UTC') -> 'answers') x), 'declined Bring a cake, finished Water the plants');
select give_task(n(3), u('c'), from_board => (select id from tasks where title = 'Bring a cake'));
select take_back(n(3));
select expect('I can take it back', (titles() like '%cake%') || sent(3), 'trueback');
select as_user('c'); select answer_task(n(3), true);
select expect('then the friend cannot take it', (titles() like '%cake%') || at('inbox'), 'false[]');

-- ---- What is not allowed ------------------------------------------------------------------------------------------
select as_user('b');
insert into tasks (id, user_id, title, status, repeats, due_date) values (n(60), u('b'), 'Every day', 'not_started', 'days:0123456', '2027-01-11');
insert into tasks (id, user_id, title) values (n(61), u('b'), 'From somebody');
select refused('a repeating task stays', $$select public.give_task(n(10), u('a'), from_board => n(60))$$, 'repeating');
select refused('a finished task too', $$select public.give_task(n(10), u('a'), from_board => (select id from tasks where title = 'b1'))$$, 'already finished');
select refused('not the task of somebody else', $$select public.give_task(n(10), u('c'), from_board => n(50))$$, 'not on your board');
select refused('not to somebody who is no friend', $$select public.give_task(n(10), u('d'), from_board => n(61))$$, 'friends');
select refused('not without a title', $$select public.give_task(n(10), u('a'), task => '{"title": " "}')$$, 'title');
select refused('not with a checklist that is no list', $$select public.give_task(n(10), u('a'), task => '{"title": "x", "checklist": {"a": 1}}')$$);
select give_task(n(13), u('a'), task => '{"title": "Strange steps", "checklist": [null, 5, "x", {"text": "Real", "done": true}, {"done": "yes", "more": {}}]}');
reset role;
select expect('only real steps travel', (select string_agg((s ->> 'text') || (s ->> 'done') || (select count(*) from jsonb_object_keys(s)), ',') from private.sent_tasks, jsonb_array_elements(checklist) s where id = n(13)), 'Realtrue3,false3');
set role authenticated;
select take_back(n(13));
select refused('not with a strange size', $$select public.give_task(n(10), u('a'), task => '{"title": "x", "size": "huge"}')$$, 'size');
select give_task(n(11), u('a'), from_board => n(61));
select as_user('a'); select answer_task(n(11), true);
select refused('a task that was given to you is not passed on', $$select public.give_task(n(12), u('c'), from_board => n(11))$$, 'given to you');
select refused('nobody reads the tables', 'select * from private.sent_tasks', 'permission denied');
select refused('and nobody else can use the inside', $$select private.bring_home(null)$$, 'permission denied');
select give_task(n(20 + i), u('b'), task => '{"title": "Many"}') from generate_series(1, 10) i;
select refused('not more than ten wait for one friend', $$select public.give_task(n(31), u('b'), task => '{"title": "Many"}')$$, 'waiting');
select give_task(n(31), u('c'), task => '{"title": "Post the letter"}');

-- ---- An account that is removed ------------------------------------------------------------------------------------
reset role;
delete from auth.users where id = u('b');
select expect('the tasks that waited for them come back', (select count(*) from tasks where user_id = u('a') and title = 'Many'), 10::bigint);
select expect('a task of somebody who left stays', (select given_by from tasks where id = n(11)), 'Ben B.');
delete from auth.users;
select expect('removing everybody works', (select count(*) from tasks) + (select count(*) from private.sent_tasks) + (select count(*) from private.team_prizes), 0::bigint);
set role anon;
select refused('without a login there are no cheers', $$select public.cheer(u('a'), 'wow')$$, 'permission denied');
select refused('and nothing to answer', $$select public.answer_task(n(1), true)$$, 'permission denied');
reset role;
