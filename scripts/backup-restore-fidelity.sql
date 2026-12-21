-- One deterministic digest of the database's inventory, ownership, ACLs,
-- roles, RLS policies, sequence state and table contents. No row data is emitted.
-- The database name is intentionally excluded because recovery uses a new name.
with namespaces as (
  select * from pg_namespace where left(nspname,3) <> 'pg_' and nspname <> 'information_schema'
), relations as (
  select c.*, n.nspname from pg_class c join namespaces n on c.relnamespace=n.oid
  where c.relkind in ('r','p','v','m','S','f')
), entries as (
  select jsonb_build_array('schema',nspname,pg_get_userbyid(nspowner),
    (select jsonb_agg(a::text order by a::text) from unnest(nspacl) a)) entry from namespaces
  union all
  select jsonb_build_array('relation',nspname,relname,relkind,pg_get_userbyid(relowner),relrowsecurity,relforcerowsecurity,
    (select jsonb_agg(a::text order by a::text) from unnest(relacl) a)) from relations
  union all
  select jsonb_build_array('function',n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),
    pg_get_userbyid(p.proowner),p.prosecdef,p.proconfig,
    (select jsonb_agg(a::text order by a::text) from unnest(p.proacl) a))
    from pg_proc p join namespaces n on p.pronamespace=n.oid
  union all
  select jsonb_build_array('policy',schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check)
    from pg_policies where left(schemaname,3) <> 'pg_' and schemaname <> 'information_schema'
  union all
  select jsonb_build_array('column',c.nspname,c.relname,a.attname,
    (select jsonb_agg(v::text order by v::text) from unnest(a.attacl) v))
    from pg_attribute a join relations c on a.attrelid=c.oid where a.attnum>0 and not a.attisdropped
  union all
  select jsonb_build_array('default-acl',pg_get_userbyid(d.defaclrole),n.nspname,d.defaclobjtype,
    (select jsonb_agg(a::text order by a::text) from unnest(d.defaclacl) a))
    from pg_default_acl d left join pg_namespace n on d.defaclnamespace=n.oid
  union all
  select jsonb_build_array('role',rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,
    rolreplication,rolbypassrls,rolconnlimit,rolvaliduntil::text,rolconfig)
    from pg_roles where left(rolname,3) <> 'pg_'
  union all
  select jsonb_build_array('membership',pg_get_userbyid(roleid),pg_get_userbyid(member),pg_get_userbyid(grantor),
    admin_option,inherit_option,set_option) from pg_auth_members
  union all
  select jsonb_build_array('extension',extname,extversion,pg_get_userbyid(extowner),nspname)
    from pg_extension join pg_namespace on pg_namespace.oid=extnamespace
  union all
  select jsonb_build_array('type',n.nspname,t.typname,t.typtype,pg_get_userbyid(t.typowner),
    (select jsonb_agg(a::text order by a::text) from unnest(t.typacl) a))
    from pg_type t join namespaces n on t.typnamespace=n.oid
  union all
  select jsonb_build_array('language',lanname,pg_get_userbyid(lanowner),
    (select jsonb_agg(a::text order by a::text) from unnest(lanacl) a)) from pg_language
  union all
  select jsonb_build_array('publication',pubname,pg_get_userbyid(pubowner),puballtables,
    pubinsert,pubupdate,pubdelete,pubtruncate,pubviaroot) from pg_publication
  union all
  select jsonb_build_array('foreign-wrapper',fdwname,pg_get_userbyid(fdwowner),
    (select jsonb_agg(a::text order by a::text) from unnest(fdwacl) a)) from pg_foreign_data_wrapper
  union all
  select jsonb_build_array('foreign-server',srvname,pg_get_userbyid(srvowner),
    (select jsonb_agg(a::text order by a::text) from unnest(srvacl) a)) from pg_foreign_server
  union all
  select jsonb_build_array('large-object',oid,pg_get_userbyid(lomowner),md5(lo_get(oid)),
    (select jsonb_agg(a::text order by a::text) from unnest(lomacl) a)) from pg_largeobject_metadata
  union all
  select jsonb_build_array('database',pg_get_userbyid(datdba),
    (select jsonb_agg(a::text order by a::text) from unnest(datacl) a))
    from pg_database where datname=current_database()
  union all
  select jsonb_build_array('data',nspname,relname,
    query_to_xml(format(
      'select count(*) n, coalesce(md5(string_agg(md5(to_jsonb(t)::text),'''' order by md5(to_jsonb(t)::text))),''empty'') digest from only %I.%I t',
      nspname,relname),false,true,'')::text) from relations where relkind='r'
  union all
  select jsonb_build_array('sequence',nspname,relname,
    query_to_xml(format('select last_value,is_called from %I.%I',nspname,relname),false,true,'')::text)
    from relations where relkind='S'
)
select md5(string_agg(entry::text,E'\n' order by entry::text)) as fidelity_digest from entries
