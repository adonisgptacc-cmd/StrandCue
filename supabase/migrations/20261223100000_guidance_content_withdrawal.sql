-- Content withdrawal on an open plan (TD-09, SF-05, J01-10).
--
-- A withdrawal names a published guidance bundle. Plans prepared at or before
-- `effective_at` are stale; use 'infinity' to stop the bundle altogether. Only
-- a database operator writes rows: there is no client or API write surface.
--
-- The guard is on the execution event insert. That insert happens only after a
-- command has passed its replay lookup, so a command that committed before the
-- withdrawal still replays its receipt. Refusing the event aborts the whole
-- command. Pause, skip and abandon stay possible, confirmed actuals are kept,
-- and finished routines are never rewritten.

create table strandcue_private.guidance_withdrawals (
  bundle_id text not null check (length(bundle_id) between 1 and 120),
  bundle_version text not null check (length(bundle_version) between 1 and 40),
  effective_at timestamptz not null default now(),
  recorded_at timestamptz not null default now(),
  primary key (bundle_id, bundle_version, effective_at)
);
alter table strandcue_private.guidance_withdrawals enable row level security;
alter table strandcue_private.guidance_withdrawals force row level security;
revoke all on strandcue_private.guidance_withdrawals from public, anon, authenticated, service_role;
grant select on strandcue_private.guidance_withdrawals to strandcue_mutator;
create policy guidance_withdrawal_read on strandcue_private.guidance_withdrawals
  for select to strandcue_mutator using (true);

create function strandcue_private.run_content_withdrawn(p_user_id uuid, p_run_id uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (
    select 1 from public.recommendation_runs r
    join strandcue_private.guidance_withdrawals w
      on w.bundle_id = r.bundle_id and w.bundle_version = r.bundle_version
    where r.user_id = p_user_id and r.request_id = p_run_id and r.created_at <= w.effective_at);
$$;
revoke all on function strandcue_private.run_content_withdrawn(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function strandcue_private.run_content_withdrawn(uuid, uuid) to strandcue_mutator;

create function strandcue_private.refuse_withdrawn_content()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  run_id uuid;
begin
  if new.command ->> 'kind' not in
     ('start', 'resume', 'complete-step', 'substitute-step', 'modify-step') then
    return new;
  end if;
  select recommendation_run_id into run_id from public.protocol_executions
    where user_id = new.user_id and execution_id = new.execution_id;
  if strandcue_private.run_content_withdrawn(new.user_id, run_id) then
    raise exception 'content-withdrawn' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function strandcue_private.refuse_withdrawn_content()
  from public, anon, authenticated, service_role;

create trigger protocol_execution_events_refuse_withdrawn
  before insert on public.protocol_execution_events
  for each row execute function strandcue_private.refuse_withdrawn_content();

-- The guard reads runs and executions as the mutator role, under the caller's
-- row-level policies, so it does not depend on the migration role bypassing RLS.
grant strandcue_mutator to current_user with set true;
grant create on schema strandcue_private to strandcue_mutator;
alter function strandcue_private.run_content_withdrawn(uuid, uuid) owner to strandcue_mutator;
alter function strandcue_private.refuse_withdrawn_content() owner to strandcue_mutator;

-- Lets the app mark an open plan stale and say why. It answers only for the
-- caller's own runs; another owner's run reads the same as a current one.
create function strandcue_private.is_own_run_withdrawn(p_run_id uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select strandcue_private.run_content_withdrawn(strandcue_private.request_uid(), p_run_id);
$$;
revoke all on function strandcue_private.is_own_run_withdrawn(uuid)
  from public, anon, service_role;
grant execute on function strandcue_private.is_own_run_withdrawn(uuid) to authenticated;

create function public.is_guidance_run_withdrawn(p_recommendation_run_id uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select strandcue_private.is_own_run_withdrawn(p_recommendation_run_id);
$$;
revoke all on function public.is_guidance_run_withdrawn(uuid) from public, anon;
grant execute on function public.is_guidance_run_withdrawn(uuid) to authenticated;

alter function strandcue_private.is_own_run_withdrawn(uuid) owner to strandcue_mutator;
revoke create on schema strandcue_private from strandcue_mutator;
revoke set option for strandcue_mutator from current_user;
