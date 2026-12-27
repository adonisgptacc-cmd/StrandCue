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
create table strandcue_private.safety_lift_operations (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  operation_id uuid not null,
  lifted integer not null,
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
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := strandcue_private.request_uid();
begin
  if uid is null then raise exception 'authentication-required' using errcode = '42501'; end if;
  perform 1 from public.profiles where user_id = uid and account_status = 'active';
  if not found then raise exception 'account-not-active' using errcode = '42501'; end if;
  return uid;
end;
$$;
alter function strandcue_private.safety_stop_require_owner() owner to strandcue_mutator;

create function strandcue_private.get_safety_stop_state()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := strandcue_private.safety_stop_require_owner();
  since timestamptz;
begin
  select min(r.reported_at) into since from public.safety_reports r
    where r.user_id = uid and r.lifted_at is null;
  return jsonb_build_object(
    'enabled', (select s.enabled from strandcue_private.safety_stop_settings s),
    'open', since is not null,
    'openSince', since);
end;
$$;
alter function strandcue_private.get_safety_stop_state() owner to strandcue_mutator;

create function strandcue_private.record_safety_stop(
  p_operation_id uuid, p_surface text, p_reported_at timestamptz
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := strandcue_private.safety_stop_require_owner();
  report uuid;
begin
  if p_operation_id is null or p_reported_at is null or p_surface is null
    or p_surface not in ('check_in','plan','cue_check') then
    raise exception 'invalid-operation' using errcode = '22023';
  end if;
  if not exists (select 1 from strandcue_private.safety_stop_settings s where s.enabled) then
    raise exception 'safety-stop-disabled' using errcode = 'P0001';
  end if;
  -- One owner at a time, so a retry converges on the first report.
  perform pg_advisory_xact_lock(hashtext('safety-stop'), hashtext(uid::text));
  select r.id into report from public.safety_reports r
    where r.user_id = uid and r.operation_id = p_operation_id;
  if not found then
    insert into public.safety_reports (user_id, operation_id, reported_at, surface)
      values (uid, p_operation_id, least(p_reported_at, now()), p_surface)
      returning id into report;
  end if;
  return jsonb_build_object('reportId', report,
    'state', strandcue_private.get_safety_stop_state());
end;
$$;
alter function strandcue_private.record_safety_stop(uuid,text,timestamptz) owner to strandcue_mutator;

create function strandcue_private.lift_safety_stops(p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := strandcue_private.safety_stop_require_owner();
  closed integer;
begin
  if p_operation_id is null then
    raise exception 'invalid-operation' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('safety-stop'), hashtext(uid::text));
  select o.lifted into closed from strandcue_private.safety_lift_operations o
    where o.user_id = uid and o.operation_id = p_operation_id;
  if not found then
    update public.safety_reports set lifted_at = now()
      where user_id = uid and lifted_at is null;
    get diagnostics closed = row_count;
    insert into strandcue_private.safety_lift_operations (user_id, operation_id, lifted)
      values (uid, p_operation_id, closed);
  end if;
  return jsonb_build_object('lifted', closed,
    'state', strandcue_private.get_safety_stop_state());
end;
$$;
alter function strandcue_private.lift_safety_stops(uuid) owner to strandcue_mutator;

create function public.record_safety_stop(
  p_operation_id uuid, p_surface text, p_reported_at timestamptz
) returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  return strandcue_private.record_safety_stop(p_operation_id, p_surface, p_reported_at);
end;
$$;

create function public.lift_safety_stops(p_operation_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  return strandcue_private.lift_safety_stops(p_operation_id);
end;
$$;

create function public.get_safety_stop_state()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  return strandcue_private.get_safety_stop_state();
end;
$$;

revoke all on function strandcue_private.safety_stop_require_owner(),
  strandcue_private.get_safety_stop_state(),
  strandcue_private.record_safety_stop(uuid,text,timestamptz),
  strandcue_private.lift_safety_stops(uuid),
  public.get_safety_stop_state(),
  public.record_safety_stop(uuid,text,timestamptz),
  public.lift_safety_stops(uuid) from public, anon, authenticated;
grant execute on function strandcue_private.safety_stop_require_owner() to strandcue_mutator;
grant execute on function strandcue_private.get_safety_stop_state(),
  strandcue_private.record_safety_stop(uuid,text,timestamptz),
  strandcue_private.lift_safety_stops(uuid),
  public.get_safety_stop_state(),
  public.record_safety_stop(uuid,text,timestamptz),
  public.lift_safety_stops(uuid) to authenticated;

revoke create on schema strandcue_private from strandcue_mutator;
revoke set option for strandcue_mutator from current_user;
