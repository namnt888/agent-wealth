import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  authenticateToken,
  createSessionCookieValue,
  verifySessionCookieValue,
} from "./auth";
import {
  getDiscordChannels,
  getTelegramAllowedIds,
  getTelegramBotToken,
  getTelegramMiniAppUrl,
  getTelegramTopics,
} from "./chatChannels";
import { isDbConfigured, resetServerContextForTesting } from "./db";
import { verifyTelegramWebhook } from "./webhookAuth";

const ENV_KEYS = [
  "VPS_SQLD_URL",
  "VPS_SQLD_AUTH_TOKEN",
  "TURSO_DATABASE_URL",
  "TURSO_AUTH_TOKEN",
  "LIBSQL_URL",
  "BRIDGE_API_TOKEN",
  "API_WRITE_TOKEN",
  "API_READ_TOKEN",
  "SESSION_SECRET",
  "DISCORD_CHANNEL_AGENT_ID",
  "DISCORD_CHANNEL_TXN_ID",
  "DISCORD_CHANNEL_ALERTS_ID",
  "DISCORD_CHANNEL_TASKS_ID",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_FORUM_BOT_TOKEN",
  "TELEGRAM_FORUM_CHAT_ID",
  "TELEGRAM_FORUM_GROUP_ID",
  "TELEGRAM_TOPIC_AGENT_ID",
  "TELEGRAM_TOPIC_TXN_ID",
  "TELEGRAM_TOPIC_ALERTS_ID",
  "TELEGRAM_TOPIC_TASKS_ID",
  "TELEGRAM_WEBHOOK_SECRET",
  "TELEGRAM_MINIAPP_URL",
  "VERCEL_PROJECT_PRODUCTION_URL",
] as const;

describe("legacy env compatibility & 3-channel consolidation", () => {
  afterEach(() => {
    resetServerContextForTesting();
    for (const key of ENV_KEYS) {
      delete process.env[key];
    }
  });

  it("recognizes VPS_SQLD_URL and TURSO_DATABASE_URL for isDbConfigured()", () => {
    expect(isDbConfigured()).toBe(false);
    process.env.VPS_SQLD_URL = "https://vps.example.invalid";
    expect(isDbConfigured()).toBe(true);
    delete process.env.VPS_SQLD_URL;
    process.env.TURSO_DATABASE_URL = "https://db.example.invalid";
    expect(isDbConfigured()).toBe(true);
  });

  it("accepts BRIDGE_API_TOKEN as write token and session signing fallback", () => {
    process.env.BRIDGE_API_TOKEN = "legacy-bridge-token-123";
    const auth = authenticateToken("legacy-bridge-token-123");
    expect(auth.ok).toBe(true);
    if (auth.ok) {
      expect(auth.scope).toBe("write");
      const cookie = createSessionCookieValue(auth.scope, auth.tokenId);
      const verified = verifySessionCookieValue(cookie);
      expect(verified?.scope).toBe("write");
    }
  });

  it("resolves consolidated 3-channel model (agent, alerts, tasks) with fallback to legacy txn", () => {
    process.env.DISCORD_CHANNEL_TXN_ID = "d-txn";
    process.env.DISCORD_CHANNEL_ALERTS_ID = "d-alerts";
    process.env.DISCORD_CHANNEL_TASKS_ID = "d-tasks";
    expect(getDiscordChannels().agent).toBe("d-txn");
    expect(getDiscordChannels().alerts).toBe("d-alerts");
    expect(getDiscordChannels().tasks).toBe("d-tasks");

    process.env.DISCORD_CHANNEL_AGENT_ID = "d-agent";
    expect(getDiscordChannels().agent).toBe("d-agent");

    process.env.TELEGRAM_FORUM_BOT_TOKEN = "tg-forum-token";
    process.env.TELEGRAM_FORUM_CHAT_ID = "-100111";
    process.env.TELEGRAM_FORUM_GROUP_ID = "-100222";
    process.env.TELEGRAM_TOPIC_TXN_ID = "10";
    process.env.TELEGRAM_TOPIC_ALERTS_ID = "20";
    process.env.TELEGRAM_TOPIC_TASKS_ID = "30";

    expect(getTelegramBotToken()).toBe("tg-forum-token");
    expect(getTelegramAllowedIds().has("-100111")).toBe(true);
    expect(getTelegramAllowedIds().has("-100222")).toBe(true);
    expect(getTelegramTopics().agent).toBe("10");

    process.env.TELEGRAM_TOPIC_AGENT_ID = "99";
    expect(getTelegramTopics().agent).toBe("99");
    expect(getTelegramTopics().alerts).toBe("20");
    expect(getTelegramTopics().tasks).toBe("30");
  });

  it("reuses BRIDGE_API_TOKEN for Telegram webhook and auto-resolves Mini App URL from Vercel", () => {
    process.env.BRIDGE_API_TOKEN = "shared-bridge-secret";
    const body = "{}";
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = createHmac("sha256", "shared-bridge-secret")
      .update(`${ts}.${body}`)
      .digest("hex");
    const req = new Request("https://example.com/api/webhooks/telegram", {
      method: "POST",
      headers: {
        "x-webhook-timestamp": ts,
        "x-webhook-signature": `sha256=${sig}`,
      },
      body,
    });
    expect(verifyTelegramWebhook(req, body).ok).toBe(true);

    process.env.VERCEL_PROJECT_PRODUCTION_URL = "custom-finance.vercel.app";
    expect(getTelegramMiniAppUrl()).toBe("https://custom-finance.vercel.app");
  });
});
