#!/usr/bin/env bash
# Run inside a disposable postgres:17 container with the repository at /repo.
set -euo pipefail

[[ -f /.dockerenv && -z "${DATABASE_URL:-}${PGHOST:-}${PGSERVICE:-}" ]]
scratch=$(mktemp -d)
chown postgres:postgres "$scratch"
trap 'gosu postgres pg_ctl -D "$scratch/data" -m immediate -w stop >/dev/null 2>&1 || true' EXIT
gosu postgres initdb -D "$scratch/data" -A trust --no-locale > /dev/null
gosu postgres pg_ctl -D "$scratch/data" -o "-h 127.0.0.1 -p 55479" -l "$scratch/postgres.log" -w start > /dev/null

source_url=postgresql://postgres@127.0.0.1:55479/rehearsal_source
target_url=postgresql://postgres@127.0.0.1:55479/rehearsal_target
alias_url='postgresql://postgres@localhost:55479/rehearsal_source?application_name=alias'
limited_url=postgresql://rehearsal_limited@127.0.0.1:55479/rehearsal_target
export DATABASE_URL="$source_url" SUPABASE_PROJECT_REF=synthetic-rehearsal
export BACKUP_DIR="$scratch/backups"
sed 's/\r$//' /repo/scripts/backup-restore.sh > "$scratch/backup-restore.sh"
cp /repo/scripts/backup-restore-{grants,fidelity}.sql "$scratch/"
for database in rehearsal_source rehearsal_target rehearsal_rollback rehearsal_routed rehearsal_drifted_source; do
    createdb -h 127.0.0.1 -p 55479 -U postgres "$database"
done

psql -X "$source_url" -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
create role rehearsal_limited login;
create role rehearsal_owner nologin;
create table public.profiles (id integer primary key);
insert into public.profiles values (1);
create table public.tombstone_probe (id integer primary key);
insert into public.tombstone_probe values (2);
create function public.deletion_reapply() returns void language sql as
$$ delete from public.tombstone_probe $$;
alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.tombstone_probe enable row level security;
alter table public.tombstone_probe force row level security;
create table public.consent_records (id integer primary key);
alter table public.consent_records enable row level security;
alter table public.consent_records force row level security;
alter table public.profiles owner to rehearsal_owner;
grant select on public.profiles to rehearsal_limited;
grant connect on database rehearsal_source to rehearsal_limited;
grant usage on schema public to rehearsal_limited;
create schema pgx_business authorization rehearsal_owner;
create table pgx_business.retained (id integer primary key);
alter table pgx_business.retained owner to rehearsal_owner;
insert into pgx_business.retained values (9);
grant usage on schema pgx_business to rehearsal_limited;
grant select on pgx_business.retained to rehearsal_limited;
SQL
psql -X "$target_url" -v ON_ERROR_STOP=1 \
    -c 'revoke execute on function pg_catalog.pg_control_system() from public' > /dev/null

run_rehearsal() {
    REHEARSAL_TARGET_DATABASE_URL="$1" bash "$scratch/backup-restore.sh" rehearse "${@:2}"
}

expect_rejection() {
    local target=$1 expected=$2
    if run_rehearsal "$target" > "$scratch/rehearsal.log" 2>&1; then
        echo "Expected refusal: $expected" >&2
        exit 1
    fi
    if ! grep -F "$expected" "$scratch/rehearsal.log" > /dev/null; then
        cat "$scratch/rehearsal.log" >&2
        exit 1
    fi
}

expect_rejection '' 'REHEARSAL_TARGET_DATABASE_URL is required'
expect_rejection "$source_url" 'source and target identify the same database'
expect_rejection "$alias_url" 'source and target identify the same database'
expect_rejection "$limited_url" 'Unable to verify rehearsal target database identity'
[[ ! -e "$BACKUP_DIR" ]]
echo 'PASS missing target, same URL, alias and unavailable identity refuse before backup'

run_rehearsal "$target_url" --dry-run > "$scratch/rehearsal.log" 2>&1
[[ ! -e "$BACKUP_DIR" ]]
echo 'PASS dry run writes neither database nor backup'

