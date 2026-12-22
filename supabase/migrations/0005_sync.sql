-- Instant syncing: after a change is saved, your other open screens hear "something changed" on a
-- private channel and fetch the newest data themselves. The message never contains any task text.

create function private.tell_devices() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := coalesce(new.user_id, old.user_id);
  part text := tg_argv[0];                            -- 'board' or 'score'
  setting text := 'task_town.told_' || part;
  mark text := pg_current_xact_id()::text || ' ' || who::text;
begin
  -- One message per saved change is enough, even when it touches many rows.
  if current_setting(setting, true) is distinct from mark then
    perform set_config(setting, mark, true);
    perform realtime.send(jsonb_build_object('part', part), 'changed', 'user:' || who::text, true);
  end if;
  return null;
exception when others then
  return null;  -- a problem with syncing must never stop a task from being saved
end $$;
revoke execute on function private.tell_devices() from public, anon, authenticated;

create trigger tell_devices after insert or delete on public.tasks
  for each row execute function private.tell_devices('board');
create trigger tell_devices after insert or delete on public.categories
  for each row execute function private.tell_devices('board');
create trigger tell_devices after insert or delete on public.progress
  for each row execute function private.tell_devices('score');
create trigger tell_devices after insert or delete on public.days
  for each row execute function private.tell_devices('score');

-- Only real changes count. Opening the app writes the same score again, and without this check two
-- open screens would keep waking each other up.
create trigger tell_devices_update after update on public.tasks
  for each row when (old.* is distinct from new.*) execute function private.tell_devices('board');
create trigger tell_devices_update after update on public.categories
  for each row when (old.* is distinct from new.*) execute function private.tell_devices('board');
create trigger tell_devices_update after update on public.progress
  for each row when (old.* is distinct from new.*) execute function private.tell_devices('score');
create trigger tell_devices_update after update on public.days
  for each row when (old.* is distinct from new.*) execute function private.tell_devices('score');

-- Each account may listen only to its own channel. Nobody may send from the browser.
create policy "Listen to your own changes" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'user:' || (select auth.uid())::text);
