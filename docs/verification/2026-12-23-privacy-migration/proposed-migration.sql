-- PROPOSAL ONLY. Not a migration until approved and moved to supabase/migrations/.
-- Intended name: 20261223120000_privacy_export_limits_and_deletion_access.sql
--
-- 1. Export ceiling measures the serialized document, not compressed storage.
-- 2. The same ceiling covers CSV, which is built in memory like JSON.
-- 3. A missing config row falls back to 50 MB instead of no limit.
-- 4. A deleting account can no longer read its three activity child tables.

grant strandcue_mutator to current_user with set true;
grant create on schema strandcue_private to strandcue_mutator;
grant usage on schema public to strandcue_mutator;

create or replace function strandcue_private.get_max_export_size_bytes()
returns bigint
language sql
security definer
set search_path = '' as $$
  select coalesce(
    (select (value->>0)::bigint from public.strandcue_config where key = 'max_export_size_mb'),
    50) * 1024 * 1024
$$;

-- The raise aborts the whole call, so the job and operation rows never commit
-- and no explicit cleanup is needed.
create or replace function strandcue_private.request_export(p_operation_id uuid, p_format text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_uid uuid := strandcue_private.request_uid();
  v_result jsonb;
  v_size bigint;
begin
  v_result := strandcue_private.request_export_before_size_guard(p_operation_id, p_format);
  if v_uid is not null then
    select octet_length(j.document::text) into v_size
    from public.export_jobs j
    where j.id = (v_result ->> 'jobId')::uuid and j.owner = v_uid;
    if v_size > strandcue_private.get_max_export_size_bytes() then
      raise exception 'payload-too-large' using errcode = 'P0001';
    end if;
  end if;
  return v_result;
end;
$$;
alter function strandcue_private.request_export(uuid, text) owner to strandcue_mutator;

-- Only the removed cleanup statements used these.
revoke delete on public.export_jobs from strandcue_mutator;
revoke delete on strandcue_private.export_operations from strandcue_mutator;

alter policy activity_product_read on public.activity_products
  using (owner = (select strandcue_private.request_uid())
    and exists(select 1 from public.profiles p where p.user_id = activity_products.owner and p.account_status = 'active'));
alter policy activity_tool_read on public.activity_tools
  using (owner = (select strandcue_private.request_uid())
    and exists(select 1 from public.profiles p where p.user_id = activity_tools.owner and p.account_status = 'active'));
alter policy heat_event_read on public.activity_heat_events
  using (owner = (select strandcue_private.request_uid())
    and exists(select 1 from public.profiles p where p.user_id = activity_heat_events.owner and p.account_status = 'active'));

revoke create on schema strandcue_private from strandcue_mutator;
revoke set option for strandcue_mutator from current_user;
