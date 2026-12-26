-- Record the person's agreement when a verified account is completed, then
-- include the recorded policy versions in their export.
-- The verified profile completion is the durable agreement boundary. The
-- sign-up checkbox is disclosure only: email confirmation may use a different
-- device. Policy versions are set by this migration, never by the client, and
-- are the effective dates of the published privacy notice and terms. A new
-- effective date needs a new migration.
grant strandcue_mutator to current_user with set true;
grant create on schema strandcue_private to strandcue_mutator;

alter table public.consent_records
  add column privacy_notice_version text,
  add column terms_version text,
  add constraint consent_policy_versions_together check (
    (privacy_notice_version is null) = (terms_version is null)
  );

create function strandcue_private.complete_account_with_agreement(
  p_username text, p_eligible boolean, p_agreed boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := strandcue_private.request_uid();
  result jsonb;
begin
  if uid is null then raise exception 'authentication-required' using errcode = '42501'; end if;
  if p_agreed is distinct from true then
    raise exception 'agreement-required' using errcode = '22023';
  end if;
  -- The existing core verifies the email claims, checks the deletion
  -- tombstone, serializes this owner and creates the profile and passport.
  result := strandcue_private.complete_account(p_username, p_eligible);
  if not exists (
    select 1 from public.consent_records c
      where c.user_id = uid and c.purpose = 'hair_passport_processing'
        and c.granted and c.privacy_notice_version = '2026-12-26'
        and c.terms_version = '2026-10-08'
  ) then
    insert into public.consent_records
      (user_id, purpose, granted, privacy_notice_version, terms_version)
      values (uid, 'hair_passport_processing', true, '2026-12-26', '2026-10-08');
  end if;
  return result;
end;
$$;
alter function strandcue_private.complete_account_with_agreement(text,boolean,boolean)
  owner to strandcue_mutator;
revoke all on function strandcue_private.complete_account(text,boolean)
  from public,anon,authenticated;
revoke all on function strandcue_private.complete_account_with_agreement(text,boolean,boolean)
  from public,anon,authenticated;
grant execute on function strandcue_private.complete_account_with_agreement(text,boolean,boolean)
  to authenticated;

-- Remove the obsolete API signature so PostgREST sees one completion RPC.
drop function public.complete_account(text,boolean);
create function public.complete_account(
  p_username text, p_eligible boolean, p_agreed boolean
) returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  if strandcue_private.request_uid() is null then
    raise exception 'authentication-required' using errcode = '42501';
  end if;
  return strandcue_private.complete_account_with_agreement(
    p_username, p_eligible, p_agreed);
end;
$$;
revoke all on function public.complete_account(text,boolean,boolean)
  from public,anon,authenticated;
grant execute on function public.complete_account(text,boolean,boolean)
  to authenticated;

revoke create on schema strandcue_private from strandcue_mutator;
revoke set option for strandcue_mutator from current_user;

-- Export the server-recorded policy versions alongside the consent event.
grant strandcue_mutator to current_user with set true;
grant create on schema strandcue_private to strandcue_mutator;

alter function strandcue_private.export_build_csv(uuid)
  rename to export_build_csv_before_signup_agreement;

create function strandcue_private.export_build_csv(p_uid uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  v_base jsonb;
  v_consent_csv text;
  v_versions_csv text;
begin
  v_base := strandcue_private.export_build_csv_before_signup_agreement(p_uid);
  select 'id,purpose,granted,recorded_at,privacy_notice_version,terms_version' || chr(10)
    || coalesce(string_agg(
      strandcue_private.csv_quote(c.id::text) || ','
      || strandcue_private.csv_quote(c.purpose) || ','
      || strandcue_private.csv_quote(c.granted::text) || ','
      || strandcue_private.csv_quote(c.recorded_at::text) || ','
      || strandcue_private.csv_quote(c.privacy_notice_version) || ','
      || strandcue_private.csv_quote(c.terms_version),
      chr(10) order by c.recorded_at,c.id), '')
    into v_consent_csv from public.consent_records c where c.user_id=p_uid;
  v_versions_csv := regexp_replace(
    regexp_replace(v_base->'files'->>'schema_versions.csv',
      '^export,[0-9]+$', 'export,9', 'm'),
    '^consentRecords,[0-9]+$', 'consentRecords,2', 'm');
  return jsonb_set(v_base,'{files}',(v_base->'files') || jsonb_build_object(
    'consent_records.csv',v_consent_csv,'schema_versions.csv',v_versions_csv));
end;
$$;
alter function strandcue_private.export_build_csv(uuid) owner to strandcue_mutator;

alter function strandcue_private.request_export(uuid,text)
  rename to request_export_before_signup_agreement;

create function strandcue_private.request_export(p_operation_id uuid,p_format text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  v_owner uuid := strandcue_private.request_uid();
  v_issued_job uuid;
  v_issued_document jsonb;
  v_receipt jsonb;
begin
  -- An inner layer rewrites schema versions on every call, so keep the issued
  -- document and put it back after an idempotent replay.
  select j.id, j.document into v_issued_job, v_issued_document
    from strandcue_private.export_operations o
    join public.export_jobs j on j.id=(o.result->>'jobId')::uuid and j.owner=o.user_id
    where o.user_id=v_owner and o.operation_id=p_operation_id;
  v_receipt := strandcue_private.request_export_before_signup_agreement(
    p_operation_id,p_format);
  if v_issued_job is not null then
    update public.export_jobs j set document=v_issued_document
      where j.id=v_issued_job and j.owner=v_owner;
  elsif p_format='json' then
    update public.export_jobs j set document=jsonb_set(j.document,'{schemaVersions}',
      (j.document->'schemaVersions') || jsonb_build_object('export',9,'consentRecords',2))
      where j.id=(v_receipt->>'jobId')::uuid and j.owner=v_owner;
  end if;
  return v_receipt;
end;
$$;
alter function strandcue_private.request_export(uuid,text) owner to strandcue_mutator;

revoke all on function strandcue_private.export_build_csv_before_signup_agreement(uuid),
  strandcue_private.export_build_csv(uuid),
  strandcue_private.request_export_before_signup_agreement(uuid,text),
  strandcue_private.request_export(uuid,text) from public,anon,authenticated;
grant execute on function strandcue_private.export_build_csv_before_signup_agreement(uuid),
  strandcue_private.export_build_csv(uuid),
  strandcue_private.request_export_before_signup_agreement(uuid,text),
  strandcue_private.request_export(uuid,text) to strandcue_mutator;
grant execute on function strandcue_private.request_export(uuid,text) to authenticated;

revoke create on schema strandcue_private from strandcue_mutator;
revoke set option for strandcue_mutator from current_user;
