#!/usr/bin/env bash
# Zero-billing nightly VPS sqld -> local verified archive + optional Turso Cloud warm-standby backup.
#
# Environment variables (load from /etc/agent-wealth/backup.env with chmod 600):
#   SQLD_SQLITE_PATH        Path to sqld SQLite data file (default: /var/lib/sqld/data/dbs/default/data)
#   BACKUP_DIR              Destination directory for compressed dumps & manifests (default: /var/backups/agent-wealth)
#   RETENTION_DAYS          Number of days to retain local archives (default: 14)
#   PRIMARY_LIBSQL_URL      Optional guard: script refuses if TURSO_BACKUP_URL equals this primary URL
#   TURSO_BACKUP_URL        Optional Turso Cloud warm-standby URL (NEVER the live VPS sqld primary)
#   TURSO_BACKUP_AUTH_TOKEN Optional Turso Cloud warm-standby auth token
#
# Usage:
#   bash infra/vps-sqld/backup.sh [--dry-run]

set -euo pipefail
umask 077

DRY_RUN=false
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=true
elif [[ -n "${1:-}" ]]; then
  echo "Usage: $0 [--dry-run]" >&2
  exit 2
fi

SQLD_SQLITE_PATH="${SQLD_SQLITE_PATH:-/var/lib/sqld/data/dbs/default/data}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/agent-wealth}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
PRIMARY_LIBSQL_URL="${PRIMARY_LIBSQL_URL:-}"
TURSO_BACKUP_URL="${TURSO_BACKUP_URL:-}"
TURSO_BACKUP_AUTH_TOKEN="${TURSO_BACKUP_AUTH_TOKEN:-}"

if ! [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || [[ "$RETENTION_DAYS" -lt 1 ]]; then
  echo '{"status":"failed","error_code":"INVALID_RETENTION_DAYS"}' >&2
  exit 2
fi

# Safety guard: NEVER allow backup sync to target the live primary database.
if [[ -n "$TURSO_BACKUP_URL" && -n "$PRIMARY_LIBSQL_URL" && "$TURSO_BACKUP_URL" == "$PRIMARY_LIBSQL_URL" ]]; then
  echo '{"status":"failed","error_code":"BACKUP_URL_MATCHES_PRIMARY"}' >&2
  exit 2
fi

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
ARCHIVE_PREFIX="agent-wealth-sqld-${TIMESTAMP}"
WARM_STANDBY_CONFIGURED=false
if [[ -n "$TURSO_BACKUP_URL" && -n "$TURSO_BACKUP_AUTH_TOKEN" ]]; then
  WARM_STANDBY_CONFIGURED=true
fi

if [[ ! -r "$SQLD_SQLITE_PATH" ]]; then
  echo "{\"status\":\"failed\",\"error_code\":\"SQLITE_SOURCE_UNREADABLE\",\"source\":\"${SQLD_SQLITE_PATH}\"}" >&2
  exit 1
fi

if [[ "$DRY_RUN" == true ]]; then
  printf '{"status":"dry_run","timestamp":"%s","source":"%s","backup_dir":"%s","retention_days":%s,"warm_standby_configured":%s}\n' \
    "$TIMESTAMP" "$SQLD_SQLITE_PATH" "$BACKUP_DIR" "$RETENTION_DAYS" "$WARM_STANDBY_CONFIGURED"
  exit 0
fi

if ! command -v sqlite3 >/dev/null 2>&1; then
  echo '{"status":"failed","error_code":"SQLITE3_NOT_INSTALLED"}' >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

SNAP_DB="${TMP_DIR}/snapshot.sqlite"
DUMP_SQL="${TMP_DIR}/${ARCHIVE_PREFIX}.sql"
ARCHIVE_GZ="${BACKUP_DIR}/${ARCHIVE_PREFIX}.sql.gz"
MANIFEST_JSON="${BACKUP_DIR}/${ARCHIVE_PREFIX}.manifest.json"

# 1. Online consistent snapshot using SQLite backup API
sqlite3 "$SQLD_SQLITE_PATH" ".backup '${SNAP_DB}'"

# 2. Verify snapshot integrity before dumping
INTEGRITY="$(sqlite3 "$SNAP_DB" "PRAGMA integrity_check;" | head -n 1)"
if [[ "$INTEGRITY" != "ok" ]]; then
  echo '{"status":"failed","error_code":"INTEGRITY_CHECK_FAILED"}' >&2
  exit 1
fi

# 3. Export deterministic SQL dump, checksum, and compress
sqlite3 "$SNAP_DB" ".dump" > "$DUMP_SQL"
if command -v sha256sum >/dev/null 2>&1; then
  DUMP_SHA256="$(sha256sum "$DUMP_SQL" | awk '{print $1}')"
else
  DUMP_SHA256="$(shasum -a 256 "$DUMP_SQL" | awk '{print $1}')"
fi
TABLE_COUNT="$(sqlite3 "$SNAP_DB" "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';")"
gzip -9 -c "$DUMP_SQL" > "$ARCHIVE_GZ"
ARCHIVE_BYTES="$(wc -c < "$ARCHIVE_GZ" | tr -d ' ')"

# 4. Optional push to Turso Cloud warm-standby ONLY (never primary)
WARM_STANDBY_STATUS="skipped"
if [[ "$WARM_STANDBY_CONFIGURED" == true ]]; then
  if command -v turso >/dev/null 2>&1; then
    TURSO_DB_NAME="${TURSO_BACKUP_DB_NAME:-}"
    if [[ -n "$TURSO_DB_NAME" ]]; then
      turso db shell "$TURSO_DB_NAME" < "$DUMP_SQL" >/dev/null
      WARM_STANDBY_STATUS="synced"
    else
      WARM_STANDBY_STATUS="skipped_missing_db_name"
    fi
  else
    WARM_STANDBY_STATUS="skipped_turso_cli_missing"
  fi
fi

cat > "$MANIFEST_JSON" <<EOF
{
  "status": "ok",
  "created_at": "${TIMESTAMP}",
  "archive": "$(basename "$ARCHIVE_GZ")",
  "archive_bytes": ${ARCHIVE_BYTES},
  "dump_sha256": "${DUMP_SHA256}",
  "table_count": ${TABLE_COUNT},
  "integrity_check": "${INTEGRITY}",
  "warm_standby_status": "${WARM_STANDBY_STATUS}"
}
EOF

# 5. Enforce local retention window
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'agent-wealth-sqld-*.sql.gz' -o -name 'agent-wealth-sqld-*.manifest.json' \) -mtime "+${RETENTION_DAYS}" -delete

printf '{"status":"ok","timestamp":"%s","archive":"%s","archive_bytes":%s,"dump_sha256":"%s","table_count":%s,"warm_standby_status":"%s"}\n' \
  "$TIMESTAMP" "$ARCHIVE_GZ" "$ARCHIVE_BYTES" "$DUMP_SHA256" "$TABLE_COUNT" "$WARM_STANDBY_STATUS"
