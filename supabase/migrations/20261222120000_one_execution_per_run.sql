-- One execution per recommendation run (HIST-07).
--
-- start_execution refused a repeated execution id but accepted a new operation
-- and execution id for a run whose execution already existed, so a finished
-- routine could be started and recorded again. The function below is the
-- 20261114130000 definition with one added check. Rows that already share a
-- run are left as they are. CREATE OR REPLACE keeps the owner and the grants.

grant strandcue_mutator to current_user with set true;
grant create on schema strandcue_private to strandcue_mutator;
set role strandcue_mutator;

create or replace function strandcue_private.start_execution(
  p_operation_id uuid, p_execution_id uuid, p_recommendation_run_id uuid,
  p_started_at timestamptz, p_decision_hash text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  uid uuid := strandcue_private.request_uid();
  run public.recommendation_runs%rowtype;
  stored jsonb;
  step jsonb;
  existing public.protocol_executions%rowtype;
  existing_op strandcue_private.protocol_execution_operations%rowtype;
  request jsonb;
  execution jsonb;
  receipt jsonb;
  v_decision_hash text := p_decision_hash;
begin
  if uid is null then raise exception 'authentication-required' using errcode = '42501'; end if;
  if p_operation_id is null or p_execution_id is null or p_recommendation_run_id is null
     or p_started_at is null then
    raise exception 'invalid-operation' using errcode = '22023';
  end if;
  perform 1 from public.profiles where user_id = uid and account_status = 'active';
  if not found then raise exception 'account-not-active' using errcode = '42501'; end if;
  
  -- Owned-run verification happens FIRST, before any execution write. The
  -- argument names the run's request_id, not its primary-key id. FOR UPDATE
  -- locks the run row for the checks below.
  select * into run from public.recommendation_runs
    where user_id = uid and request_id = p_recommendation_run_id for update;
  if not found then raise exception 'run-not-owned' using errcode = '42501'; end if;

  -- Operation reservation (DB-002): transaction-scoped advisory lock on
  -- (owner, operation) BEFORE the replay SELECT. A concurrent retry of the
  -- same operation blocks here until the winner commits, then replays the
  -- committed receipt instead of colliding on the operations primary key.
  -- Released automatically at COMMIT/ROLLBACK; lock order (run row first,
  -- advisory second) cannot deadlock against the transition core, which
  -- takes no row lock before its own reservation.
  perform pg_advisory_xact_lock(
    hashtext('protocol-execution-op'),
    hashtext(uid::text || ':' || p_operation_id::text));

  -- The stored request carries no caller decision: there is nothing for the
  -- caller to vary, so identical operation ids always replay identically.
  request := jsonb_build_object(
    'operationId', p_operation_id, 'executionId', p_execution_id,
    'recommendationRunId', p_recommendation_run_id,
    'startedAt', p_started_at);
  select * into existing_op from strandcue_private.protocol_execution_operations
    where user_id = uid and operation_id = p_operation_id;
  if found then
    if existing_op.request is distinct from request then
      raise exception 'operation-conflict' using errcode = '23505';
    end if;
    return existing_op.result;
  end if;

  -- Caller-time skew (DB-004): p_started_at is a CLAIMED event time, not
  -- receipt time. It must sit inside +5 minutes / -24 hours around server
  -- now() (rationale in the header). After the replay early-return above,
  -- so retries of accepted operations still replay once aged out.
  if p_started_at > now() + interval '5 minutes'
     or p_started_at < now() - interval '24 hours' then
    raise exception 'timestamp-out-of-range' using errcode = '22023';
  end if;

  -- Per-owner bound (DB-001): at most 10 non-terminal executions. Terminal
  -- rows never count, so finishing a routine frees its slot.
  if (select count(*) from public.protocol_executions
      where user_id = uid and status in ('in_progress', 'paused')) >= 10 then
    raise exception 'too-many-active-executions' using errcode = '22023';
  end if;

  stored := run.decision;
  if stored is null or jsonb_typeof(stored) != 'object' then
    raise exception 'malformed-protocol' using errcode = '22023';
  end if;
  if (stored ->> 'status') is distinct from 'ready' then
    raise exception 'not-ready-decision' using errcode = '22023';
  end if;
  if run.trusted is not true then
    raise exception 'untrusted-decision' using errcode = '22023';
  end if;
  if stored -> 'steps' is null or jsonb_typeof(stored -> 'steps') != 'array' then
    raise exception 'malformed-protocol' using errcode = '22023';
  end if;
  if jsonb_array_length(stored -> 'steps') < 1 then
    raise exception 'empty-plan' using errcode = '22023';
  end if;
  -- Per-execution step bound (DB-001): far above any human routine, and it
  -- converts an oversized plan into a stable code instead of a raw CHECK
  -- failure on the 256 KiB execution column at insert time.
  if jsonb_array_length(stored -> 'steps') > 200 then
    raise exception 'too-many-steps' using errcode = '22023';
  end if;
  for step in select jsonb_array_elements(stored -> 'steps') loop
    if jsonb_typeof(step) != 'object'
       or step ->> 'stepId' is null or length(step ->> 'stepId') < 1
       or step ->> 'position' is null
       or (step ->> 'position') !~ '^[1-9][0-9]{0,8}$' then
      raise exception 'malformed-protocol' using errcode = '22023';
    end if;
  end loop;

  -- Heat binding validation for assessed heat steps (from 20261030190000)
  if exists (
    select 1 from jsonb_array_elements(stored -> 'steps') s
    where s->>'action' = 'heat' or s ? 'heatActionRef' or s ? 'heatPrescription'
  ) then
    if not strandcue_private.assessed_heat_decision_valid(uid, stored) then
      raise exception 'invalid-heat-binding' using errcode = '22023';
    end if;
  end if;

  select * into existing from public.protocol_executions
    where user_id = uid and execution_id = p_execution_id;
  if found then raise exception 'execution-conflict' using errcode = '23505'; end if;

  -- HIST-07: a protocol has at most one execution session. Any earlier one,
  -- whether in progress, paused, completed or abandoned, uses up the run;
  -- repeating the routine needs a freshly generated and validated run. The
  -- run row is locked above, so a concurrent start of the same run waits and
  -- then sees this row. Replays of an accepted operation returned earlier.
  perform 1 from public.protocol_executions
    where user_id = uid and recommendation_run_id = p_recommendation_run_id;
  if found then raise exception 'run-already-executed' using errcode = '23505'; end if;

  -- The initial snapshot derives SOLELY from the stored trusted decision.
  execution := strandcue_private.build_initial_execution(
    p_execution_id, p_recommendation_run_id, stored, p_started_at);

  -- Use provided decision_hash or fetch from source run
  if v_decision_hash is null then
    v_decision_hash := run.decision_hash;
  end if;

  insert into public.protocol_executions(
    user_id, execution_id, recommendation_run_id, decision, execution, revision, status, decision_hash)
  values (uid, p_execution_id, p_recommendation_run_id, stored, execution, 0, 'in_progress', v_decision_hash)
  returning * into existing;

  insert into public.protocol_execution_events(user_id, execution_id, sequence, kind, command, revision)
  values (uid, p_execution_id, 1, 'started', jsonb_build_object('kind', 'start'), 0);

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
