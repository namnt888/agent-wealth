#!/usr/bin/env bash
set -euo pipefail

# Export Obsidian dashboards & DataviewJS views from read-only legacy repo
# into a standalone `finance-os-vault` directory (zero Python, zero snapshot, zero secrets).

DRY_RUN=0
SOURCE_DIR="/Users/rei/Documents/github2027/finance-manage-ag"
TARGET_DIR=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    --source) SOURCE_DIR="$2"; shift 2 ;;
    --target) TARGET_DIR="$2"; shift 2 ;;
    *) echo "Unknown flag: $1" >&2; exit 1 ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -z "$TARGET_DIR" ]]; then
  TARGET_DIR="$(dirname "$SOURCE_DIR")/finance-os-vault"
fi

if [[ ! -d "$SOURCE_DIR" ]]; then
  echo "Source directory not found: $SOURCE_DIR" >&2
  exit 1
fi

RSYNC_ARGS=(
  -av
  --exclude='*.py'
  --exclude='neon_snapshot.json'
  --exclude='_data/'
  --exclude='.env*'
  --exclude='*.db'
  --exclude='*.sqlite*'
  --exclude='*.pdf'
  --exclude='.DS_Store'
)
if [[ "$DRY_RUN" -eq 1 ]]; then
  RSYNC_ARGS+=(--dry-run)
  echo "[DRY-RUN] Previewing export from $SOURCE_DIR -> $TARGET_DIR"
fi

for sub in dashboards accounts people config; do
  if [[ -d "$SOURCE_DIR/$sub" ]]; then
    if [[ "$DRY_RUN" -eq 0 ]]; then
      mkdir -p "$TARGET_DIR/$sub"
    fi
    rsync "${RSYNC_ARGS[@]}" "$SOURCE_DIR/$sub/" "$TARGET_DIR/$sub/"
  fi
done

if [[ "$DRY_RUN" -eq 0 ]]; then
  mkdir -p "$TARGET_DIR/dashboards/_views"
  cp "$SCRIPT_DIR/_views/api_client.js" "$TARGET_DIR/dashboards/_views/api_client.js"
  echo "Copied _views/api_client.js -> $TARGET_DIR/dashboards/_views/api_client.js"
  if [[ -d "$SCRIPT_DIR/sql-for-qc" ]]; then
    mkdir -p "$TARGET_DIR/sql-for-qc"
    rsync -av "$SCRIPT_DIR/sql-for-qc/" "$TARGET_DIR/sql-for-qc/"
  fi
else
  echo "[DRY-RUN] Would copy $SCRIPT_DIR/_views/api_client.js -> $TARGET_DIR/dashboards/_views/api_client.js"
  echo "[DRY-RUN] Would copy $SCRIPT_DIR/sql-for-qc/ -> $TARGET_DIR/sql-for-qc/"
fi

echo "Done. Remember to set localStorage in Obsidian (NEVER commit tokens):"
echo '  localStorage.setItem("FINANCE_OS_API_BASE", "https://agent-wealth.vercel.app");'
echo '  localStorage.setItem("FINANCE_OS_READ_TOKEN", "<API_READ_TOKEN>");'
