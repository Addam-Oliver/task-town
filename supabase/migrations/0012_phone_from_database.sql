-- The phone message goes out from the database itself. ntfy counts its free daily limit per internet
-- address, and Edge Functions share theirs with many other apps, so from there it was refused.

alter table private.reports
  add column push_request bigint,                      -- waiting for the answer to this request
  add column push_attempts integer not null default 0,
  add column push_attempted_at timestamptz;

/* ntfy is a public service: a name may go there, but no email addresses and no task titles. */
create function private.push(title text, message text, button text, url text) returns bigint
language sql set search_path = '' as $$
  select net.http_post(url := 'https://ntfy.sh/', timeout_milliseconds := 15000, body := jsonb_build_object(
    'topic', (select value from private.settings where name = 'phone_topic'), 'title', push.title, 'message', push.message,
    'priority', 4, 'tags', jsonb_build_array('warning'), 'click', (select value from private.settings where name = 'app_url'),
    'actions', jsonb_build_array(jsonb_build_object('action', 'view', 'label', push.button, 'url', push.url, 'clear', true))))
$$;

/* Runs when a report is made and every 5 minutes. Does nothing when everything was sent. */
create or replace function private.send_reports() returns void
language plpgsql security definer set search_path = '' as $$
declare r private.reports; answer record; tasks integer;
begin
  for r in select * from private.reports where handled_at is null and pushed_at is null and created_at > now() - interval '14 days'
      order by created_at for update skip locked loop
    if r.push_request is not null then
      select status_code, coalesce(error_msg, left(content, 300)) as problem into answer from net._http_response where id = r.push_request;
      if answer.status_code = 200 then
        update private.reports set pushed_at = now() where id = r.id;
        continue;
      elsif answer is null and r.push_attempted_at > now() - interval '3 minutes' then
        continue;  -- still on its way
      end if;
      update private.reports set push_request = null, last_error = 'phone: ' || coalesce(answer.status_code::text || ' ', '') || coalesce(answer.problem, 'no answer')
        where id = r.id;
    end if;
    if r.push_attempted_at is null or r.push_attempted_at < now() - least(r.push_attempts * interval '4 minutes', interval '6 hours') then
      select count(*) into tasks from public.strikes where report_id = r.id;
      update private.reports set push_attempts = push_attempts + 1, push_attempted_at = now(), push_request = private.push(
        private.name_of(r.user_id) || '''s XP is blocked',
        tasks || ' tasks look made up only for points.' || case when r.xp_taken > 0 then ' ' || r.xp_taken || ' XP was taken back.' else '' end || ' Open Task Town to see them.',
        'Turn XP back on', (select value from private.settings where name = 'app_url') || '/?xp-on=' || r.token) where id = r.id;
    end if;
  end loop;

  if exists (select 1 from private.reports where handled_at is null and emailed_at is null and created_at > now() - interval '14 days'
      and (attempted_at is null or attempted_at < now() - least(attempts * interval '4 minutes', interval '6 hours'))) then
    -- Carries no data and no secret: the function asks the database what to send.
    perform net.http_post(url := (select value from private.settings where name = 'functions_url') || '/send-reports',
      body := '{}'::jsonb, timeout_milliseconds := 20000);
  end if;
end $$;

-- At the very end of the change, so that the message knows all tasks of the report.
drop trigger report_made on private.reports;
create constraint trigger report_made after insert on private.reports deferrable initially deferred
  for each row when (not new.by_head) execute function private.report_made();

create or replace function public.claim_reports() returns jsonb
language sql security definer set search_path = '' as $$
  with mine as (
    update private.reports set attempted_at = now(), attempts = attempts + 1
    where id in (select id from private.reports
      where handled_at is null and emailed_at is null and created_at > now() - interval '14 days'
        and (attempted_at is null or attempted_at < now() - least(attempts * interval '4 minutes', interval '6 hours'))
      order by created_at limit 5 for update skip locked)
    returning *)
  select coalesce(jsonb_agg(private.report_details(m) || jsonb_build_object(
    'name', private.name_of(m.user_id), 'person', (select email from auth.users where id = m.user_id), 'token', m.token)), '[]') from mine m
$$;
drop function public.report_sent(uuid, boolean, boolean, text);
create function public.report_emailed(report uuid, problem text) returns void
language sql security definer set search_path = '' as $$
  update private.reports set emailed_at = case when problem is null then now() end, last_error = coalesce(left(problem, 500), last_error) where id = report
$$;

create function public.head_test_phone() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_head(auth.uid()) then raise exception 'Only for the head account'; end if;
  perform private.push('Task Town: test message', 'This is a test. When somebody''s XP is blocked, you hear it here.', 'Open Task Town',
    (select value from private.settings where name = 'app_url'));
  return true;
end $$;

-- The streak as people see it themselves: today counts as soon as the goal is reached.
create or replace function public.head_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_head(auth.uid()) then raise exception 'Only for the head account'; end if;
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', u.id, 'name', private.name_of(u.id), 'email', u.email, 'is_head', private.is_head(u.id),
        'level', coalesce(p.level, 1), 'xp', coalesce(p.xp, 0), 'streak', coalesce((private.summary(u.id) ->> 'streak')::integer, 0),
        'finished', (select count(*) from public.rewards w where w.user_id = u.id and w.placed_at > now() - interval '7 days'),
        'xp_blocked_at', p.xp_blocked_at,
        'strikes', (select count(*) from public.strikes s where s.user_id = u.id and s.report_id is null and s.at > now() - interval '7 days'),
        'report', (select private.report_details(r) from private.reports r where r.user_id = u.id order by r.created_at desc limit 1))
      order by p.xp_blocked_at nulls last, u.email), '[]')
      from auth.users u left join public.progress p on p.user_id = u.id),
    'waiting', (select coalesce(jsonb_agg(a.email order by a.email), '[]') from private.approved_emails a
      where not exists (select 1 from auth.users u where lower(u.email) = a.email)),
    'phone_topic', (select value from private.settings where name = 'phone_topic'));
end $$;

revoke execute on function private.push(text, text, text, text), private.send_reports() from public, anon, authenticated;
revoke execute on function public.report_emailed(uuid, text), public.head_test_phone(), public.claim_reports() from public, anon, authenticated;
grant execute on function public.report_emailed(uuid, text), public.claim_reports() to service_role;
grant execute on function public.head_test_phone() to authenticated;
