/**
 * Consolidated 3-channel model (`agent`, `alerts`, `tasks`) with legacy env fallback.
 * - `#agent` handles full conversational CRUD (replaces `#submit-txn`, `#txn-ledger`, `#butler`, `#batch`, etc.).
 * - `#alerts` receives Auto-Pay / cron / spending alerts.
 * - `#tasks` receives local agent & CI task completion notifications.
 */
export function getDiscordChannels() {
  return {
    agent:
      process.env.DISCORD_CHANNEL_AGENT_ID?.trim() ||
      process.env.DISCORD_CHANNEL_TXN_ID?.trim() ||
      null,
    alerts: process.env.DISCORD_CHANNEL_ALERTS_ID?.trim() || null,
    tasks: process.env.DISCORD_CHANNEL_TASKS_ID?.trim() || null,
    legacyOptional: {
      txn: process.env.DISCORD_CHANNEL_TXN_ID?.trim() || null,
      txnLedger: process.env.DISCORD_CHANNEL_TXN_LEDGER_ID?.trim() || null,
      batch: process.env.DISCORD_CHANNEL_BATCH_ID?.trim() || null,
      butler: process.env.DISCORD_CHANNEL_BUTLER_ID?.trim() || null,
      recurring: process.env.DISCORD_CHANNEL_RECURRING_ID?.trim() || null,
      wealth: process.env.DISCORD_CHANNEL_WEALTH_ID?.trim() || null,
      insurance: process.env.DISCORD_CHANNEL_INSURANCE_ID?.trim() || null,
    },
  };
}

export function getDiscordWebhooks() {
  return {
    submitUrl: process.env.DISCORD_SUBMIT_WEBHOOK_URL?.trim() || null,
    tasksUrl: process.env.DISCORD_TASKS_WEBHOOK_URL?.trim() || null,
  };
}

export function getTelegramBotToken(): string {
  return (
    process.env.TELEGRAM_BOT_TOKEN?.trim() ||
    process.env.TELEGRAM_FORUM_BOT_TOKEN?.trim() ||
    ""
  );
}

export function getTelegramTopics() {
  return {
    agent:
      process.env.TELEGRAM_TOPIC_AGENT_ID?.trim() ||
      process.env.TELEGRAM_TOPIC_TXN_ID?.trim() ||
      null,
    alerts: process.env.TELEGRAM_TOPIC_ALERTS_ID?.trim() || null,
    tasks: process.env.TELEGRAM_TOPIC_TASKS_ID?.trim() || null,
    legacyOptional: {
      txn: process.env.TELEGRAM_TOPIC_TXN_ID?.trim() || null,
      ledger: process.env.TELEGRAM_TOPIC_LEDGER_ID?.trim() || null,
      butler: process.env.TELEGRAM_TOPIC_BUTLER_ID?.trim() || null,
      wealth: process.env.TELEGRAM_TOPIC_WEALTH_ID?.trim() || null,
      insurance: process.env.TELEGRAM_TOPIC_INSURANCE_ID?.trim() || null,
      recurring: process.env.TELEGRAM_TOPIC_RECURRING_ID?.trim() || null,
    },
  };
}

export function getTelegramAllowedIds(): Set<string> {
  const rawList = [
    process.env.TELEGRAM_ALLOWED_CHAT_IDS ?? "",
    process.env.TELEGRAM_CHAT_ID ?? "",
    process.env.TELEGRAM_OWNER_USER_ID ?? "",
    process.env.TELEGRAM_FORUM_CHAT_ID ?? "",
    process.env.TELEGRAM_FORUM_GROUP_ID ?? "",
  ]
    .join(",")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(rawList);
}

export function isTelegramChatAllowed(
  chatId: string | number | null,
  userId?: string | number | null,
): boolean {
  const allowed = getTelegramAllowedIds();
  if (allowed.size === 0) {
    return true;
  }
  if (chatId !== null && allowed.has(String(chatId))) {
    return true;
  }
  if (userId !== null && userId !== undefined && allowed.has(String(userId))) {
    return true;
  }
  return false;
}

export function getTelegramMiniAppUrl(): string {
  const explicit = process.env.TELEGRAM_MINIAPP_URL?.trim();
  if (explicit) return explicit;
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return vercelProd.startsWith("http") ? vercelProd : `https://${vercelProd}`;
  }
  return "https://agent-wealth.vercel.app";
}
