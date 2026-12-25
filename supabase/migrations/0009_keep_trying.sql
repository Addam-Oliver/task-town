-- A level whose build could not start 10 times was never tried again, also after the cause was fixed.
-- Now the builder takes a break of an hour instead.
create or replace function public.claim_build(retry integer default null) returns integer
language sql security definer set search_path = '' as $$
  update public.level_builds set started_at = now(), attempted_at = now(), attempts = attempts + 1, last_error = null
  where level = (
    select b.level from public.level_builds b
    where (b.attempts < 10 or b.attempted_at < now() - interval '1 hour')
      and (b.attempted_at is null or b.attempted_at < now() - interval '1 minute')
      and (b.started_at is null or (b.level = retry and b.started_at < now() - interval '24 hours'))
      and (b.level <= 2 or exists (select 1 from public.progress p where p.unlocked >= b.level - 1))
    order by b.level limit 1 for update skip locked)
  returning level
$$;
