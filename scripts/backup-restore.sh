#!/usr/bin/env bash
# StrandCue Backup & Restore Rehearsal Script
# Usage: ./scripts/backup-restore.sh [backup|restore|verify] [options]

set -euo pipefail

# Configuration
SUPABASE_PROJECT_REF="${SUPABASE_PROJECT_REF:-}"
SUPABASE_ACCESS_TOKEN="${SUPABASE_ACCESS_TOKEN:-}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
TIMESTAMP=$(date -u +"%Y%m%d-%H%M%S")
BACKUP_NAME="strandcue-backup-${TIMESTAMP}"
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log() { echo -e "${GREEN}[$(date -u +'%Y-%m-%d %H:%M:%S')]${NC} $*"; }
warn() { echo -e "${YELLOW}[$(date -u +'%Y-%m-%d %H:%M:%S')] WARNING:${NC} $*"; }
error() { echo -e "${RED}[$(date -u +'%Y-%m-%d %H:%M:%S')] ERROR:${NC} $*"; exit 1; }

usage() {
    cat <<EOF
Usage: $0 [command] [options]

Commands:
  backup       Create full database backup
  restore      Restore from backup file
  verify       Verify backup integrity
  cleanup      Remove backups older than retention period
  rehearse     Back up and restore to a separate, empty rehearsal database
  restore-empty  Restore an existing bundle into a separate, empty database

Options:
  --project-ref STR     Supabase project reference (required)
  --access-token STR    Supabase access token (required)
  --backup-dir DIR      Backup directory (default: ./backups)
  --retention-days N    Retention period in days (default: 7)
  --backup-file FILE    Specific backup file for restore/verify
  --dry-run             Show what would be done without executing
  -h, --help            Show this help

Environment Variables:
  SUPABASE_PROJECT_REF  Supabase project reference
  SUPABASE_ACCESS_TOKEN Supabase personal access token
  DATABASE_URL          Direct source connection string for backup or rehearsal
  REHEARSAL_TARGET_DATABASE_URL  Direct connection to an empty rehearsal database (required for rehearse and restore-empty)
  BACKUP_DIR            Backup directory path
  RETENTION_DAYS        Retention period in days

Examples:
  $0 backup --project-ref abc123 --access-token token123
  $0 restore --backup-file ./backups/strandcue-backup-20260919-120000.sql.gz
  $0 rehearse --project-ref abc123  # Set source and target URLs in the environment
  $0 restore-empty --project-ref abc123 --backup-file ./backups/strandcue-backup-20260919-120000.dump.gz
  $0 cleanup
EOF
    exit 0
}

check_prereqs() {
    # Windows Git Bash: add scoop postgresql to PATH if present
    for cand in "$HOME/scoop/apps/postgresql/current/bin" "/c/Users/ABADO/scoop/apps/postgresql/current/bin"; do
        if [[ -d "$cand" ]]; then
            export PATH="$cand:$PATH"
            break
        fi
    done
    command -v pg_dump >/dev/null 2>&1 || error "pg_dump not found. Install postgresql-client."
    command -v pg_dumpall >/dev/null 2>&1 || error "pg_dumpall not found. Install postgresql-client."
    command -v pg_restore >/dev/null 2>&1 || error "pg_restore not found. Install postgresql-client."
    command -v psql >/dev/null 2>&1 || error "psql not found. Install postgresql-client."
    command -v gzip >/dev/null 2>&1 || error "gzip not found."
    command -v supabase >/dev/null 2>&1 || warn "supabase CLI not found. Install with: npm i -g supabase"
}

# Beta recovery targets (product authority): RPO <= 1 hour (3600s), RTO <= 4 hours (14400s).
RPO_SLA_SECONDS=3600
RTO_SLA_SECONDS=14400

db_url_for() {
    local project_ref="${1:-$SUPABASE_PROJECT_REF}"
    local access_token="${2:-$SUPABASE_ACCESS_TOKEN}"
    # Direct connection string wins when provided (pooler URI with
    # URL-encoded password). Avoids dependence on `supabase db url`,
    # which is absent from current CLI versions.
    if [[ -n "${DATABASE_URL:-}" ]]; then
        echo "$DATABASE_URL"
        return 0
    fi
    [[ -z "$project_ref" ]] && error "Project ref required (--project-ref or SUPABASE_PROJECT_REF)"
    [[ -z "$access_token" ]] && error "Access token required (--access-token or SUPABASE_ACCESS_TOKEN)"
    supabase db url --project-ref "$project_ref" --token "$access_token" 2>/dev/null || \
        error "Failed to get database URL from Supabase"
}

