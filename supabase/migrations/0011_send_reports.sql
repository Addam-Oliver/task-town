-- Sends reports to the head account by email and phone. The Edge Function `send-reports` does the
-- sending. The database calls it for each new report, and every 5 minutes again while one is unsent.
create extension if not exists pg_net;
create extension if not exists pg_cron;

insert into private.settings (name, value) values
  ('app_url', 'https://task-town-gamma.vercel.app'),
  ('functions_url', 'https://nnazdgnsjneucruuebww.supabase.co/functions/v1'),
  -- The channel of the phone app ntfy. Whoever knows this name can read it, so it is a random one.
  ('phone_topic', 'task-town-' || left(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 24))
on conflict do nothing;

create function private.send_reports() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.reports where handled_at is null and (emailed_at is null or pushed_at is null)
      and created_at > now() - interval '14 days'
      and (attempted_at is null or attempted_at < now() - least(attempts * interval '4 minutes', interval '6 hours'))) then
    -- Carries no data and no secret: the function asks the database what to send.
    perform net.http_post(url := (select value from private.settings where name = 'functions_url') || '/send-reports',
      body := '{}'::jsonb, timeout_milliseconds := 20000);
  end if;
end $$;

create function private.report_made() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.send_reports();
  return null;
exception when others then
  return null;  -- a problem with sending must never stop a task from being saved. The timer tries again
end $$;
revoke execute on function private.send_reports(), private.report_made() from public, anon, authenticated;
create trigger report_made after insert on private.reports for each row when (not new.by_head) execute function private.report_made();

select cron.schedule('send-reports', '*/5 * * * *', 'select private.send_reports()');
