-- Several accounts may use the app. Each sees only its own tasks (row level security, 0001).
-- New accounts are accepted only if their email is on this list.

create table private.approved_emails (
  email text primary key check (email = lower(trim(email)))
);

-- Whoever already has an account stays approved.
insert into private.approved_emails (email)
  select distinct lower(trim(email)) from auth.users where email is not null;

create function private.only_approved_accounts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.approved_emails a where a.email = lower(trim(new.email))) then
    raise exception 'This email is not approved for this app';
  end if;
  return new;
end $$;
revoke execute on function private.only_approved_accounts() from public;
grant execute on function private.only_approved_accounts() to supabase_auth_admin;

create trigger only_approved_accounts before insert on auth.users
  for each row execute function private.only_approved_accounts();

drop trigger only_one_owner on auth.users;
drop function private.only_one_owner();
