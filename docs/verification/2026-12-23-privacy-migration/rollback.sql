-- Rollback for the proposal: apply as a later forward migration. It restores
-- the definitions from 20261114140000_export_size_guard.sql and
-- 20260924150000_activities_history.sql, including their defects. No data moves.

grant strandcue_mutator to current_user with set true;
grant create on schema strandcue_private to strandcue_mutator;
grant usage on schema public to strandcue_mutator;

create or replace function strandcue_private.get_max_export_size_bytes()
returns bigint
language sql
security definer
set search_path = '' as $$
  select coalesce((value->>0)::bigint, 50) * 1024 * 1024
  from public.strandcue_config
  where key = 'max_export_size_mb'
$$;

create or replace function strandcue_private.request_export(p_operation_id uuid, p_format text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_uid uuid := strandcue_private.request_uid();
  v_result jsonb;
  v_job uuid;
  v_document jsonb;
  v_estimated_size bigint;
  v_max_size_bytes bigint := strandcue_private.get_max_export_size_bytes();
begin
  -- Call the previous export function to build the document and create the job
  v_result := strandcue_private.request_export_before_size_guard(p_operation_id, p_format);
  
  -- For JSON format, check the size of the generated document
  if p_format = 'json' and v_uid is not null then
    v_job := (v_result ->> 'jobId')::uuid;
    
    -- Fetch the document that was just stored
    select document into v_document
    from public.export_jobs
    where id = v_job and owner = v_uid;
    
    if v_document is not null then
      -- Estimate size using pg_column_size on the JSON document
      v_estimated_size := pg_column_size(v_document);
      
      if v_estimated_size > v_max_size_bytes then
        -- Clean up: delete the export job and operation record
        delete from public.export_jobs where id = v_job;
        delete from strandcue_private.export_operations 
        where user_id = v_uid and operation_id = p_operation_id;
        
        raise exception 'payload-too-large'
          using errcode = 'P0001';
      end if;
    end if;
  end if;
  
  return v_result;
end;
$$;
alter function strandcue_private.request_export(uuid, text) owner to strandcue_mutator;

grant delete on public.export_jobs to strandcue_mutator;
grant delete on strandcue_private.export_operations to strandcue_mutator;

alter policy activity_product_read on public.activity_products
  using (owner = (select strandcue_private.request_uid()));
alter policy activity_tool_read on public.activity_tools
  using (owner = (select strandcue_private.request_uid()));
alter policy heat_event_read on public.activity_heat_events
  using (owner = (select strandcue_private.request_uid()));

revoke create on schema strandcue_private from strandcue_mutator;
revoke set option for strandcue_mutator from current_user;
