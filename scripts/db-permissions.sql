-- One line per permission, owner, row rule, trigger and project role. Read-only.
-- Run by scripts/check-db-permissions.ts against a local database and a live one.
with grants as (
  select 'table' as kind, n.nspname || '.' || c.relname as object, x.grantee, x.privilege_type
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(c.relacl) x
    where n.nspname in ('public', 'strandcue_private') and c.relkind in ('r', 'v', 'm', 'S')
  union all
  select 'column', n.nspname || '.' || c.relname || '.' || a.attname, x.grantee, x.privilege_type
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(a.attacl) x
    where n.nspname in ('public', 'strandcue_private')
  union all
  select 'function', n.nspname || '.' || f.proname || '(' || pg_get_function_identity_arguments(f.oid) || ')',
      x.grantee, x.privilege_type
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace
    cross join lateral aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) x
    where n.nspname in ('public', 'strandcue_private')
  union all
  select 'schema', n.nspname, x.grantee, x.privilege_type
    from pg_namespace n cross join lateral aclexplode(n.nspacl) x
    where n.nspname in ('public', 'strandcue_private')
),
named as (
  select kind, object, coalesce((select rolname::text from pg_roles where oid = grantee), 'PUBLIC') as role, privilege_type
    from grants
),
lines as (
  select kind || '|' || object || '|' || role || '|' || privilege_type as line
    from named
    where role in ('PUBLIC', 'anon', 'authenticated', 'service_role', 'strandcue_mutator')
  union all
  select 'owner|' || n.nspname || '.' || c.relname || '|' || pg_get_userbyid(c.relowner) || '|OWNS'
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'strandcue_private') and c.relkind in ('r', 'v')
  union all
  select 'owner|' || n.nspname || '.' || f.proname || '(' || pg_get_function_identity_arguments(f.oid) || ')|'
      || pg_get_userbyid(f.proowner) || '|OWNS'
    from pg_proc f join pg_namespace n on n.oid = f.pronamespace
    where n.nspname in ('public', 'strandcue_private')
  union all
  select 'rls|' || n.nspname || '.' || c.relname || '|' || c.relrowsecurity::text || '|' || c.relforcerowsecurity::text
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'strandcue_private') and c.relkind = 'r'
  union all
  select 'policy|' || schemaname || '.' || tablename || '|' || policyname || '|' || cmd || '|' || roles::text || '|'
      || coalesce(md5(regexp_replace(qual, '\s', '', 'g')), '-') || '|'
      || coalesce(md5(regexp_replace(with_check, '\s', '', 'g')), '-')
    from pg_policies where schemaname in ('public', 'strandcue_private')
  union all
  select 'trigger|' || n.nspname || '.' || c.relname || '|' || t.tgname || '|' || t.tgenabled::text
    from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
    where not t.tgisinternal and n.nspname in ('public', 'strandcue_private', 'auth')
  union all
  select 'role|' || rolname || '|' || rolbypassrls::text || '|' || rolsuper::text
    from pg_roles where rolname like 'strandcue%'
)
select line from lines order by line
