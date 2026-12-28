-- SF-02 safety stop: a person reports a serious warning sign and ordinary
-- guidance stops until they deliberately lift it. A stop is open while the
-- owner has any report without lifted_at. Rows are readable by their owner and
-- written only through the functions below. Recording ships switched off; only
-- a later reviewed migration switches it on. Reading and lifting always work.
grant strandcue_mutator to current_user with set true;
grant create on schema strandcue_private to strandcue_mutator;

create table public.safety_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  operation_id uuid not null,
  reported_at timestamptz not null,
  surface text not null check (surface in ('check_in','plan','cue_check')),
  execution_id uuid,
  signs text[] check (signs <@ array['severe-burning','swelling','breathing-difficulty',
    'eye-exposure','open-wound','sudden-patchy-loss']::text[]),
  user_product_id uuid,
  product_version_id uuid,
  lifted_at timestamptz,
  unique (user_id, operation_id)
);

create table strandcue_private.safety_stop_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
insert into strandcue_private.safety_stop_settings default values;

-- A lift retried after a lost response must not close a stop reported since.
-- lifted_at is the owner's record of every lift, including one for a stop that
-- never got here: whatever was prepared at or before the last one is outdated.
create table strandcue_private.safety_lift_operations (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  operation_id uuid not null,
  lifted integer not null,
  lifted_at timestamptz not null,
  primary key (user_id, operation_id)
);

alter table public.safety_reports enable row level security;
alter table public.safety_reports force row level security;
alter table strandcue_private.safety_stop_settings enable row level security;
alter table strandcue_private.safety_stop_settings force row level security;
alter table strandcue_private.safety_lift_operations enable row level security;
alter table strandcue_private.safety_lift_operations force row level security;

create policy safety_report_read on public.safety_reports
  for select to authenticated, strandcue_mutator
  using (user_id=(select strandcue_private.request_uid()) and exists(
    select 1 from public.profiles p
      where p.user_id=safety_reports.user_id and p.account_status='active'));
create policy safety_report_append on public.safety_reports
  for insert to strandcue_mutator
  with check (user_id=(select strandcue_private.request_uid()));
create policy safety_report_lift on public.safety_reports
  for update to strandcue_mutator
  using (user_id=(select strandcue_private.request_uid()))
  with check (user_id=(select strandcue_private.request_uid()));
create policy safety_stop_setting_read on strandcue_private.safety_stop_settings
  for select to strandcue_mutator using (true);
create policy safety_lift_operation_read on strandcue_private.safety_lift_operations
  for select to strandcue_mutator
  using (user_id=(select strandcue_private.request_uid()));
create policy safety_lift_operation_append on strandcue_private.safety_lift_operations
  for insert to strandcue_mutator
  with check (user_id=(select strandcue_private.request_uid()));

revoke all on public.safety_reports, strandcue_private.safety_stop_settings,
  strandcue_private.safety_lift_operations from public, anon, authenticated, service_role;
grant select on public.safety_reports to authenticated;
grant select, insert on public.safety_reports,
  strandcue_private.safety_lift_operations to strandcue_mutator;
grant update (lifted_at) on public.safety_reports to strandcue_mutator;
grant select on strandcue_private.safety_stop_settings to strandcue_mutator;

create function strandcue_private.safety_stop_require_owner()
returns uuid language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare uid uuid := strandcue_private.request_uid();
begin
  if uid is null then raise exception 'authentication-required' using errcode = '42501'; end if;
  perform 1 from public.profiles where user_id = uid and account_status = 'active';
  if not found then raise exception 'account-not-active' using errcode = '42501'; end if;
  return uid;
end;
$$;
alter function strandcue_private.safety_stop_require_owner() owner to strandcue_mutator;

-- `reports` counts every report, lifted or not, so it only ever grows. A lift
-- names the number it saw.
create function strandcue_private.get_safety_stop_state()
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare
  uid uuid := strandcue_private.safety_stop_require_owner();
  since timestamptz;
begin
  select min(r.reported_at) into since from public.safety_reports r
    where r.user_id = uid and r.lifted_at is null;
  return jsonb_build_object(
    'enabled', (select s.enabled from strandcue_private.safety_stop_settings s),
    'open', since is not null,
    'openSince', since,
    'lastLiftedAt', (select max(o.lifted_at)
      from strandcue_private.safety_lift_operations o where o.user_id = uid),
    'reports', (select count(*)::integer from public.safety_reports r where r.user_id = uid));
end;
$$;
alter function strandcue_private.get_safety_stop_state() owner to strandcue_mutator;

-- One owner at a time, so a retry converges on the first report or lift.
--
-- Lock order. A competing write waits for the stop lock at the guard below
-- while holding other locks. Taking those first means no two sessions can
-- wait for each other:
--   1. the profile: saving a run holds it when it reaches the guard, and the
--      inserts here need it for their foreign key;
--   2. the start gate: after it no new plan can appear, so step 3 is complete;
--   3. the open plans: a command holds its plan when it reaches the guard;
--   4. the stop itself, which the guard takes in shared mode.
create function strandcue_private.lock_for_safety_stop(p_uid uuid)
returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform 1 from public.profiles
    where user_id = p_uid and account_status = 'active' for key share;
  if not found then raise exception 'account-not-active' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('safety-stop-start'), hashtext(p_uid::text));
  perform 1 from public.protocol_executions
    where user_id = p_uid and status in ('in_progress', 'paused')
    order by execution_id for update;
  perform pg_advisory_xact_lock(hashtext('safety-stop'), hashtext(p_uid::text));
