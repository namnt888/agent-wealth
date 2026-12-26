#!/usr/bin/env bash
set -euo pipefail

# Safely push non-empty env vars from gitignored `.env.local`
# to Vercel Production as Secret environment variables via stdin.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ENV_FILE="${1:-$REPO_ROOT/.env.local}"
TARGET_ENV="${VERCEL_TARGET_ENV:-production}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Không tìm thấy $ENV_FILE." >&2
  echo "Hãy chạy: cp .env.example .env.local && điền giá trị rồi chạy lại." >&2
  exit 1
fi

if ! command -v vercel >/dev/null 2>&1; then
  VERCEL_CMD=(npx --yes vercel@latest)
else
  VERCEL_CMD=(vercel)
fi

ALLOWED_KEYS=(
  # Clear VPS sqld alias + legacy DB/auth
  VPS_SQLD_URL
  VPS_SQLD_AUTH_TOKEN
  TURSO_DATABASE_URL
  TURSO_AUTH_TOKEN
  LIBSQL_URL
  LIBSQL_AUTH_TOKEN
  BRIDGE_API_TOKEN
  API_WRITE_TOKEN
  # New v2 variables (minimal)
  CRON_SECRET
  AI_API_KEY
  AI_BASE_URL
  AI_MODEL
  # Optional multi-provider Vision/AI backups
  GEMINI_API_KEY
  GROQ_API_KEY
  OPENROUTER_API_KEY
  # Optional overrides
  API_READ_TOKEN
  SESSION_SECRET
  LLM_API_KEY
  VISION_API_URL
  VISION_API_KEY
  VISION_MODEL
  GAS_WEB_APP_URL
  GAS_SHEET_SHARED_SECRET
  ANDROID_NOTI_WEBHOOK_SECRET
  TELEGRAM_WEBHOOK_SECRET
  TELEGRAM_WEBHOOK_SECRET_PREVIOUS
  TELEGRAM_OWNER_USER_ID
  TELEGRAM_MINIAPP_URL
  # Telegram (3 consolidated topics + optional legacy)
  TELEGRAM_BOT_TOKEN
  TELEGRAM_FORUM_BOT_TOKEN
  TELEGRAM_ALERTS_BOT_TOKEN
  TELEGRAM_TASKS_BOT_TOKEN
  TELEGRAM_CHAT_ID
  TELEGRAM_ALLOWED_CHAT_IDS
  TELEGRAM_FORUM_CHAT_ID
  TELEGRAM_FORUM_GROUP_ID
  TELEGRAM_TOPIC_AGENT_ID
  TELEGRAM_TOPIC_ALERTS_ID
  TELEGRAM_TOPIC_TASKS_ID
  TELEGRAM_TOPIC_TXN_ID
  TELEGRAM_TOPIC_LEDGER_ID
  TELEGRAM_TOPIC_BUTLER_ID
  TELEGRAM_TOPIC_WEALTH_ID
  TELEGRAM_TOPIC_INSURANCE_ID
  TELEGRAM_TOPIC_RECURRING_ID
  # Discord (3 consolidated channels + optional legacy)
  DISCORD_APPLICATION_ID
  DISCORD_GUILD_ID
  DISCORD_BOT_TOKEN
  DISCORD_PUBLIC_KEY
  DISCORD_CHANNEL_AGENT_ID
  DISCORD_CHANNEL_ALERTS_ID
  DISCORD_CHANNEL_TASKS_ID
  DISCORD_TASKS_WEBHOOK_URL
  DISCORD_SUBMIT_WEBHOOK_URL
  DISCORD_CHANNEL_TXN_ID
  DISCORD_CHANNEL_TXN_LEDGER_ID
  DISCORD_CHANNEL_BATCH_ID
  DISCORD_CHANNEL_BUTLER_ID
  DISCORD_CHANNEL_RECURRING_ID
  DISCORD_CHANNEL_WEALTH_ID
  DISCORD_CHANNEL_INSURANCE_ID
)

is_allowed() {
  local key="$1"
  for allowed in "${ALLOWED_KEYS[@]}"; do
    if [[ "$key" == "$allowed" ]]; then
      return 0
    fi
  done
  return 1
}

pushed=0
skipped=0

while IFS= read -r raw_line || [[ -n "$raw_line" ]]; do
  line="${raw_line%$'\r'}"
  [[ -z "$line" || "$line" == \#* || "$line" != *=* ]] && continue

  key="${line%%=*}"
  value="${line#*=}"
  key="${key//[[:space:]]/}"

  if ! is_allowed "$key"; then
    echo "Bỏ qua biến ngoài allowlist: $key"
    skipped=$((skipped + 1))
    continue
  fi

  if [[ -z "$value" ]]; then
    echo "Bỏ qua biến trống: $key"
    skipped=$((skipped + 1))
    continue
  fi

  tmp_val="$(mktemp)"
  chmod 600 "$tmp_val"
  printf '%s' "$value" > "$tmp_val"

  echo "Đang đồng bộ $key -> $TARGET_ENV (secret)..."
  "${VERCEL_CMD[@]}" env add "$key" "$TARGET_ENV" --type secret --force < "$tmp_val"
  rm -f "$tmp_val"
  pushed=$((pushed + 1))
done < "$ENV_FILE"

echo "Hoàn tất: đã đồng bộ $pushed biến, bỏ qua $skipped biến."
echo "Lưu ý: chạy redeploy trên Vercel để các giá trị mới có hiệu lực trên production."
