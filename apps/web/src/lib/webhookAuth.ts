import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const MAX_WEBHOOK_TIMESTAMP_SKEW_SECONDS = 300;
export const MAX_WEBHOOK_FUTURE_SKEW_SECONDS = 60;

export interface WebhookAuthSuccess {
  ok: true;
}

export interface WebhookAuthFailure {
  ok: false;
  status: 401;
  code: "UNAUTHORIZED";
  message: string;
}

export type WebhookAuthResult = WebhookAuthSuccess | WebhookAuthFailure;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function safeStringEquals(provided: string, expected: string): boolean {
  return timingSafeEqual(sha256(provided), sha256(expected));
}

function hexToBytes(hex: string): Uint8Array | null {
  const trimmed = hex.trim();
  if (!trimmed || trimmed.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(trimmed)) {
    return null;
  }
  const bytes = new Uint8Array(trimmed.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function verifyTimestampFreshness(
  timestampRaw: string | number | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (timestampRaw === null || timestampRaw === undefined) return false;
  const numeric =
    typeof timestampRaw === "number"
      ? timestampRaw
      : /^\d+$/.test(timestampRaw.trim())
        ? Number.parseInt(timestampRaw.trim(), 10)
        : Number.NaN;
  if (!Number.isFinite(numeric) || numeric <= 0) return false;
  const nowSec = Math.floor(nowMs / 1000);
  const ageSec = nowSec - numeric;
  return (
    ageSec <= MAX_WEBHOOK_TIMESTAMP_SKEW_SECONDS &&
    ageSec >= -MAX_WEBHOOK_FUTURE_SKEW_SECONDS
  );
}

/**
 * Verify Telegram webhook authenticity (fail-closed):
 * - Accepts `X-Telegram-Bot-Api-Secret-Token` (constant-time match)
 * - Or `X-Webhook-Signature: sha256=<hmac-sha256(secret, "${timestamp}.${rawBody}")>`
 * - If `X-Webhook-Timestamp` header is present, rejects stale/malformed timestamps.
 */
export function verifyTelegramWebhook(
  request: Request,
  rawBody: string,
  options: { nowMs?: number } = {},
): WebhookAuthResult {
  const explicitSecrets = [
    process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? "",
    process.env.TELEGRAM_WEBHOOK_SECRET_PREVIOUS?.trim() ?? "",
  ].filter(Boolean);
  const secrets =
    explicitSecrets.length > 0
      ? explicitSecrets
      : [process.env.BRIDGE_API_TOKEN?.trim() ?? ""].filter(Boolean);
  if (secrets.length === 0) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message:
        "TELEGRAM_WEBHOOK_SECRET (or BRIDGE_API_TOKEN) is not configured",
    };
  }

  const timestampHeader = request.headers.get("x-webhook-timestamp")?.trim();
  if (timestampHeader !== undefined) {
    if (!verifyTimestampFreshness(timestampHeader, options.nowMs)) {
      return {
        ok: false,
        status: 401,
        code: "UNAUTHORIZED",
        message: "Webhook timestamp is missing, malformed, or expired",
      };
    }
  }

  const secretHeader = request.headers
    .get("x-telegram-bot-api-secret-token")
    ?.trim();
  if (
    secretHeader &&
    secrets.some((secret) => safeStringEquals(secretHeader, secret))
  ) {
    return { ok: true };
  }

  const signatureHeader = request.headers.get("x-webhook-signature")?.trim();
  if (signatureHeader && timestampHeader) {
    const providedHex = signatureHeader.startsWith("sha256=")
      ? signatureHeader.slice(7)
      : signatureHeader;
    const matched = secrets.some((secret) => {
      const expectedHex = createHmac("sha256", secret)
        .update(`${timestampHeader}.${rawBody}`, "utf8")
        .digest("hex");
      return safeStringEquals(providedHex.toLowerCase(), expectedHex);
    });
    if (matched) {
      return { ok: true };
    }
  }

  return {
    ok: false,
    status: 401,
    code: "UNAUTHORIZED",
    message: "Invalid Telegram webhook signature or secret token",
  };
}

/**
 * Verify Discord Interactions Ed25519 signature + timestamp freshness (fail-closed)
 * using Web Crypto (`crypto.subtle`).
 */
export async function verifyDiscordWebhook(
  request: Request,
  rawBody: string,
  options: { nowMs?: number } = {},
): Promise<WebhookAuthResult> {
  const publicKeyHex = process.env.DISCORD_PUBLIC_KEY?.trim() ?? "";
  if (!publicKeyHex) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "DISCORD_PUBLIC_KEY is not configured",
    };
  }

  const signatureHex = request.headers.get("x-signature-ed25519")?.trim() ?? "";
  const timestamp = request.headers.get("x-signature-timestamp")?.trim() ?? "";
  if (!signatureHex || !timestamp) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Missing Discord signature headers",
    };
  }

  if (!verifyTimestampFreshness(timestamp, options.nowMs)) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Discord interaction timestamp is malformed or expired",
    };
  }

  const keyBytes = hexToBytes(publicKeyHex);
  const sigBytes = hexToBytes(signatureHex);
  if (keyBytes?.length !== 32 || sigBytes?.length !== 64) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Malformed Discord Ed25519 public key or signature",
    };
  }

  try {
    const subtle = globalThis.crypto.subtle;
    const cryptoKey = await subtle.importKey(
      "raw",
      Uint8Array.from(keyBytes),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const message = Buffer.concat([
      Buffer.from(timestamp, "utf8"),
      Buffer.from(rawBody, "utf8"),
    ]);
    const valid = await subtle.verify(
      "Ed25519",
      cryptoKey,
      Uint8Array.from(sigBytes),
      message,
    );
    if (!valid) {
      return {
        ok: false,
        status: 401,
        code: "UNAUTHORIZED",
        message: "Invalid Discord Ed25519 signature",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Discord Ed25519 signature verification failed",
    };
  }
}
