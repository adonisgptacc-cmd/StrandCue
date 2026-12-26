-- Generate supplemental SQL for a restore into a differently named database.
-- pg_dump preserves most ACLs, but omits privileges marked as initial and
-- database-level grants when the archive is replayed without --create.
select format(
  'select format(''ALTER DATABASE %%I OWNER TO %%I'', current_database(), %L) \gexec',
  pg_get_userbyid(datdba))
from pg_database where datname = current_database();

select 'select format(''REVOKE ALL ON DATABASE %I FROM PUBLIC'', current_database()) \gexec'
from pg_database where datname = current_database() and datacl is not null;

select format('SET ROLE %I; select format(''GRANT %s ON DATABASE %%I TO %%s%%s'', current_database(), %L, %L) \gexec',
  pg_get_userbyid(a.grantor), a.privilege_type,
  case when a.grantee = 0 then 'PUBLIC' else quote_ident(pg_get_userbyid(a.grantee)) end,
  case when a.is_grantable then ' WITH GRANT OPTION' else '' end)
from pg_database d cross join lateral aclexplode(d.datacl) a
where d.datname = current_database()
order by (a.grantor = d.datdba) desc, a.is_grantable desc, a.grantee, a.privilege_type;
select 'RESET ROLE;';

select format('REVOKE ALL ON SCHEMA %I FROM PUBLIC;', nspname)
from pg_namespace where left(nspname,3) <> 'pg_' and nspname <> 'information_schema' and nspacl is not null
order by nspname;

select format('SET ROLE %I; GRANT %s ON SCHEMA %I TO %s%s; RESET ROLE;',
  pg_get_userbyid(a.grantor), a.privilege_type, n.nspname,
  case when a.grantee = 0 then 'PUBLIC' else quote_ident(pg_get_userbyid(a.grantee)) end,
  case when a.is_grantable then ' WITH GRANT OPTION' else '' end)
from pg_namespace n cross join lateral aclexplode(n.nspacl) a
where left(n.nspname,3) <> 'pg_' and n.nspname <> 'information_schema'
order by n.nspname, (a.grantor = n.nspowner) desc, a.is_grantable desc, a.grantee, a.privilege_type;

-- Restore explicit owner-only ACLs whose effective rights equal the defaults.
select format('SET ROLE %I; GRANT %s ON %s %I.%I TO %I%s; RESET ROLE;',
  pg_get_userbyid(a.grantor), a.privilege_type,
  case when c.relkind = 'S' then 'SEQUENCE' else 'TABLE' end,
  n.nspname, c.relname, pg_get_userbyid(a.grantee),
  case when a.is_grantable then ' WITH GRANT OPTION' else '' end)
from pg_class c join pg_namespace n on c.relnamespace = n.oid
cross join lateral aclexplode(c.relacl) a
where left(n.nspname,3) <> 'pg_' and n.nspname <> 'information_schema'
  and c.relkind in ('r','p','v','m','S','f') and cardinality(c.relacl) = 1
  and a.grantor = c.relowner and a.grantee = c.relowner
order by n.nspname, c.relname, a.privilege_type;