backup() (
    local project_ref="${1:-$SUPABASE_PROJECT_REF}"
    local access_token="${2:-$SUPABASE_ACCESS_TOKEN}"
    local output_file="${BACKUP_DIR}/${BACKUP_NAME}.dump.gz"

    [[ -z "$project_ref" ]] && error "Project ref required (--project-ref or SUPABASE_PROJECT_REF)"
    { [[ -n "${DATABASE_URL:-}" ]] || [[ -n "$access_token" ]]; } || error "Access token required (--access-token or SUPABASE_ACCESS_TOKEN)"

    umask 077
    mkdir -p "$BACKUP_DIR"
    log "Starting backup for project: $project_ref"
    log "Output: $output_file"

    if [[ "${DRY_RUN:-false}" == "true" ]]; then
        log "DRY RUN: Would run pg_dump for project $project_ref to $output_file"
        return 0
    fi

    # Get database connection string (DATABASE_URL wins; else Supabase CLI)
    local db_url
    db_url=$(db_url_for "$project_ref" "$access_token") || \
        error "Failed to get database URL from Supabase"

    log "Dumping database with original ownership and ACLs..."
    local dump_file="${BACKUP_DIR}/${BACKUP_NAME}.dump" snapshot
    output_file="${dump_file}.gz"
    [[ ! -e "$output_file" && ! -e "$dump_file" ]] || error "Backup output already exists"

    # Keep the exported snapshot open across the archive and database manifests.
    # Closing the coprocess on every exit also releases the source transaction.
    coproc SOURCE_SNAPSHOT { psql -XAtq --set=ON_ERROR_STOP=1 --dbname="$db_url"; }
    local snapshot_pid=$SOURCE_SNAPSHOT_PID
    local snapshot_in snapshot_out
    exec {snapshot_in}>&"${SOURCE_SNAPSHOT[1]}"
    exec {snapshot_out}<&"${SOURCE_SNAPSHOT[0]}"
    trap 'printf "\q\n" >&"$snapshot_in" 2>/dev/null || true; wait "$snapshot_pid" 2>/dev/null || true' EXIT
    printf '%s\n' 'begin isolation level repeatable read read only;' 'select pg_export_snapshot();' >&"$snapshot_in"
    IFS= read -r -t 30 snapshot <&"$snapshot_out" || error "Unable to export source snapshot"
    [[ "$snapshot" =~ ^[a-fA-F0-9-]+$ ]] || error "Invalid source snapshot"

    pg_dump "$db_url" --snapshot="$snapshot" --format=custom --compress=6 --file="$dump_file" || error "pg_dump failed"
    gzip -f "$dump_file"
    local snapshot_sql="begin isolation level repeatable read read only; set transaction snapshot '$snapshot'; set local search_path=pg_catalog; set local row_security=off; set local timezone='UTC'; set local datestyle='ISO, YMD';"
    psql -XAtq --set=ON_ERROR_STOP=1 --dbname="$db_url" -c "$snapshot_sql" \
        -f "$SCRIPT_DIR/backup-restore-grants.sql" -c 'commit' > "${output_file}.grants.sql" || error "Permission capture failed"
    psql -XAtq --set=ON_ERROR_STOP=1 --dbname="$db_url" -c "$snapshot_sql" \
        -f "$SCRIPT_DIR/backup-restore-fidelity.sql" -c 'commit' > "${output_file}.fidelity" || error "Fidelity capture failed"
    [[ "$(cat "${output_file}.fidelity")" =~ ^[a-f0-9]{32}$ ]] || error "Invalid fidelity manifest"
    pg_dumpall --dbname="$db_url" --roles-only --no-role-passwords > "${output_file}.roles.sql" || error "Role inventory capture failed"

    bundle_checksums "$output_file" > "${output_file}.sha256"
    log "Backup, permission manifest and role inventory completed: $output_file"
    log "Checksum saved: ${output_file}.sha256"
    log "Backup size: $(du -h "$output_file" | cut -f1)"
)

