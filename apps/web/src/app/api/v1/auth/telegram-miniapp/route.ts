import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  buildSetSessionCookie,
  createSessionCookieValue,
} from "../../../../../lib/auth";
import { isTelegramChatAllowed } from "../../../../../lib/chatChannels";
import {
  jsonError,
  jsonOk,
  mapErrorToResponse,
  readJsonBody,
  resolveRequestId,
} from "../../../../../lib/http";
import { verifyTimestampFreshness } from "../../../../../lib/webhookAuth";

const MiniAppAuthSchema = z.object({
  initData: z.string().min(1).max(4096),
});

function verifyTelegramInitData(
  initData: string,
  botToken: string,
):
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403; message: string } {
  const params = new URLSearchParams(initData);
  const hashHex = params.get("hash")?.trim().toLowerCase() ?? "";
  if (!hashHex || !/^[0-9a-f]{64}$/.test(hashHex)) {
    return { ok: false, status: 401, message: "Missing or malformed hash" };
  }

  const authDate = params.get("auth_date");
  if (!verifyTimestampFreshness(authDate)) {
    return {
      ok: false,
      status: 401,
      message: "Telegram Mini App auth_date is missing or expired",
    };
  }

  const entries: string[] = [];
  params.forEach((value, key) => {
    if (key !== "hash") {
      entries.push(`${key}=${value}`);
    }
  });
  entries.sort();
  const dataCheckString = entries.join("\n");

  const secretKey = createHmac("sha256", "WebAppData")
    .update(botToken, "utf8")
    .digest();
  const expectedHex = createHmac("sha256", secretKey)
    .update(dataCheckString, "utf8")
    .digest("hex");

  if (
    !timingSafeEqual(
      Buffer.from(hashHex, "utf8"),
      Buffer.from(expectedHex, "utf8"),
    )
  ) {
    return {
      ok: false,
      status: 401,
      message: "Invalid initData HMAC signature",
    };
  }

  const userRaw = params.get("user");
  if (!userRaw) {
    return { ok: false, status: 401, message: "Missing Telegram user payload" };
  }

  let userId = "";
  try {
    const userObj = JSON.parse(userRaw) as { id?: number | string };
    if (userObj.id === undefined || userObj.id === null) {
      return { ok: false, status: 401, message: "Missing Telegram user.id" };
    }
    userId = String(userObj.id);
  } catch {
    return { ok: false, status: 401, message: "Invalid Telegram user JSON" };
  }

  if (!isTelegramChatAllowed(null, userId)) {
    return {
      ok: false,
      status: 403,
      message: "Telegram user is not allowlisted for Mini App access",
    };
  }

  return { ok: true, userId };
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
    if (!botToken) {
      return jsonError("UNAUTHORIZED", "TELEGRAM_BOT_TOKEN is not configured", {
        requestId,
        status: 401,
      });
    }

    const parsed = MiniAppAuthSchema.parse(await readJsonBody(request));
    const verified = verifyTelegramInitData(parsed.initData, botToken);
    if (!verified.ok) {
      return jsonError(
        verified.status === 403 ? "FORBIDDEN" : "UNAUTHORIZED",
        verified.message,
        { requestId, status: verified.status },
      );
    }

    // Fail closed if no owner/allowlist env is configured for Mini App login.
    const hasAllowlist = Boolean(
      process.env.TELEGRAM_OWNER_USER_ID?.trim() ||
        process.env.TELEGRAM_ALLOWED_CHAT_IDS?.trim() ||
        process.env.TELEGRAM_CHAT_ID?.trim(),
    );
    if (!hasAllowlist) {
      return jsonError(
        "UNAUTHORIZED",
        "TELEGRAM_OWNER_USER_ID or TELEGRAM_ALLOWED_CHAT_IDS must be configured",
        { requestId, status: 401 },
      );
    }

    const cookieVal = createSessionCookieValue(
      "write",
      `tg:${verified.userId}`,
    );
    const headers = new Headers();
    headers.append("set-cookie", buildSetSessionCookie(cookieVal, request));

    return jsonOk(
      {
        authenticated: true,
        scope: "write",
        via: "telegram-miniapp",
        userId: verified.userId,
      },
      { requestId, headers },
    );
  } catch (err) {
    return mapErrorToResponse(err, requestId);
  }
}
