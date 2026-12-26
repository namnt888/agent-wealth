import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { handleNaturalLanguageCommand } from "@agent-wealth/llm";
import { z } from "zod";
import { formatCommandReply } from "../../../../lib/chatReply";
import { getServerContext } from "../../../../lib/db";
import {
  jsonError,
  jsonOk,
  mapErrorToResponse,
  resolveRequestId,
} from "../../../../lib/http";
import {
  applyRateLimitHeaders,
  checkRateLimit,
  getClientIdentifier,
} from "../../../../lib/rateLimit";
import { verifyTimestampFreshness } from "../../../../lib/webhookAuth";

export const ALLOWED_BANK_PACKAGES = new Set([
  "com.VCB",
  "com.vn.vib.mobilebanking",
  "com.shinhan.global.vn.bank",
  "com.vnpay.vpbankonline",
  "com.mbmobile",
]);

export const SENSITIVE_CODE_PATTERN =
  /\b(OTP|mã\s*xác\s*thực|ma\s*xac\s*thuc|verification\s*code|CVV|CVC|PIN|mật\s*khẩu|mat\s*khau)\b/i;

const AndroidNotiPayloadSchema = z.object({
  packageName: z.string().min(1).max(200),
  title: z.string().max(300).default(""),
  text: z.string().min(1).max(2000),
  postedAt: z.union([z.number().int().positive(), z.string().min(1)]),
  notificationId: z.string().max(200).optional(),
});

const OPERATION = "webhook:android-noti";

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function verifyAndroidNotiHmac(
  request: Request,
  rawBody: string,
): { ok: true } | { ok: false; message: string } {
  const secret =
    process.env.ANDROID_NOTI_WEBHOOK_SECRET?.trim() ||
    process.env.BRIDGE_API_TOKEN?.trim() ||
    "";
  if (!secret) {
    return {
      ok: false,
      message:
        "ANDROID_NOTI_WEBHOOK_SECRET (or BRIDGE_API_TOKEN) is not configured",
    };
  }

  const timestamp = request.headers.get("x-webhook-timestamp")?.trim() ?? "";
  const signature = request.headers.get("x-webhook-signature")?.trim() ?? "";
  if (!timestamp || !signature) {
    return {
      ok: false,
      message: "Missing X-Webhook-Timestamp or X-Webhook-Signature header",
    };
  }

  if (!verifyTimestampFreshness(timestamp)) {
    return {
      ok: false,
      message: "Webhook timestamp is malformed or expired",
    };
  }

  const providedHex = signature.startsWith("sha256=")
    ? signature.slice(7).toLowerCase()
    : signature.toLowerCase();
  const expectedHex = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");

  const a = createHash("sha256").update(providedHex, "utf8").digest();
  const b = createHash("sha256").update(expectedHex, "utf8").digest();
  if (!timingSafeEqual(a, b)) {
    return {
      ok: false,
      message: "Invalid Android notification HMAC signature",
    };
  }
  return { ok: true };
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  const rlHeaders = new Headers();
  const rl = checkRateLimit(
    "webhook",
    getClientIdentifier(request, "android-noti"),
  );
  applyRateLimitHeaders(rlHeaders, rl);
  if (!rl.allowed) {
    return jsonError("RATE_LIMITED", "Rate limit exceeded", {
      requestId,
      status: 429,
      headers: rlHeaders,
    });
  }

  try {
    const rawBody = await request.text();
    const auth = verifyAndroidNotiHmac(request, rawBody);
    if (!auth.ok) {
      return jsonError("UNAUTHORIZED", auth.message, {
        requestId,
        status: 401,
        headers: rlHeaders,
      });
    }

    const parsed = AndroidNotiPayloadSchema.parse(JSON.parse(rawBody));
    const combinedText = `${parsed.title} ${parsed.text}`.trim();

    if (SENSITIVE_CODE_PATTERN.test(combinedText)) {
      return jsonOk(
        {
          dropped: true,
          reason: "SENSITIVE_CODE_FILTERED",
        },
        { requestId, status: 202, headers: rlHeaders },
      );
    }

    if (!ALLOWED_BANK_PACKAGES.has(parsed.packageName)) {
      return jsonOk(
        {
          dropped: true,
          reason: "PACKAGE_NOT_ALLOWLISTED",
          packageName: parsed.packageName,
        },
        { requestId, status: 202, headers: rlHeaders },
      );
    }

    const idempotencyKey = `android:${sha256Hex(
      `${parsed.packageName}|${String(parsed.postedAt)}|${parsed.text.trim()}`,
    ).slice(0, 24)}`;

    const db = getServerContext();
    const existing = await db.repos.transactions.getIdempotency(
      OPERATION,
      idempotencyKey,
    );
    if (existing?.state === "completed" && existing.responseJson) {
      const stored = JSON.parse(existing.responseJson) as Record<
        string,
        unknown
      >;
      return jsonOk(
        { ...stored, idempotentReplay: true },
        { requestId, headers: rlHeaders },
      );
    }

    const prompt = parsed.title
      ? `${parsed.title}: ${parsed.text}`
      : parsed.text;
    const commandResult = await handleNaturalLanguageCommand(
      db.services,
      prompt,
      {
        allowWrites: true,
        dryRun: true,
      },
    );
    const reply = formatCommandReply(commandResult);

    const responsePayload = {
      dropped: false,
      confirm: false,
      idempotencyKey,
      packageName: parsed.packageName,
      reply,
      commandResult,
      idempotentReplay: false,
    };

    await db.repos.transactions.saveIdempotency({
      operation: OPERATION,
      idempotencyKey,
      state: "completed",
      responseJson: JSON.stringify(responsePayload),
    });

    return jsonOk(responsePayload, { requestId, headers: rlHeaders });
  } catch (err) {
    return mapErrorToResponse(err, requestId, rlHeaders);
  }
}