bundle_checksums() (
    local backup_file=$1 filename
    cd -- "$(dirname -- "$backup_file")" || return 1
    filename=$(basename -- "$backup_file")
    sha256sum -- "$filename" "${filename}.grants.sql" "${filename}.fidelity" "${filename}.roles.sql"
)

verify_bundle() {
    local backup_file=$1
    local suffix
    for suffix in '' .grants.sql .fidelity .roles.sql .sha256; do
        [[ -f "${backup_file}${suffix}" ]] || error "Incomplete permission-preserving backup bundle: missing $suffix"
    done
    bundle_checksums "$backup_file" | cmp -s - "${backup_file}.sha256" || error "Backup checksum failed"
    log "Backup bundle checksums verified"
    [[ "$(cat "${backup_file}.fidelity")" =~ ^[a-f0-9]{32}$ ]] || error "Invalid fidelity manifest"
}

# Called inside the same restore session and transaction as the archive replay.
# Refuse an incomplete or privilege-drifted recovery before it commits.
replay_permissions_and_validate() {
    local backup_file=$1
    cat "${backup_file}.grants.sql" || return 1
    printf '%s\n' "SET LOCAL search_path = pg_catalog; SET LOCAL row_security=off; SET LOCAL timezone='UTC'; SET LOCAL datestyle='ISO, YMD';"
    cat "$SCRIPT_DIR/backup-restore-fidelity.sql" || return 1
    cat <<'SQL'

\gset
select :'fidelity_digest' = :'expected_fidelity' as matching_fidelity \gset
\if :matching_fidelity
\else
do $$ begin raise exception 'rehearsal data, ownership or permission fidelity check failed'; end $$;
\endif
SQL
}

finish_recovery() {
    cat <<SQL
select public.deletion_reapply();
select ($rls_unprotected_sql) = 0 as protected_tables \gset
\if :protected_tables
\else
do \$\$ begin raise exception 'rehearsal RLS validation failed'; end \$\$;
\endif
commit;
SQL
}

restore() {
    local backup_file="${BACKUP_FILE:-}"
    local project_ref="${1:-$SUPABASE_PROJECT_REF}"
    local access_token="${2:-$SUPABASE_ACCESS_TOKEN}"

    [[ -z "$backup_file" ]] && error "Backup file required (--backup-file)"
    [[ -f "$backup_file" ]] || error "Backup file not found: $backup_file"
    [[ -z "$project_ref" ]] && error "Project ref required"
    { [[ -n "${DATABASE_URL:-}" ]] || [[ -n "$access_token" ]]; } || error "Access token required"

    log "Starting restore from: $backup_file"
    log "Target project: $project_ref"

    if [[ "${DRY_RUN:-false}" == "true" ]]; then
        log "DRY RUN: Would restore $backup_file to project $project_ref"
        return 0
    fi

    verify_bundle "$backup_file"
    local db_url
    db_url=$(db_url_for "$project_ref" "$access_token") || error "Failed to get database URL from Supabase"

    log "Restoring database and validating original permissions..."
    {
        printf '%s\n' 'begin;'
        gunzip -c "$backup_file" | pg_restore --clean --if-exists --file=- || exit 1
        replay_permissions_and_validate "$backup_file" || exit 1
        finish_recovery
    } | psql -Xq --set=ON_ERROR_STOP=1 --set="expected_fidelity=$(cat "${backup_file}.fidelity")" --dbname="$db_url" --file=- || error "Restore failed"

    log "Restore completed successfully"
}

verify() {
    local backup_file="${BACKUP_FILE:-}"

    [[ -z "$backup_file" ]] && error "Backup file required (--backup-file)"
    [[ -f "$backup_file" ]] || error "Backup file not found: $backup_file"

    log "Verifying backup: $backup_file"

    verify_bundle "$backup_file"
    archive_database_name "$backup_file" >/dev/null || error "Backup archive cannot be read"
    log "Archive and permission bundle verified. Use rehearse to exercise recovery on an explicit separate target."

    log "Verification complete"
}

