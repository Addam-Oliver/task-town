-- Saved lists, such as "Packing": a name and one line of text per item. The app turns the lines into
-- tasks, or into one task with a checklist.
create table public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  items text[] not null check (cardinality(items) between 1 and 50 and array_position(items, null) is null and char_length(array_to_string(items, '')) <= 6000),
  created_at timestamptz not null default now()
);
create index lists_user on public.lists (user_id);

alter table public.lists enable row level security;
create policy "Owner only" on public.lists for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.lists from anon, authenticated;
grant select, insert, update, delete on public.lists to authenticated;

create trigger tell_devices after insert or delete on public.lists
  for each row execute function private.tell_devices('board');
create trigger tell_devices_update after update on public.lists
  for each row when (old.* is distinct from new.*) execute function private.tell_devices('board');