run_rehearsal "$target_url" > "$scratch/rehearsal.log" 2>&1 || { cat "$scratch/rehearsal.log"; exit 1; }
[[ "$(psql -XAt "$target_url" -c 'select id from public.profiles')" == 1 ]]
[[ "$(psql -XAt "$target_url" -c 'select count(*) from public.tombstone_probe')" == 0 ]]
[[ "$(psql -XAt "$source_url" -c 'select id from public.tombstone_probe')" == 2 ]]
[[ "$(psql -XAt "$target_url" -c "select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.profiles'::regclass")" == t ]]
[[ "$(psql -XAt "$target_url" -c "select pg_get_userbyid(relowner) from pg_class where oid = 'public.profiles'::regclass")" == rehearsal_owner ]]
[[ "$(psql -XAt "$target_url" -c "select has_table_privilege('rehearsal_limited','public.profiles','SELECT')")" == t ]]
[[ "$(psql -XAt "$target_url" -c 'select id from pgx_business.retained')" == 9 ]]
[[ "$(psql -XAt "$target_url" -c "select has_table_privilege('rehearsal_limited','pgx_business.retained','SELECT')")" == t ]]
database_acl_sql="select string_agg(a::text,',' order by a::text) from pg_database cross join lateral unnest(datacl) a where datname=current_database()"
[[ "$(psql -XAt "$target_url" -c "$database_acl_sql")" == "$(psql -XAt "$source_url" -c "$database_acl_sql")" ]]
echo 'PASS restore and tombstone replay on a separate database, with source data intact'

expect_rejection "$target_url" 'rehearsal target must be empty'
[[ "$(psql -XAt "$target_url" -c 'select id from public.profiles')" == 1 ]]
echo 'PASS populated target refused and preserved'

export REHEARSAL_TEST_PSQL="$(command -v psql)" REHEARSAL_TEST_SOURCE="$source_url"
mkdir "$scratch/bin"
cat > "$scratch/bin/psql" <<'BASH'
#!/usr/bin/env bash
for argument in "$@"; do
    if [[ "$argument" == --file=- ]]; then
        exec "$REHEARSAL_TEST_PSQL" "$@" --dbname="$REHEARSAL_TEST_SOURCE"
    fi
done
exec "$REHEARSAL_TEST_PSQL" "$@"
BASH
chmod +x "$scratch/bin/psql"
route_url=postgresql://postgres@127.0.0.1:55479/rehearsal_routed
PATH="$scratch/bin:$PATH" expect_rejection "$route_url" 'rehearsal target identity changed'
[[ "$(psql -XAt "$source_url" -c 'select id from public.tombstone_probe')" == 2 ]]
[[ "$(psql -XAt "$route_url" -c "select to_regclass('public.profiles') is null")" == t ]]
echo 'PASS changed destination rejected inside the restore session before replay'

drifted_url=postgresql://postgres@127.0.0.1:55479/rehearsal_drifted_source
export REHEARSAL_TEST_PG_DUMP="$(command -v pg_dump)" REHEARSAL_TEST_DRIFTED_SOURCE="$drifted_url"
mkdir "$scratch/drifted-source"
cat > "$scratch/drifted-source/pg_dump" <<'BASH'
#!/usr/bin/env bash
exec "$REHEARSAL_TEST_PG_DUMP" "$REHEARSAL_TEST_DRIFTED_SOURCE" "${@:2}"
BASH
chmod +x "$scratch/drifted-source/pg_dump"
PATH="$scratch/drifted-source:$PATH" expect_rejection "$drifted_url" 'pg_dump failed'
[[ "$(psql -XAt "$drifted_url" -c "select to_regclass('public.profiles') is null")" == t ]]
echo 'PASS archive made from the intended destination is refused before replay'

rollback_url=postgresql://postgres@127.0.0.1:55479/rehearsal_rollback
mkdir "$scratch/permission-drift"
export REHEARSAL_TEST_PG_RESTORE="$(command -v pg_restore)"
cat > "$scratch/permission-drift/pg_restore" <<'BASH'
#!/usr/bin/env bash
set -e
"$REHEARSAL_TEST_PG_RESTORE" "$@"
if [[ "$1" != --list ]]; then
    printf '%s\n' 'GRANT SELECT ON pgx_business.retained TO PUBLIC;'
fi
BASH
chmod +x "$scratch/permission-drift/pg_restore"
PATH="$scratch/permission-drift:$PATH" expect_rejection "$rollback_url" 'data, ownership or permission fidelity check failed'
[[ "$(psql -XAt "$rollback_url" -c "select to_regclass('public.profiles') is null")" == t ]]
echo 'PASS unexpected consumer grant causes full transactional rollback'

psql -X "$source_url" -v ON_ERROR_STOP=1 -c 'alter table public.profiles no force row level security' > /dev/null
expect_rejection "$rollback_url" 'rehearsal RLS validation failed'
[[ "$(psql -XAt "$rollback_url" -c "select to_regclass('public.profiles') is null")" == t ]]
echo 'PASS restore transaction rolls back when the RLS check fails'

psql -X "$source_url" -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
alter table public.profiles force row level security;
create or replace function public.deletion_reapply() returns void language plpgsql as
$$ begin raise exception 'synthetic replay failure'; end; $$;
SQL
expect_rejection "$rollback_url" 'synthetic replay failure'
[[ "$(psql -XAt "$rollback_url" -c "select to_regclass('public.profiles') is null")" == t ]]
[[ "$(psql -XAt "$source_url" -c 'select id from public.tombstone_probe')" == 2 ]]
echo 'PASS restore transaction rolls back when tombstone replay fails'

psql -X "$source_url" -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
create or replace function public.deletion_reapply() returns void language sql as
$$ delete from public.tombstone_probe $$;
alter table public.consent_records no force row level security;
SQL
expect_rejection "$rollback_url" 'rehearsal RLS validation failed'
[[ "$(psql -XAt "$rollback_url" -c "select to_regclass('public.profiles') is null")" == t ]]
echo 'PASS restore transaction rolls back when a non-core application table loses RLS'
psql -X "$source_url" -v ON_ERROR_STOP=1 -c 'alter table public.consent_records force row level security' > /dev/null

mkdir "$scratch/broken-converter"
export REHEARSAL_TEST_PG_RESTORE="$(command -v pg_restore)"
cat > "$scratch/broken-converter/pg_restore" <<'BASH'
#!/usr/bin/env bash
if [[ "$1" == --list ]]; then
    exec "$REHEARSAL_TEST_PG_RESTORE" "$@"
fi
cat >/dev/null
printf '%s\n' 'create table public.partial_archive (id integer);'
exit 42
BASH
chmod +x "$scratch/broken-converter/pg_restore"
PATH="$scratch/broken-converter:$PATH" expect_rejection "$rollback_url" 'Rehearsal restore failed'
[[ "$(psql -XAt "$rollback_url" -c "select to_regclass('public.partial_archive') is null")" == t ]]
echo 'PASS partial archive conversion leaves no committed changes'

# restore-empty: replay an existing bundle without taking a new backup.
export BACKUP_DIR="$scratch/existing"
bash "$scratch/backup-restore.sh" backup > "$scratch/backup.log" 2>&1 || { cat "$scratch/backup.log"; exit 1; }
archive=$(ls "$BACKUP_DIR"/*.dump.gz)
# The source moves on after the backup; a restore must reproduce the archive.
psql -X "$source_url" -v ON_ERROR_STOP=1 -c 'insert into public.profiles values (3)' > /dev/null
bundle_before=$(cd "$BACKUP_DIR" && sha256sum -- * && ls -A)
empty_url=postgresql://postgres@127.0.0.1:55479/restore_empty
createdb -h 127.0.0.1 -p 55479 -U postgres -T template0 restore_empty

run_restore_empty() {
    REHEARSAL_TARGET_DATABASE_URL="$1" bash "$scratch/backup-restore.sh" restore-empty --backup-file "${2-$archive}" "${@:3}"
}
assert_untouched() {
    [[ "$(psql -XAt "$empty_url" -c "select to_regclass('public.profiles') is null")" == t ]]
}
expect_refusal() {
    local expected=$1
    shift
    if run_restore_empty "$@" > "$scratch/restore.log" 2>&1; then
        echo "Expected refusal: $expected" >&2
        exit 1
    fi
    if ! grep -F "$expected" "$scratch/restore.log" > /dev/null; then
        cat "$scratch/restore.log" >&2
        exit 1
    fi
}

expect_refusal 'Backup file required' "$empty_url" ''
expect_refusal 'Backup file not found' "$empty_url" "$scratch/absent.dump.gz"
for suffix in .grants.sql .fidelity .roles.sql .sha256; do
    mv "$archive$suffix" "$scratch/held"
    expect_refusal "missing $suffix" "$empty_url"
    mv "$scratch/held" "$archive$suffix"
done
cp "$archive.grants.sql" "$scratch/held"
echo 'grant select on public.profiles to public;' >> "$archive.grants.sql"
expect_refusal 'Backup checksum failed' "$empty_url"
cat "$scratch/held" > "$archive.grants.sql"
assert_untouched
echo 'PASS restore-empty refuses a missing, incomplete or altered bundle'

expect_refusal 'REHEARSAL_TARGET_DATABASE_URL is required' ''
expect_refusal 'source and target identify the same database' "$source_url"
expect_refusal 'source and target identify the same database' "$alias_url"
expect_refusal 'Unable to verify rehearsal target database identity' "$limited_url"
DATABASE_URL=postgresql://postgres@127.0.0.1:55479/no_such_database \
    expect_refusal 'Unable to verify rehearsal source database identity' "$empty_url"
expect_refusal 'The rehearsal target must be empty' "$target_url"
[[ "$(psql -XAt "$source_url" -c 'select count(*) from public.profiles')" == 2 ]]
assert_untouched
echo 'PASS restore-empty refuses the source, an unverifiable database and a populated target'

# A second cluster: same database name as the archived source, different identity.
gosu postgres initdb -D "$scratch/other" -A trust --no-locale > /dev/null
gosu postgres pg_ctl -D "$scratch/other" -o "-h 127.0.0.1 -p 55480" -l "$scratch/other.log" -w start > /dev/null
createdb -h 127.0.0.1 -p 55480 -U postgres -T template0 rehearsal_source
namesake_url=postgresql://postgres@127.0.0.1:55480/rehearsal_source
expect_refusal 'The rehearsal target matches the archived source database name' "$namesake_url"
expect_refusal 'The rehearsal target matches the archived source database name' "$namesake_url" "$archive" --dry-run

# Fake the preflight answers: the restore session must refuse on its own.
mkdir "$scratch/blind-preflight"
cat > "$scratch/blind-preflight/psql" <<'BASH'
#!/usr/bin/env bash
for argument in "$@"; do
    case $argument in
        'select pg_catalog.current_database()') echo unrelated; exit 0 ;;
        'select not exists ('*) echo t; exit 0 ;;
    esac
done
exec "$REHEARSAL_TEST_PSQL" "$@"
BASH
chmod +x "$scratch/blind-preflight/psql"
PATH="$scratch/blind-preflight:$PATH" expect_refusal 'ERROR:  rehearsal target matches the archived source database name' "$namesake_url"
PATH="$scratch/blind-preflight:$PATH" expect_refusal 'ERROR:  rehearsal target must be empty' "$target_url"
[[ "$(psql -XAt "$target_url" -c 'select id from public.profiles')" == 1 ]]
gosu postgres pg_ctl -D "$scratch/other" -m immediate -w stop > /dev/null
echo 'PASS restore-empty refuses a database named like the archived source, before and inside the restore session'

run_restore_empty "$empty_url" "$archive" --dry-run > "$scratch/restore.log" 2>&1 || { cat "$scratch/restore.log"; exit 1; }
assert_untouched
echo 'PASS restore-empty dry run writes no database'

PATH="$scratch/bin:$PATH" expect_refusal 'rehearsal target identity changed' "$empty_url"
PATH="$scratch/permission-drift:$PATH" expect_refusal 'data, ownership or permission fidelity check failed' "$empty_url"
PATH="$scratch/broken-converter:$PATH" expect_refusal 'Restore into the empty target failed' "$empty_url"
assert_untouched
[[ "$(psql -XAt "$empty_url" -c "select to_regclass('public.partial_archive') is null")" == t ]]
echo 'PASS restore-empty rolls back rerouting, permission drift and partial conversion'

run_restore_empty "$empty_url" > "$scratch/restore.log" 2>&1 || { cat "$scratch/restore.log"; exit 1; }
[[ "$(psql -XAt "$empty_url" -c "select string_agg(id::text, ',' order by id) from public.profiles")" == 1 ]]
[[ "$(psql -XAt "$empty_url" -c 'select count(*) from public.tombstone_probe')" == 0 ]]
[[ "$(psql -XAt "$empty_url" -c "select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.profiles'::regclass")" == t ]]
[[ "$(psql -XAt "$empty_url" -c "select pg_get_userbyid(relowner) from pg_class where oid = 'public.profiles'::regclass")" == rehearsal_owner ]]
[[ "$(psql -XAt "$empty_url" -c "select has_table_privilege('rehearsal_limited','public.profiles','SELECT')")" == t ]]
[[ "$(psql -XAt "$source_url" -c 'select count(*) from public.profiles')" == 2 ]]
[[ "$(cd "$BACKUP_DIR" && sha256sum -- * && ls -A)" == "$bundle_before" ]]
echo 'PASS restore-empty restores the existing archive, leaving source and bundle unchanged'

# An archive whose source had drifted RLS must not commit.
psql -X "$source_url" -v ON_ERROR_STOP=1 -c 'alter table public.consent_records no force row level security' > /dev/null
export BACKUP_DIR="$scratch/unprotected"
bash "$scratch/backup-restore.sh" backup > "$scratch/backup.log" 2>&1 || { cat "$scratch/backup.log"; exit 1; }
unprotected_url=postgresql://postgres@127.0.0.1:55479/restore_unprotected
createdb -h 127.0.0.1 -p 55479 -U postgres -T template0 restore_unprotected
archive=$(ls "$BACKUP_DIR"/*.dump.gz)
expect_refusal 'rehearsal RLS validation failed' "$unprotected_url"
[[ "$(psql -XAt "$unprotected_url" -c "select to_regclass('public.profiles') is null")" == t ]]
echo 'PASS restore-empty rolls back an archive that fails the RLS check'