cleanup() {
    # A malformed RETENTION_DAYS (empty, non-numeric, or negative) would make
    # find fail silently -- its stderr is suppressed above -- so zero files
    # match and the script would log "Deleted 0 backup(s)" and exit 0,
    # falsely reporting successful cleanup. Fail loudly instead.
    case "$RETENTION_DAYS" in
        ''|*[!0-9]*)
            error "RETENTION_DAYS must be a non-negative integer, got: $RETENTION_DAYS"
            ;;
    esac

    log "Cleaning up backups older than $RETENTION_DAYS days..."

    local deleted=0
    while IFS= read -r -d '' file; do
        log "Deleting old backup: $file"
        rm -f "$file" "${file}.sha256" "${file}.grants.sql" "${file}.fidelity" "${file}.roles.sql"
        ((deleted += 1))
    done < <(find "$BACKUP_DIR" -name 'strandcue-backup-*.dump.gz' -mtime +$RETENTION_DAYS -print0 2>/dev/null)

    log "Cleanup complete. Deleted $deleted backup(s)."
}

reapply_tombstones() {
    local project_ref="${1:-$SUPABASE_PROJECT_REF}"
    local access_token="${2:-$SUPABASE_ACCESS_TOKEN}"

    log "Reapplying deletion tombstones (restore survival)..."
    if [[ "${DRY_RUN:-false}" == "true" ]]; then
        log "DRY RUN: Would run select public.deletion_reapply() on project $project_ref"
        return 0
    fi
    local db_url
    db_url=$(db_url_for "$project_ref" "$access_token")
    psql "$db_url" -tAX -c "select public.deletion_reapply()" || \
        error "Tombstone reapplication failed - do not reopen service"
    log "Tombstone reapplication complete"
}

validate_rls() {
    local project_ref="${1:-$SUPABASE_PROJECT_REF}"
    local access_token="${2:-$SUPABASE_ACCESS_TOKEN}"

    log "Re-validating row level security before reopening..."
    if [[ "${DRY_RUN:-false}" == "true" ]]; then
        log "DRY RUN: Would count unprotected tables on project $project_ref"
        return 0
    fi
    local db_url unprotected
    db_url=$(db_url_for "$project_ref" "$access_token")
    unprotected=$(psql "$db_url" -tAX -c "$rls_unprotected_sql") || \
        error "RLS validation query failed - do not reopen service"
    [[ "$unprotected" == "0" ]] || error "RLS validation FAILED: $unprotected tables unprotected - do not reopen service"
    log "RLS validation passed"
}

# Universal application-table RLS invariant, mirroring tests/database/hardening.test.ts:
# every table in public and strandcue_private (pg_% excluded) must have RLS enabled and
# forced. The fidelity digest only compares source against target; this absolute gate also
# refuses a restore whose SOURCE already drifted, which a source-matched digest cannot see.
rls_unprotected_sql="select count(*) from pg_catalog.pg_tables t join pg_catalog.pg_class c on c.relname = t.tablename join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = t.schemaname where t.schemaname in ('public', 'strandcue_private') and t.tablename not like 'pg_%' and (not c.relrowsecurity or not c.relforcerowsecurity)"

database_identity_sql="select system_identifier::text || ':' || oid::text as identity
from pg_catalog.pg_control_system(), pg_catalog.pg_database
where datname = pg_catalog.current_database()"

rehearsal_target_empty_sql="select not exists (
    select 1 from pg_catalog.pg_namespace
    where nspname not in ('pg_catalog', 'information_schema', 'public')
      and nspname !~ '^pg_(toast|temp)(_|$)'
) and not exists (
    select 1 from pg_catalog.pg_class where relnamespace = 'public'::regnamespace
) and not exists (
    select 1 from pg_catalog.pg_proc where pronamespace = 'public'::regnamespace
) and not exists (
    select 1 from pg_catalog.pg_type where typnamespace = 'public'::regnamespace
) and not exists (
    select 1 from pg_catalog.pg_extension where extname <> 'plpgsql'
)"

database_identity() {
    local identity
    identity=$(psql -XAt --set=ON_ERROR_STOP=1 --dbname="$1" -c "$database_identity_sql" 2>/dev/null) || return 1
    [[ "$identity" =~ ^[0-9]+:[0-9]+$ ]] || return 1
    printf '%s\n' "$identity"
}

archive_database_name() {
    # Drain the rest of the archive after listing its header and table of contents.
    # This preserves gunzip's exit status for large archives as well as small ones.
    local toc database_name
    toc=$(gunzip -c "$1" | {
        LC_ALL=C pg_restore --list || exit 1
        cat >/dev/null
    }) || return 1
    database_name=$(printf '%s\n' "$toc" | sed -nE 's/\r$//; s/^;[[:blank:]]+dbname: (.*)$/\1/p')
    [[ "$database_name" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$ ]] || return 1
    printf '%s\n' "$database_name"
}