end;
$$;
alter function strandcue_private.lock_for_safety_stop(uuid) owner to strandcue_mutator;

-- Call only after the locks above: it reads the plans again now that nothing
-- can change. A report must be kept even when a plan cannot be ended, so it
-- skips that plan, which the guard below still holds. A lift skips nothing.
-- Errors that a retry can get past (rollbacks and deadlocks, locks, resources,
-- shutdown, system) are always passed on.
create function strandcue_private.end_plans_for_safety_stop(p_uid uuid, p_skip_failed boolean)
returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  plan record;
begin
  for plan in select e.execution_id, e.revision from public.protocol_executions e
    where e.user_id = p_uid and e.status in ('in_progress', 'paused')
  loop
    begin
      perform strandcue_private.apply_execution_command(gen_random_uuid(), plan.execution_id,
        plan.revision, jsonb_build_object('kind', 'abandon', 'reason', 'safety-stop'), now());
    exception when others then
      if not p_skip_failed or left(sqlstate, 2) in ('40', '53', '55', '57', '58') then raise; end if;
      raise warning 'safety-stop-plan-not-ended: %', sqlstate;
    end;
  end loop;
end;
$$;
alter function strandcue_private.end_plans_for_safety_stop(uuid,boolean) owner to strandcue_mutator;

