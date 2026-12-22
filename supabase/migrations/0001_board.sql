-- Step 1: the board. One owner, two tables, everything locked to the logged-in account.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 300),
  size text not null default 'medium' check (size in ('small', 'medium', 'large')),
  due_date date,
  category_id uuid,
  notes text not null default '',
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  -- The four columns. Their names and meaning never change.
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'needs_approval', 'completed')),
  position double precision not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id)
    on delete set null (category_id)
);

create index tasks_user_status_position on public.tasks (user_id, status, position);
create index tasks_category on public.tasks (category_id, user_id);
create index categories_user on public.categories (user_id);

-- The database, not the browser, records when a task was finished.
create function public.stamp_task() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status <> 'completed' then
    new.completed_at := null;
  elsif tg_op = 'UPDATE' and old.status = 'completed' then
    new.completed_at := old.completed_at;
  elsif tg_op = 'UPDATE' or new.completed_at is null then
    new.completed_at := now();
  end if;
  return new;
end $$;

create trigger stamp_task before insert or update on public.tasks
  for each row execute function public.stamp_task();

alter table public.categories enable row level security;
alter table public.tasks enable row level security;

create policy "Owner only" on public.categories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owner only" on public.tasks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.categories, public.tasks from anon;
grant select, insert, update, delete on public.categories, public.tasks to authenticated;
revoke execute on function public.stamp_task() from public, anon, authenticated;

-- This is a one-person app: once an account exists, nobody else can sign up.
create schema if not exists private;
create function private.only_one_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(727001);
  if exists (select 1 from auth.users) then
    raise exception 'This app already has its owner';
  end if;
  return new;
end $$;
revoke execute on function private.only_one_owner() from public;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.only_one_owner() to supabase_auth_admin;

create trigger only_one_owner before insert on auth.users
  for each row execute function private.only_one_owner();