replay_rehearsal() {
    local target_url=$1 target_identity=$2 source_identity=$3 backup_file=$4 archive_database=$5

    # The same connection checks identity and performs every write. If archive
    # conversion fails, never send COMMIT. EOF then rolls back the transaction.
    {
        cat <<SQL
begin;
set local search_path = pg_catalog;
select identity = :'target_identity' and identity <> :'source_identity' as correct_target
from ($database_identity_sql) as connected_database \gset
\if :correct_target
\else
do \$\$ begin raise exception 'rehearsal target identity changed'; end \$\$;
\endif
select pg_catalog.current_database() <> :'archive_database' as distinct_archive_source \gset
\if :distinct_archive_source
\else
do \$\$ begin raise exception 'rehearsal target matches the archived source database name'; end \$\$;
\endif
select pg_catalog.pg_advisory_xact_lock(184427001, 720061);
$rehearsal_target_empty_sql as empty_target \gset
\if :empty_target
\else
do \$\$ begin raise exception 'rehearsal target must be empty'; end \$\$;
\endif
SQL
        if gunzip -c "$backup_file" | pg_restore --file=-; then
            replay_permissions_and_validate "$backup_file" || return 1
            finish_recovery
        else
            return 1
        fi
    } | psql -Xq --set=ON_ERROR_STOP=1 --set="target_identity=$target_identity" \
        --set="source_identity=$source_identity" --set="archive_database=$archive_database" \
        --set="expected_fidelity=$(cat "${backup_file}.fidelity")" \
        --dbname="$target_url" --file=-
}

# Refuse unless both databases can be identified, differ, and the target is empty.
# Sets the caller's source_identity and target_identity. replay_rehearsal repeats
# these checks inside the restore session.
verify_empty_target() {
    local source_url=$1 target_url=$2 target_empty
    source_identity=$(database_identity "$source_url") || error "Unable to verify rehearsal source database identity"
    target_identity=$(database_identity "$target_url") || error "Unable to verify rehearsal target database identity"
    [[ "$source_identity" != "$target_identity" ]] || error "Rehearsal source and target identify the same database"
    target_empty=$(psql -XAt --set=ON_ERROR_STOP=1 --dbname="$target_url" -c "$rehearsal_target_empty_sql" 2>/dev/null) || \
        error "Unable to inspect rehearsal target"
    [[ "$target_empty" == t ]] || error "The rehearsal target must be empty"
}

# Restore a bundle taken earlier. Unlike rehearse it takes no backup, and unlike
# restore it refuses a target that fails the emptiness check.
restore_empty() (
    local project_ref="${1:-$SUPABASE_PROJECT_REF}"
    local access_token="${2:-$SUPABASE_ACCESS_TOKEN}"
    local target_url="${REHEARSAL_TARGET_DATABASE_URL:-}"
    local backup_file="${BACKUP_FILE:-}"

    [[ -n "$backup_file" ]] || error "Backup file required (--backup-file)"
    [[ -f "$backup_file" ]] || error "Backup file not found: $backup_file"
    [[ -n "$target_url" ]] || error "REHEARSAL_TARGET_DATABASE_URL is required"
    [[ -z "$project_ref" ]] && error "Project ref required"
    { [[ -n "${DATABASE_URL:-}" ]] || [[ -n "$access_token" ]]; } || error "Access token required"

    local source_url source_identity target_identity archive_database target_database restore_started elapsed
    verify_bundle "$backup_file"
    archive_database=$(archive_database_name "$backup_file") || error "Unable to verify the source database name in the backup archive"
    source_url=$(db_url_for "$project_ref" "$access_token") || error "Failed to get source database URL"
    verify_empty_target "$source_url" "$target_url"
    target_database=$(psql -XAt --set=ON_ERROR_STOP=1 --dbname="$target_url" -c 'select pg_catalog.current_database()' 2>/dev/null) || \
        error "Unable to inspect rehearsal target"
    [[ "$target_database" != "$archive_database" ]] || error "The rehearsal target matches the archived source database name"
    if [[ "${DRY_RUN:-false}" == "true" ]]; then
        log "DRY RUN: Verified the bundle and a separate, empty target. Nothing restored."
        return 0
    fi

    restore_started=$(date +%s)
    log "Restoring $backup_file into the verified empty target, then reapplying tombstones and checking RLS"
    replay_rehearsal "$target_url" "$target_identity" "$source_identity" "$backup_file" "$archive_database" || error "Restore into the empty target failed"
    elapsed=$(($(date +%s) - restore_started))
    log "Restore, data and permission fidelity, tombstone replay and RLS check completed in ${elapsed}s"
)