create function strandcue_private.record_safety_stop(
  p_operation_id uuid, p_surface text, p_reported_at timestamptz
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  uid uuid := strandcue_private.safety_stop_require_owner();
  report uuid;
  added boolean := false;
begin
  if p_operation_id is null or p_reported_at is null or p_surface is null
    or not isfinite(p_reported_at)
    or p_surface not in ('check_in','plan','cue_check') then
    raise exception 'invalid-operation' using errcode = '22023';
  end if;
  if not exists (select 1 from strandcue_private.safety_stop_settings s where s.enabled) then
    raise exception 'safety-stop-disabled' using errcode = 'P0001';
  end if;
  perform strandcue_private.lock_for_safety_stop(uid);
  select r.id into report from public.safety_reports r
    where r.user_id = uid and r.operation_id = p_operation_id;
  if not found then
    insert into public.safety_reports (user_id, operation_id, reported_at, surface)
      values (uid, p_operation_id, least(p_reported_at, now()), p_surface)
      returning id into report;
    added := true;
    -- A retried report skips this, so it cannot end a plan started after the
    -- stop was lifted.
    perform strandcue_private.end_plans_for_safety_stop(uid, true);
  end if;
  return jsonb_build_object('reportId', report, 'added', added,
    'state', strandcue_private.get_safety_stop_state());
end;
$$;
alter function strandcue_private.record_safety_stop(uuid,text,timestamptz) owner to strandcue_mutator;

-- A lift closes every open report, so it must know them all: one that arrives
-- late, or from a device that has not heard of the newest report, is refused.
create function strandcue_private.lift_safety_stops(p_operation_id uuid, p_seen_reports integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  uid uuid := strandcue_private.safety_stop_require_owner();
  closed integer;
  lifted_now timestamptz;
begin
  if p_operation_id is null or p_seen_reports is null or p_seen_reports < 0 then
    raise exception 'invalid-operation' using errcode = '22023';
  end if;
  perform strandcue_private.lock_for_safety_stop(uid);
  select o.lifted into closed from strandcue_private.safety_lift_operations o
    where o.user_id = uid and o.operation_id = p_operation_id;
  if not found then
    if (select count(*) from public.safety_reports r where r.user_id = uid) <> p_seen_reports then
      raise exception 'safety-stop-changed' using errcode = 'P0001';
    end if;
    -- A device can hold a stop that never got here: its record was damaged, or
    -- recording was switched off. The plan from before it ends now, so that it
    -- cannot come back. A retried lift skips this.
    perform strandcue_private.end_plans_for_safety_stop(uid, false);
    -- The clock, not the start of this transaction: a plan saved while this
    -- waited for its locks is also from before the lift.
    lifted_now := clock_timestamp();
    update public.safety_reports set lifted_at = lifted_now
      where user_id = uid and lifted_at is null;
    get diagnostics closed = row_count;
    insert into strandcue_private.safety_lift_operations (user_id, operation_id, lifted, lifted_at)
      values (uid, p_operation_id, closed, lifted_now);
  end if;
  return jsonb_build_object('lifted', closed,
    'state', strandcue_private.get_safety_stop_state());
end;
$$;
alter function strandcue_private.lift_safety_stops(uuid,integer) owner to strandcue_mutator;

create function public.record_safety_stop(
  p_operation_id uuid, p_surface text, p_reported_at timestamptz
) returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  return strandcue_private.record_safety_stop(p_operation_id, p_surface, p_reported_at);
end;
$$;

create function public.lift_safety_stops(p_operation_id uuid, p_seen_reports integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  return strandcue_private.lift_safety_stops(p_operation_id, p_seen_reports);
end;
$$;

create function public.get_safety_stop_state()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  return strandcue_private.get_safety_stop_state();
end;
$$;

revoke all on function strandcue_private.safety_stop_require_owner(),
  strandcue_private.lock_for_safety_stop(uuid),
  strandcue_private.end_plans_for_safety_stop(uuid,boolean),
  strandcue_private.get_safety_stop_state(),
  strandcue_private.record_safety_stop(uuid,text,timestamptz),
  strandcue_private.lift_safety_stops(uuid,integer),
  public.get_safety_stop_state(),
  public.record_safety_stop(uuid,text,timestamptz),
  public.lift_safety_stops(uuid,integer) from public, anon, authenticated;
grant execute on function strandcue_private.safety_stop_require_owner() to strandcue_mutator;
grant execute on function strandcue_private.get_safety_stop_state(),
  strandcue_private.record_safety_stop(uuid,text,timestamptz),
  strandcue_private.lift_safety_stops(uuid,integer),
  public.get_safety_stop_state(),
  public.record_safety_stop(uuid,text,timestamptz),
  public.lift_safety_stops(uuid,integer) to authenticated;

-- A plan can always be ended, so a stop can always be recorded. Ending is
-- terminal: it adds at most one event, and one bounded reason and time to the
-- stored plan, so it is let past the event limit and given room past the size
-- limit. The function is the 20261223090000 definition with that one condition
-- changed. CREATE OR REPLACE keeps the owner and the grants.
alter table public.protocol_executions
  drop constraint protocol_executions_execution_check,
  add constraint protocol_executions_execution_check check (
    octet_length(execution::text) <= 262144 + case when status = 'abandoned' then 16384 else 0 end);

set role strandcue_mutator;
create or replace function strandcue_private.apply_execution_command(
  p_operation_id uuid, p_execution_id uuid, p_expected_revision integer,
  p_command jsonb, p_at timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := strandcue_private.request_uid();
  kind text := p_command ->> 'kind';
  cmd_keys text[];
  allowed_keys text[];
  next_status text;
  expected_state text;
  new_deviation jsonb;
  step_id text := p_command ->> 'stepId';
  reason text := p_command ->> 'reason';
  detail text := p_command ->> 'detail';
  replacement jsonb := p_command -> 'replacement';
  rep_keys text[];
  v_shelf_id uuid;
  shelf_row public.user_products%rowtype;
  version_row public.product_versions%rowtype;
  existing public.protocol_executions%rowtype;
  existing_op strandcue_private.protocol_execution_operations%rowtype;
  request jsonb;
  receipt jsonb;
  next_sequence integer;
  step jsonb;
  v_now timestamptz := now();
  v_skew_ms bigint := strandcue_private.get_execution_timestamp_skew_ms();
  new_steps jsonb := '[]'::jsonb;
  new_execution jsonb;
  stored_step jsonb;
  new_step jsonb;
  nsteps integer;
  position integer;
  resolved boolean;
  item_name text;
begin
  if uid is null then raise exception 'authentication-required' using errcode = '42501'; end if;
  if p_operation_id is null or p_execution_id is null or p_expected_revision is null
     or p_command is null or p_at is null then
    raise exception 'invalid-operation' using errcode = '22023';
  end if;
  if octet_length(p_command::text) > 262144 then
    raise exception 'payload-too-large' using errcode = '22023';
  end if;
  perform 1 from public.profiles where user_id = uid and account_status = 'active';
  if not found then raise exception 'account-not-active' using errcode = '42501'; end if;
  select * into existing from public.protocol_executions
    where user_id = uid and execution_id = p_execution_id;
  if not found then raise exception 'execution-not-found' using errcode = '42501'; end if;
  perform 1 from public.recommendation_runs
    where user_id = uid and request_id = existing.recommendation_run_id;
  if not found then raise exception 'run-not-owned' using errcode = '42501'; end if;

  -- The stored request carries no caller snapshot: there is nothing for the
  -- caller to vary, so identical operation ids always replay identically.
  request := jsonb_build_object(
    'operationId', p_operation_id, 'executionId', p_execution_id,
    'expectedRevision', p_expected_revision, 'command', p_command,
    'at', p_at);
  perform pg_advisory_xact_lock(
    hashtext('protocol-execution-op'),
    hashtext(uid::text || ':' || p_operation_id::text));
  select * into existing_op from strandcue_private.protocol_execution_operations
    where user_id = uid and operation_id = p_operation_id;
  if found then
    if existing_op.request is distinct from request then
      raise exception 'operation-conflict' using errcode = '23505';
    end if;
    return existing_op.result;
  end if;

  -- Timestamp skew validation: p_at must be within ±5 min (configurable) of
  -- server now. It bounds new operations only, so it follows the replay return.
  if p_at > v_now + (v_skew_ms || ' milliseconds')::interval
     or p_at < v_now - (v_skew_ms || ' milliseconds')::interval
  then
    raise exception 'timestamp-out-of-range'
      using errcode = 'P0001';
  end if;

  if existing.status in ('completed', 'abandoned') then
    raise exception 'execution-terminal' using errcode = '22023';
  end if;

  -- Command shape: the kind allowlist is exact, and every kind accepts an
  -- exact set of top-level keys. Anything else fails closed here, before
  -- any state-machine or construction logic runs.
  if jsonb_typeof(p_command) != 'object' then
    raise exception 'invalid-command' using errcode = '22023';
  end if;
  select array_agg(k order by k) into cmd_keys from jsonb_object_keys(p_command) k;
  if kind = 'complete-step' then
    allowed_keys := array['kind', 'stepId'];
  elsif kind = 'skip-step' then
    allowed_keys := array['kind', 'reason', 'stepId'];
  elsif kind = 'substitute-step' then
    allowed_keys := array['kind', 'reason', 'replacement', 'stepId'];
  elsif kind = 'modify-step' then
    allowed_keys := array['detail', 'kind', 'reason', 'stepId'];
  elsif kind = 'pause' then
    allowed_keys := array['kind'];
  elsif kind = 'resume' then
    allowed_keys := array['kind'];
  elsif kind = 'abandon' then
    allowed_keys := array['kind', 'reason'];
  elsif kind = 'complete' then
    allowed_keys := array['kind'];
  elsif kind = 'add-extra' then
    allowed_keys := array['item', 'kind', 'reason'];
  else
    raise exception 'unknown-command' using errcode = '22023';
  end if;
  if cmd_keys is distinct from allowed_keys then
    raise exception 'invalid-command' using errcode = '22023';
  end if;

  -- Bounded fields: identifiers are short non-empty text, deviation free
  -- text is capped at 2 KiB (octets). The substitute replacement names one
  -- owned shelf item; ownership, membership, and the referenced catalogue
  -- version are verified here, in the shape position, before any
  -- state-machine or construction logic runs.
  if kind in ('complete-step', 'skip-step', 'substitute-step', 'modify-step') then
    if step_id is null or length(trim(both from step_id)) < 1
       or octet_length(step_id) > 256 then
      raise exception 'invalid-command' using errcode = '22023';
    end if;
  end if;
  if kind in ('skip-step', 'substitute-step', 'modify-step', 'abandon', 'add-extra') then
    if reason is null or length(trim(both from reason)) < 1 then
      raise exception 'invalid-command' using errcode = '22023';
    end if;
    if octet_length(reason) > 2048 then
      raise exception 'text-too-large' using errcode = '22023';
    end if;
  end if;
  if kind = 'modify-step' then
    if detail is null or length(trim(both from detail)) < 1 then
      raise exception 'invalid-command' using errcode = '22023';
    end if;
    if octet_length(detail) > 2048 then
      raise exception 'text-too-large' using errcode = '22023';
    end if;
  end if;
  if kind = 'substitute-step' then
    if replacement is null or jsonb_typeof(replacement) != 'object' then
      raise exception 'invalid-command' using errcode = '22023';
    end if;
    select array_agg(k order by k) into rep_keys from jsonb_object_keys(replacement) k;
    if rep_keys is distinct from array['shelfItemId'] then
      raise exception 'invalid-command' using errcode = '22023';
    end if;
    begin
      v_shelf_id := (replacement ->> 'shelfItemId')::uuid;
    exception
      when invalid_text_representation then
        raise exception 'invalid-command' using errcode = '22023';
    end;
    if v_shelf_id is null then
      raise exception 'invalid-command' using errcode = '22023';
    end if;
    -- Owner-shelf verification: the row must exist with owner = uid. A
    -- missing row and another owner's row share one code (no enumeration).
    select * into shelf_row from public.user_products
      where id = v_shelf_id and owner = uid;
    if not found then
      raise exception 'unknown-shelf-item' using errcode = '22023';
    end if;
    if shelf_row.availability = 'archived' then
      raise exception 'archived-shelf-item' using errcode = '22023';
    end if;
    if shelf_row.version_id is null then
      raise exception 'unknown-product-version' using errcode = '22023';
    end if;
    select * into version_row from public.product_versions
      where id = shelf_row.version_id;
    if not found then
      raise exception 'unknown-product-version' using errcode = '22023';
    end if;
  end if;

  -- An extra use names one owned shelf item. A hand-entered item with no
  -- reviewed version is still a fact about what was used, so no version is
  -- required; the ids below are copied from the owner's row, never claimed.
  if kind = 'add-extra' then
    replacement := p_command -> 'item';
    if replacement is null or jsonb_typeof(replacement) != 'object' then
      raise exception 'invalid-command' using errcode = '22023';
    end if;
    select array_agg(k order by k) into rep_keys from jsonb_object_keys(replacement) k;
    if rep_keys is distinct from array['shelfItemId'] then
      raise exception 'invalid-command' using errcode = '22023';
    end if;
    begin
      v_shelf_id := (replacement ->> 'shelfItemId')::uuid;
    exception
      when invalid_text_representation then
        raise exception 'invalid-command' using errcode = '22023';
    end;
    if v_shelf_id is null then
      raise exception 'invalid-command' using errcode = '22023';
    end if;
    select * into shelf_row from public.user_products
      where id = v_shelf_id and owner = uid;
    if not found then
      raise exception 'unknown-shelf-item' using errcode = '22023';
    end if;
    if shelf_row.availability = 'archived' then
      raise exception 'archived-shelf-item' using errcode = '22023';
    end if;
    item_name := shelf_row.manual_name;
    if shelf_row.version_id is not null then
      select * into version_row from public.product_versions
        where id = shelf_row.version_id;
      if item_name is null then
        select p.name into item_name from public.products p where p.id = version_row.product_id;
      end if;
    end if;
    if jsonb_array_length(coalesce(existing.execution -> 'extras', '[]'::jsonb)) >= 20 then
      raise exception 'too-many-extras' using errcode = '22023';
    end if;
  end if;

  -- State-machine legality, unchanged from the previous core.
  if kind in ('complete-step', 'skip-step', 'substitute-step', 'modify-step') then
    if existing.status is distinct from 'in_progress' then
      raise exception 'execution-not-active' using errcode = '22023';
    end if;
    step := null;
    select item.value into step
      from jsonb_array_elements(existing.execution -> 'steps') as item(value)
      where item.value ->> 'stepId' = step_id limit 1;
    if step is null then
      raise exception 'unknown-step' using errcode = '22023';
    end if;
    if (step ->> 'state') is distinct from 'pending' then
      raise exception 'step-already-resolved' using errcode = '22023';
    end if;
    next_status := 'in_progress';
  elsif kind = 'pause' then
    if existing.status is distinct from 'in_progress' then
      raise exception 'invalid-status-transition' using errcode = '22023';
    end if;
    next_status := 'paused';
  elsif kind = 'resume' then
    if existing.status is distinct from 'paused' then
      raise exception 'invalid-status-transition' using errcode = '22023';
    end if;
    next_status := 'in_progress';
  elsif kind = 'abandon' then
    if existing.status not in ('in_progress', 'paused') then
      raise exception 'invalid-status-transition' using errcode = '22023';
    end if;
    next_status := 'abandoned';
  elsif kind = 'add-extra' then
    if existing.status is distinct from 'in_progress' then
      raise exception 'execution-not-active' using errcode = '22023';
    end if;
    next_status := 'in_progress';
  elsif kind = 'complete' then
    if existing.status is distinct from 'in_progress' then
      raise exception 'invalid-status-transition' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(existing.execution -> 'steps') as item(value)
               where item.value ->> 'state' = 'pending') then
      raise exception 'pending-steps-remain' using errcode = '22023';
    end if;
    next_status := 'completed';
  end if;

  -- Server-side construction: the next snapshot derives solely from the
  -- stored row, the validated command, the verified shelf rows, p_at, and
  -- the server clock. Owner, run, protocol identities and startedAt come
  -- from the stored row, never from the command; updatedAt is server-owned
  -- (v_now). The substitute replacement is built from the verified shelf
  -- and version rows — `owned: true` below is verified proof, never a
  -- carried-through caller claim.
  nsteps := jsonb_array_length(existing.execution -> 'steps');
  if kind in ('complete-step', 'skip-step', 'substitute-step', 'modify-step') then
    expected_state := case kind
      when 'complete-step' then 'confirmed'
      when 'skip-step' then 'skipped'
      when 'substitute-step' then 'substituted'
      else 'modified' end;
    if kind = 'complete-step' then
      new_deviation := 'null'::jsonb;
    elsif kind = 'skip-step' then
      new_deviation := jsonb_build_object('kind', 'skip', 'reason', reason);
    elsif kind = 'substitute-step' then
      new_deviation := jsonb_build_object('kind', 'substitute',
        'reason', reason,
        'replacement', jsonb_build_object(
          'shelfItemId', shelf_row.id,
          'productId', version_row.product_id,
          'productVersionId', version_row.id,
          'availability', shelf_row.availability,
          'owned', true));
    else
      new_deviation := jsonb_build_object('kind', 'modify',
        'reason', reason, 'detail', detail);
    end if;
    resolved := false;
    for position in 0..(nsteps - 1) loop
      stored_step := (existing.execution -> 'steps') -> position;
      if (stored_step ->> 'stepId') is distinct from step_id then
        new_steps := new_steps || stored_step;
      else
        resolved := true;
        new_step := jsonb_build_object(
          'stepId', stored_step ->> 'stepId',
          'position', stored_step -> 'position',
          'planned', stored_step -> 'planned',
          'waitStartedAt', stored_step -> 'waitStartedAt',
          'state', expected_state,
          'confirmedAt', case when kind = 'complete-step' then to_jsonb(p_at) else 'null'::jsonb end,
          'deviation', new_deviation);
        new_steps := new_steps || new_step;
      end if;
    end loop;
    if not resolved then
      raise exception 'unknown-step' using errcode = '22023';
    end if;
    new_execution := jsonb_build_object(
      'executionId', p_execution_id::text,
      'recommendationRunId', existing.recommendation_run_id::text,
      'startedAt', existing.execution -> 'startedAt',
      'updatedAt', to_jsonb(v_now) #>> '{}',
      'status', next_status,
      'steps', new_steps,
      'finishedAt', existing.execution -> 'finishedAt',
      'closeReason', existing.execution -> 'closeReason');
  else
    new_execution := jsonb_build_object(
      'executionId', p_execution_id::text,
      'recommendationRunId', existing.recommendation_run_id::text,
      'startedAt', existing.execution -> 'startedAt',
      'updatedAt', to_jsonb(v_now) #>> '{}',
      'status', next_status,
      'steps', existing.execution -> 'steps',
      'finishedAt', case when kind in ('abandon', 'complete')
        then to_jsonb(p_at) else (existing.execution -> 'finishedAt') end,
      'closeReason', case when kind = 'abandon'
        then to_jsonb(reason) when kind = 'complete' then 'null'::jsonb
        else (existing.execution -> 'closeReason') end);
  end if;

  -- Extra uses live beside the planned steps and survive every later command.
  if existing.execution ? 'extras' or kind = 'add-extra' then
    new_execution := new_execution || jsonb_build_object('extras',
      coalesce(existing.execution -> 'extras', '[]'::jsonb) || case when kind = 'add-extra'
        then jsonb_build_array(jsonb_build_object(
          'shelfItemId', shelf_row.id,
          'productId', version_row.product_id,
          'productVersionId', version_row.id,
          'itemName', item_name,
          'reason', reason,
          'recordedAt', p_at))
        else '[]'::jsonb end);
  end if;

  -- Lost-update guard: the revision predicate makes the write conditional, so
  -- a stale expected revision updates zero rows instead of overwriting.
  update public.protocol_executions
    set execution = new_execution, revision = existing.revision + 1,
        status = next_status, updated_at = v_now
    where user_id = uid and execution_id = p_execution_id
      and revision = p_expected_revision
    returning * into existing;
  if not found then
    raise exception 'revision-conflict' using errcode = '23505';
  end if;

  select coalesce(max(sequence), 0) + 1 into next_sequence
    from public.protocol_execution_events
    where user_id = uid and execution_id = p_execution_id;
  if next_sequence > 500 and kind <> 'abandon' then
    raise exception 'too-many-events' using errcode = '22023';
  end if;
  insert into public.protocol_execution_events(user_id, execution_id, sequence, kind, command, revision)
  values (uid, p_execution_id, next_sequence, 'command', p_command, existing.revision);

  receipt := jsonb_build_object(
    'executionId', existing.execution_id, 'recommendationRunId', existing.recommendation_run_id,
    'status', existing.status, 'revision', existing.revision,
    'updatedAt', existing.updated_at, 'createdAt', existing.created_at,
    'execution', existing.execution);
  insert into strandcue_private.protocol_execution_operations(user_id, operation_id, request, result)
  values (uid, p_operation_id, request, receipt);
  return receipt;
end;
$$;
reset role;

revoke create on schema strandcue_private from strandcue_mutator;
revoke set option for strandcue_mutator from current_user;

-- The guard. It sits on the tables that record or advance guidance, so a new
-- write path cannot forget it. It judges the row's owner, not the caller: the
-- Today service saves runs with no signed-in owner. It therefore belongs to
-- the migration role, like guard_trusted_heat_binding, and that role gets
-- read policies because it does not bypass row security everywhere. Runs and
-- assessments already have theirs.
do $$ begin
  execute format(
    'create policy safety_report_guard_read on public.safety_reports for select to %I using (true)',
    current_user);
  execute format(
    'create policy safety_lift_guard_read on strandcue_private.safety_lift_operations for select to %I using (true)',
    current_user);
  execute format(
    'create policy safety_heat_guard_read on strandcue_private.heat_coach_operations for select to %I using (true)',
    current_user);
end $$;

-- pg_temp is named last: with an empty path a caller's temporary type could
-- stand in for uuid or text and run its code as this role.
create function strandcue_private.refuse_during_safety_stop()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  owner_id uuid;
  last_lift timestamptz;
begin
  if tg_table_name in ('heat_coach_assessments', 'heat_coach_operations') then owner_id := new.owner;
  else owner_id := new.user_id; end if;
  -- Shared, so ordinary writes never wait for each other, only for a stop
  -- being recorded or lifted. The lock lasts until this write commits.
  if tg_table_name = 'protocol_executions' and tg_op = 'INSERT' then
    perform pg_advisory_xact_lock_shared(hashtext('safety-stop-start'), hashtext(owner_id::text));
  end if;
  perform pg_advisory_xact_lock_shared(hashtext('safety-stop'), hashtext(owner_id::text));
  if exists (select 1 from public.safety_reports r
      where r.user_id = owner_id and r.lifted_at is null) then
    raise exception 'safety-stop-open' using errcode = '42501';
  end if;
  if tg_op <> 'INSERT' or tg_table_name not in ('protocol_executions', 'recommendation_runs') then
    return new;
  end if;

  -- After a lift the person starts again from a new check-in, so nothing made
  -- before it may carry on. A repeated start returned its receipt before this.
  select max(o.lifted_at) into last_lift
    from strandcue_private.safety_lift_operations o where o.user_id = owner_id;
  if last_lift is null then return new; end if;
  if tg_table_name = 'protocol_executions' then
    if exists (select 1 from public.recommendation_runs r
        where r.user_id = owner_id and r.request_id = new.recommendation_run_id
          and r.created_at <= last_lift) then
      raise exception 'source-changed' using errcode = '22023';
    end if;
  else
    -- The service began this plan before the lift and saved it after.
    if new.source_revision is not null and new.as_of <= last_lift then
      raise exception 'source-changed' using errcode = '22023';
    end if;
    -- An assessment made again with the same answers keeps its first row, so a
    -- later operation that returned it counts as making it again.
    if exists (select 1 from public.heat_coach_assessments a
        where a.owner = owner_id and a.created_at <= last_lift
          and a.id::text = lower(new.decision #>> '{heatAssessmentBinding,assessmentId}')
          and not exists (select 1 from strandcue_private.heat_coach_operations o
            where o.owner = owner_id and o.recorded_at > last_lift
              and o.result ->> 'assessmentId' = a.id::text)) then
      raise exception 'source-changed' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function strandcue_private.refuse_during_safety_stop()
  from public, anon, authenticated, service_role;

create trigger safety_stop_guard before insert on public.recommendation_runs
  for each row execute function strandcue_private.refuse_during_safety_stop();
create trigger safety_stop_start_guard before insert on public.protocol_executions
  for each row execute function strandcue_private.refuse_during_safety_stop();
-- Pausing and ending a plan stay possible, and ending is how a stop closes it.
-- Only the plan's own progress counts: an operator can still set a legal hold.
create trigger safety_stop_continue_guard before update of execution, status on public.protocol_executions
  for each row when (new.status not in ('paused', 'abandoned'))
  execute function strandcue_private.refuse_during_safety_stop();
create trigger safety_stop_guard before insert on public.heat_coach_assessments
  for each row execute function strandcue_private.refuse_during_safety_stop();
-- A repeated request can return an earlier assessment without a new row there,
-- but it always writes its receipt here. A retry of one operation replays first.
create trigger safety_stop_guard before insert on strandcue_private.heat_coach_operations
  for each row execute function strandcue_private.refuse_during_safety_stop();
create trigger safety_stop_guard before insert on public.treatment_programmes
  for each row execute function strandcue_private.refuse_during_safety_stop();
-- Pausing or leaving a programme is not advancing it.
create trigger safety_stop_guard before insert on public.treatment_programme_events
  for each row when (new.kind not in ('pause', 'abandon'))
  execute function strandcue_private.refuse_during_safety_stop();

-- Saved report details. Signs and the product are health information: they are
-- stored only while the owner's safety_report_details consent is granted, and
-- withdrawing it removes them. The dates stay, so an open stop stays open.
alter table public.consent_records
  drop constraint consent_records_purpose_check,
  add constraint consent_records_purpose_check check (purpose in (
    'hair_passport_processing', 'marketing_email', 'community_outcomes',
    'product_analytics', 'weather_context', 'safety_report_details'
  ));

grant strandcue_mutator to current_user with set true;
grant create on schema strandcue_private to strandcue_mutator;
grant update (signs, user_product_id, product_version_id, execution_id)
  on public.safety_reports to strandcue_mutator;

-- The 20261101130000 definition with the new purpose added. CREATE OR REPLACE
-- keeps the owner and the grants.
set role strandcue_mutator;
create or replace function strandcue_private.set_consent(p_operation_id uuid, p_purpose text, p_granted boolean)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  uid uuid := strandcue_private.request_uid();
  payload jsonb;
  prev strandcue_private.consent_operations%rowtype;
  result jsonb;
begin
  if uid is null then raise exception 'authentication-required' using errcode = '42501'; end if;
  if p_operation_id is null or p_purpose is null or p_granted is null then raise exception 'invalid-operation' using errcode = '22023'; end if;
  if p_purpose not in ('hair_passport_processing','marketing_email','community_outcomes','product_analytics','weather_context','safety_report_details') then
    raise exception 'unknown-purpose' using errcode = '22023';
  end if;
  if p_purpose = 'hair_passport_processing' and not p_granted then
    raise exception 'required-purpose' using errcode = '22023';
  end if;
  payload := jsonb_build_object('op', p_operation_id, 'purpose', p_purpose, 'granted', p_granted);
  select * into prev from strandcue_private.consent_operations where user_id = uid and operation_id = p_operation_id;
  if found then
    if prev.payload <> payload then raise exception 'operation-conflict' using errcode = '23505'; end if;
    return prev.result;
  end if;
  perform 1 from public.profiles where user_id = uid and account_status = 'active';
  if not found then raise exception 'account-not-active' using errcode = '42501'; end if;
  insert into public.consent_records(user_id, purpose, granted) values (uid, p_purpose, p_granted);
  result := jsonb_build_object('purpose', p_purpose, 'granted', p_granted, 'recordedAt', now());
  insert into strandcue_private.consent_operations(user_id, operation_id, payload, result) values (uid, p_operation_id, payload, result);
  return result;
end;
$$;
reset role;

-- The lock is the stop lock. A save holds it while it reads the consent and
-- writes, so a withdrawal either clears what was saved or is seen by the save.
create function strandcue_private.clear_safety_report_details()
returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('safety-stop'), hashtext(new.user_id::text));
  update public.safety_reports
    set signs = null, user_product_id = null, product_version_id = null, execution_id = null
    where user_id = new.user_id;
  return null;
end;
$$;
alter function strandcue_private.clear_safety_report_details() owner to strandcue_mutator;
create trigger safety_report_details_withdrawal after insert on public.consent_records
  for each row when (new.purpose = 'safety_report_details' and not new.granted)
  execute function strandcue_private.clear_safety_report_details();

-- Each save replaces all the details of one report.
create function strandcue_private.save_safety_stop_details(
  p_report_id uuid, p_signs text[], p_user_product_id uuid, p_execution_id uuid
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  uid uuid := strandcue_private.safety_stop_require_owner();
  version uuid;
begin
  -- Profile first, as in record_safety_stop.
  perform 1 from public.profiles
    where user_id = uid and account_status = 'active' for key share;
  if not found then raise exception 'account-not-active' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('safety-stop'), hashtext(uid::text));
  if not coalesce((select c.granted from public.consent_records c
      where c.user_id = uid and c.purpose = 'safety_report_details'
      order by c.recorded_at desc, c.id desc limit 1), false) then
    raise exception 'consent-required' using errcode = '42501';
  end if;
  -- An empty array has no dimensions. The messages never repeat the signs.
  if coalesce(array_ndims(p_signs), 0) <> 1 then
    raise exception 'invalid-sign' using errcode = '22023';
  end if;
  if not p_signs <@ array['severe-burning','swelling','breathing-difficulty',
      'eye-exposure','open-wound','sudden-patchy-loss']::text[]
    or array_position(p_signs, null) is not null
    or cardinality(p_signs) <> (select count(distinct s) from unnest(p_signs) s) then
    raise exception 'invalid-sign' using errcode = '22023';
  end if;
  perform 1 from public.safety_reports where id = p_report_id and user_id = uid;
  if not found then raise exception 'report-not-found' using errcode = '42501'; end if;
  if p_user_product_id is not null then
    select u.version_id into version from public.user_products u
      where u.id = p_user_product_id and u.owner = uid;
    if not found then raise exception 'unknown-shelf-item' using errcode = '42501'; end if;
  end if;
  if p_execution_id is not null then
    perform 1 from public.protocol_executions
      where user_id = uid and execution_id = p_execution_id;
    if not found then raise exception 'execution-not-found' using errcode = '42501'; end if;
  end if;
  update public.safety_reports
    set signs = p_signs, user_product_id = p_user_product_id,
      product_version_id = version, execution_id = p_execution_id
    where id = p_report_id and user_id = uid;
  return jsonb_build_object('reportId', p_report_id);
end;
$$;
alter function strandcue_private.save_safety_stop_details(uuid,text[],uuid,uuid)
  owner to strandcue_mutator;

create function public.save_safety_stop_details(
  p_report_id uuid, p_signs text[], p_user_product_id uuid, p_execution_id uuid
) returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  return strandcue_private.save_safety_stop_details(
    p_report_id, p_signs, p_user_product_id, p_execution_id);
end;
$$;

revoke all on function strandcue_private.clear_safety_report_details(),
  strandcue_private.save_safety_stop_details(uuid,text[],uuid,uuid),
  public.save_safety_stop_details(uuid,text[],uuid,uuid)
  from public, anon, authenticated, service_role;
grant execute on function strandcue_private.save_safety_stop_details(uuid,text[],uuid,uuid),
  public.save_safety_stop_details(uuid,text[],uuid,uuid) to authenticated;

-- Export: the owner's reports join the document. Operation ids stay out, as in
-- every other family.
alter function strandcue_private.export_build_csv(uuid)
  rename to export_build_csv_before_safety_stop;

create function strandcue_private.export_build_csv(p_uid uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_base jsonb;
  v_csv text;
  v_versions text;
begin
  v_base := strandcue_private.export_build_csv_before_safety_stop(p_uid);
  select 'id,user_id,reported_at,surface,execution_id,signs,user_product_id,product_version_id,lifted_at'
    || chr(10) || coalesce(string_agg(
      strandcue_private.csv_quote(r.id::text) || ','
      || strandcue_private.csv_quote(r.user_id::text) || ','
      || strandcue_private.csv_quote(r.reported_at::text) || ','
      || strandcue_private.csv_quote(r.surface) || ','
      || strandcue_private.csv_quote(r.execution_id::text) || ','
      || strandcue_private.csv_quote(r.signs::text) || ','
      || strandcue_private.csv_quote(r.user_product_id::text) || ','
      || strandcue_private.csv_quote(r.product_version_id::text) || ','
      || strandcue_private.csv_quote(r.lifted_at::text),
      chr(10) order by r.reported_at, r.id), '')
    into v_csv from public.safety_reports r where r.user_id = p_uid;
  v_versions := regexp_replace(v_base->'files'->>'schema_versions.csv',
    '^export,[0-9]+$', 'export,10', 'm') || chr(10) || 'safetyReports,1';
  return jsonb_set(v_base, '{files}', (v_base->'files') || jsonb_build_object(
    'safety_reports.csv', v_csv, 'schema_versions.csv', v_versions));
end;
$$;
alter function strandcue_private.export_build_csv(uuid) owner to strandcue_mutator;

alter function strandcue_private.request_export(uuid,text)
  rename to request_export_before_safety_stop;

create function strandcue_private.request_export(p_operation_id uuid, p_format text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_uid uuid := strandcue_private.request_uid();
  v_receipt jsonb;
  v_job uuid;
  v_document jsonb;
begin
  -- A replay returns what was issued; the layers below keep it unchanged.
  if exists (select 1 from strandcue_private.export_operations o
      where o.user_id = v_uid and o.operation_id = p_operation_id) then
    return strandcue_private.request_export_before_safety_stop(p_operation_id, p_format);
  end if;
  v_receipt := strandcue_private.request_export_before_safety_stop(p_operation_id, p_format);
  v_job := (v_receipt->>'jobId')::uuid;
  select j.document into v_document from public.export_jobs j
    where j.id = v_job and j.owner = v_uid for update;
  if p_format = 'json' then
    v_document := v_document || jsonb_build_object(
      'schemaVersions', (v_document->'schemaVersions')
        || jsonb_build_object('export', 10, 'safetyReports', 1),
      'safetyReports', (select coalesce(jsonb_agg(to_jsonb(r) - 'operation_id'
        order by r.reported_at, r.id), '[]'::jsonb)
        from public.safety_reports r where r.user_id = v_uid));
    -- The size guard below ran before these rows were added.
    if octet_length(v_document::text) > strandcue_private.get_max_export_size_bytes() then
      raise exception 'payload-too-large' using errcode = 'P0001';
    end if;
  end if;
  v_receipt := v_receipt || jsonb_build_object('recordCount', (v_receipt->>'recordCount')::integer
    + (select count(*)::integer from public.safety_reports r where r.user_id = v_uid));
  update public.export_jobs set document = v_document,
    record_count = (v_receipt->>'recordCount')::integer
    where id = v_job and owner = v_uid;
  update strandcue_private.export_operations set result = v_receipt
    where user_id = v_uid and operation_id = p_operation_id;
  return v_receipt;
end;
$$;
alter function strandcue_private.request_export(uuid,text) owner to strandcue_mutator;

revoke all on function strandcue_private.export_build_csv_before_safety_stop(uuid),
  strandcue_private.export_build_csv(uuid),
  strandcue_private.request_export_before_safety_stop(uuid,text),
  strandcue_private.request_export(uuid,text) from public, anon, authenticated;
grant execute on function strandcue_private.export_build_csv_before_safety_stop(uuid),
  strandcue_private.export_build_csv(uuid),
  strandcue_private.request_export_before_safety_stop(uuid,text),
  strandcue_private.request_export(uuid,text) to strandcue_mutator;
grant execute on function strandcue_private.request_export(uuid,text) to authenticated;

revoke create on schema strandcue_private from strandcue_mutator;
revoke set option for strandcue_mutator from current_user;
