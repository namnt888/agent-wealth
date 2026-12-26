# Zero-Billing VPS `sqld` Backup Crontab

Replaces the legacy scheduled GitHub Actions workflow (`turso-backup.yml`) with a zero-billing nightly cron job directly on the self-hosted `sqld` VPS.

## 1. Create Environment File (Never Commit Secrets)

Create `/etc/agent-wealth/backup.env` with `chmod 600`:

```bash
SQLD_SQLITE_PATH=/var/lib/sqld/data/dbs/default/data
BACKUP_DIR=/var/backups/agent-wealth
RETENTION_DAYS=14

# Safety guard — MUST match live primary URL so backup can never overwrite primary
PRIMARY_LIBSQL_URL=https://db.example.invalid

# Optional Turso Cloud warm-standby ONLY (never query live)
TURSO_BACKUP_URL=libsql://replace-with-warm-standby.turso.io
TURSO_BACKUP_DB_NAME=replace-with-warm-standby-db
TURSO_BACKUP_AUTH_TOKEN=replace-with-warm-standby-token
```

```bash
sudo install -d -m 700 /etc/agent-wealth /var/backups/agent-wealth
sudo chmod 600 /etc/agent-wealth/backup.env
```

## 2. Dry-Run Verification

```bash
set -a && source /etc/agent-wealth/backup.env && set +a
bash /opt/agent-wealth/infra/vps-sqld/backup.sh --dry-run
```

## 3. Crontab Entry

Install with `crontab -e`:

```cron
# Nightly 02:15 UTC (09:15 VN) sqld online backup -> local archive + Turso warm-standby
15 2 * * * /bin/bash -c 'set -euo pipefail; set -a; source /etc/agent-wealth/backup.env; set +a; /opt/agent-wealth/infra/vps-sqld/backup.sh >> /var/log/agent-wealth-backup.log 2>&1'
```

## 4. Restore Verification Drill

At least monthly, restore the latest `.sql.gz` into a scratch SQLite file and verify integrity + row counts:

```bash
LATEST="$(ls -t /var/backups/agent-wealth/agent-wealth-sqld-*.sql.gz | head -n 1)"
gunzip -c "$LATEST" | sqlite3 /tmp/agent-wealth-restore-check.sqlite
sqlite3 /tmp/agent-wealth-restore-check.sqlite "PRAGMA integrity_check;"
rm -f /tmp/agent-wealth-restore-check.sqlite
```

## 5. Log Rotation (`/etc/logrotate.d/agent-wealth-backup`)

```text
/var/log/agent-wealth-backup.log {
    weekly
    rotate 8
    compress
    missingok
    notifempty
}
```