rehearse() (
    local project_ref="${1:-$SUPABASE_PROJECT_REF}"
    local access_token="${2:-$SUPABASE_ACCESS_TOKEN}"
    local target_url="${REHEARSAL_TARGET_DATABASE_URL:-}"

    [[ -n "$target_url" ]] || error "REHEARSAL_TARGET_DATABASE_URL is required"
    [[ -z "$project_ref" ]] && error "Project ref required"
    { [[ -n "${DATABASE_URL:-}" ]] || [[ -n "$access_token" ]]; } || error "Access token required"

    local source_url source_identity target_identity backup_file archive_database restore_started elapsed
    source_url=$(db_url_for "$project_ref" "$access_token") || error "Failed to get source database URL"
    verify_empty_target "$source_url" "$target_url"
    if [[ "${DRY_RUN:-false}" == "true" ]]; then
        log "DRY RUN: Verified separate, empty rehearsal target. No backup or restore written."
        return 0
    fi

    umask 077
    mkdir -p "$BACKUP_DIR"
    BACKUP_DIR=$(mktemp -d "$BACKUP_DIR/rehearsal.XXXXXXXX") || error "Unable to create private rehearsal directory"
    log "Verified separate, empty rehearsal target"
    DATABASE_URL="$source_url" backup "$project_ref" "$access_token"
    backup_file="${BACKUP_DIR}/${BACKUP_NAME}.dump.gz"
    verify_bundle "$backup_file"
    archive_database=$(archive_database_name "$backup_file") || error "Unable to verify the source database name in the rehearsal archive"

    restore_started=$(date +%s)
    log "Restoring to the verified rehearsal target, then reapplying tombstones and checking RLS"
    replay_rehearsal "$target_url" "$target_identity" "$source_identity" "$backup_file" "$archive_database" || error "Rehearsal restore failed"
    elapsed=$(($(date +%s) - restore_started))
    log "Rehearsal restore, data and permission fidelity, tombstone replay and RLS check completed in ${elapsed}s"
    log "RPO target of ${RPO_SLA_SECONDS}s requires separate evidence of the latest usable recovery point"
    [[ $elapsed -le $RTO_SLA_SECONDS ]] || error "Rehearsal exceeded the 4-hour restore target"
)

# Parse arguments
COMMAND="${1:-}"
shift || true

DRY_RUN=false
BACKUP_FILE=""

while [[ $# -gt 0 ]]; do
    case $1 in
        --project-ref) SUPABASE_PROJECT_REF="$2"; shift 2 ;;
        --access-token) SUPABASE_ACCESS_TOKEN="$2"; shift 2 ;;
        --backup-dir) BACKUP_DIR="$2"; shift 2 ;;
        --retention-days) RETENTION_DAYS="$2"; shift 2 ;;
        --backup-file) BACKUP_FILE="$2"; shift 2 ;;
        --dry-run) DRY_RUN=true; shift ;;
        -h|--help) usage ;;
        *) error "Unknown option: $1" ;;
    esac
done

check_prereqs

case "$COMMAND" in
    backup) backup "$SUPABASE_PROJECT_REF" "$SUPABASE_ACCESS_TOKEN" ;;
    restore) restore "$SUPABASE_PROJECT_REF" "$SUPABASE_ACCESS_TOKEN" ;;
    verify) verify ;;
    cleanup) cleanup ;;
    rehearse) rehearse "$SUPABASE_PROJECT_REF" "$SUPABASE_ACCESS_TOKEN" ;;
    restore-empty) restore_empty "$SUPABASE_PROJECT_REF" "$SUPABASE_ACCESS_TOKEN" ;;
    reapply-tombstones) reapply_tombstones "$SUPABASE_PROJECT_REF" "$SUPABASE_ACCESS_TOKEN" ;;
    validate-rls) validate_rls "$SUPABASE_PROJECT_REF" "$SUPABASE_ACCESS_TOKEN" ;;
    *) usage ;;
esac
