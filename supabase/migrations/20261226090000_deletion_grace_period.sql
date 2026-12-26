-- Account deletion can be cancelled for thirty days after it is requested.
-- Access stays blocked from the request onwards; only the irreversible purge
-- waits. Requests already pending are measured from when they were made.
-- create or replace keeps the existing owner and service-only grants.
-- Rollback: docs/verification/2026-12-26-deletion-grace/rollback.sql

create or replace function public.deletion_worker_claim(p_lease uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare job public.deletion_tombstones;
begin
  if p_lease is null then raise exception 'invalid-lease' using errcode='22023'; end if;
  -- Already-purged retries have no cancellable profile.
  select t.* into job from public.deletion_tombstones t
    where t.auth_deleted_at is null
      and (t.worker_lease_until is null or t.worker_lease_until <= now())
      and (t.worker_retry_at is null or t.worker_retry_at <= now())
      and t.purge_completed_at is not null
    order by t.deleted_at, t.user_id for update skip locked limit 1;
  if not found then
    -- Lock both rows without waiting; cancellation holds the profile lock.
    select t.* into job from public.profiles p join public.deletion_tombstones t on t.user_id=p.user_id
      where p.account_status='deleting' and t.purge_completed_at is null
        and t.deleted_at <= now() - interval '30 days'
        and t.auth_deleted_at is null
        and (t.worker_lease_until is null or t.worker_lease_until<=now())
        and (t.worker_retry_at is null or t.worker_retry_at<=now())
      order by t.deleted_at,t.user_id for update of p,t skip locked limit 1;
  end if;
  if not found then return null; end if;
  delete from public.profiles where user_id=job.user_id and account_status='deleting';
  update public.deletion_tombstones set purge_completed_at=coalesce(purge_completed_at,now()),
    worker_lease=p_lease, worker_lease_until=now()+interval '5 minutes',
    worker_attempts=worker_attempts+1, worker_error=null
    where user_id=job.user_id;
  return jsonb_build_object('userId',job.user_id,'lease',p_lease);
end $$;

create or replace function public.deletion_purge()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare purged integer := 0;
begin
  update public.deletion_tombstones t set purge_completed_at = now()
    from public.profiles p
    where p.user_id = t.user_id and p.account_status = 'deleting' and t.purge_completed_at is null
      and t.deleted_at <= now() - interval '30 days';
  delete from public.profiles p
    using public.deletion_tombstones t
    where p.user_id = t.user_id and p.account_status = 'deleting' and t.purge_completed_at is not null;
  get diagnostics purged = row_count;
  return jsonb_build_object('purged', purged);
end;
$$;
