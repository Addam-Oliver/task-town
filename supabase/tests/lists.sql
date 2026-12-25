-- Checks saved lists on an EMPTY, THROWAWAY database. Never run it on the real project.
do $$ begin
  if (select count(*) from auth.users) > 0 then raise exception 'This database has users. Stopping.'; end if;
end $$;
insert into private.approved_emails values ('a@test.dev'), ('b@test.dev');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.dev'), ('00000000-0000-0000-0000-00000000000b', 'b@test.dev');
create function public.expect(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, expected %', what, got, want; end if;
  raise notice 'PASS %', what;
end $$;
create function public.refused(what text, command text) returns void language plpgsql as $$
begin
  execute command;
  raise exception 'FAIL %: it was allowed', what;
exception when check_violation or insufficient_privilege or not_null_violation then raise notice 'PASS %', what;
end $$;
create function public.as_user(c text) returns void language sql as $$
  select set_config('request.jwt.sub', '00000000-0000-0000-0000-00000000000' || c, false) $$;
create function public.heard() returns text language sql security definer as $$
  with gone as (delete from realtime.messages returning topic, payload)
  select coalesce(string_agg(right(topic, 1) || ' ' || (payload ->> 'part'), ', '), '') from gone $$;

select public.as_user('a'); set role authenticated;
insert into lists (id, name, items) values ('30000000-0000-0000-0000-000000000001', 'Packing', '{Passport,Toothbrush}');
select expect('a list is saved', (select items[2] from lists), 'Toothbrush');
select expect('other screens hear about it', heard(), 'a board');
insert into lists (id, name, items) values ('30000000-0000-0000-0000-000000000001', 'Trip', '{Passport}') on conflict (id) do update set name = excluded.name, items = excluded.items;
select expect('saving it again changes it', (select name || cardinality(items) from lists), 'Trip1');
select expect('and other screens hear that too', heard(), 'a board');
select refused('a list needs a name', $$insert into lists (name, items) values (' ', '{a}')$$);
select refused('a list needs something in it', $$insert into lists (name, items) values ('x', '{}')$$);
select refused('50 things is the most', $$insert into lists (name, items) select 'x', array_agg('a'::text) from generate_series(1, 51)$$);
select refused('it cannot be endlessly long', $$insert into lists (name, items) values ('x', array[repeat('a', 6001)])$$);
select refused('nobody can make a list for somebody else', $$insert into lists (user_id, name, items) values ('00000000-0000-0000-0000-00000000000b', 'x', '{a}')$$);
select as_user('b');
select expect('nobody else sees it', (select count(*) from lists), 0::bigint);
update lists set name = 'stolen'; delete from lists;
select as_user('a');
select expect('nobody else changes it', (select name from lists), 'Trip');
reset role; set role anon;
select refused('without a login there is nothing', 'select * from public.lists');
reset role; set role authenticated;
delete from lists;
select expect('it can be deleted', (select count(*) from lists), 0::bigint);
