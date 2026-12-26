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
import {
  verifyTelegramWebhook,
  verifyTimestampFreshness,
} from "../../../../lib/webhookAuth";

const TelegramUpdateSchema = z.object({
  update_id: z.number().int(),
  message: z
    .object({
      message_id: z.number().int().optional(),
      date: z.number().int().optional(),
      text: z.string().optional(),
      caption: z.string().optional(),
      chat: z.object({
        id: z.union([z.number(), z.string()]),
      }),
    })
    .optional(),
  callback_query: z
    .object({
      id: z.string(),
      data: z.string().optional(),
      message: z
        .object({
          chat: z.object({ id: z.union([z.number(), z.string()]) }),
        })
        .optional(),
    })
    .optional(),
});

const OPERATION = "webhook:telegram";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  const rlHeaders = new Headers();
  const rl = checkRateLimit(
    "webhook",
    getClientIdentifier(request, "telegram"),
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
    const auth = verifyTelegramWebhook(request, rawBody);
    if (!auth.ok) {
      return jsonError(auth.code, auth.message, {
        requestId,
        status: auth.status,
        headers: rlHeaders,
      });
    }

    const parsedJson = JSON.parse(rawBody) as unknown;
    const update = TelegramUpdateSchema.parse(parsedJson);

    // When X-Webhook-Timestamp was not supplied, guard replay using message.date.
    const hasHeaderTimestamp = request.headers.has("x-webhook-timestamp");
    if (!hasHeaderTimestamp && update.message?.date !== undefined) {
      if (!verifyTimestampFreshness(update.message.date)) {
        return jsonError("UNAUTHORIZED", "Telegram message timestamp expired", {
          requestId,
          status: 401,
          headers: rlHeaders,
        });
      }
    }

    const db = getServerContext();
    const dedupeKey = String(update.update_id);
    const existing = await db.repos.transactions.getIdempotency(
      OPERATION,
      dedupeKey,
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

    const chatId =
      update.message?.chat.id ??
      update.callback_query?.message?.chat.id ??
      null;
    const text = (update.message?.text ?? update.message?.caption ?? "").trim();

    if (!text) {
      const ackPayload = {
        updateId: update.update_id,
        chatId,
        reply: "OK",
        idempotentReplay: false,
      };
      await db.repos.transactions.saveIdempotency({
        operation: OPERATION,
        idempotencyKey: dedupeKey,
        state: "completed",
        responseJson: JSON.stringify(ackPayload),
      });
      return jsonOk(ackPayload, { requestId, headers: rlHeaders });
    }

    if (text === "/start" || text === "/help") {
      const helpPayload = {
        updateId: update.update_id,
        chatId,
        reply:
          "Finance OS Bot sẵn sàng. Hỏi số dư, công nợ, cashback hoặc nhập giao dịch để xem preview trước khi ghi.",
        idempotentReplay: false,
      };
      await db.repos.transactions.saveIdempotency({
        operation: OPERATION,
        idempotencyKey: dedupeKey,
        state: "completed",
        responseJson: JSON.stringify(helpPayload),
      });
      return jsonOk(helpPayload, { requestId, headers: rlHeaders });
    }

    // Mutating intents run in dryRun preview mode over webhooks (never auto-write).
    const commandResult = await handleNaturalLanguageCommand(
      db.services,
      text,
      {
        allowWrites: true,
        dryRun: true,
      },
    );
    const reply = formatCommandReply(commandResult);

    const payload = {
      updateId: update.update_id,
      chatId,
      reply,
      commandResult,
      idempotentReplay: false,
    };

    await db.repos.transactions.saveIdempotency({
      operation: OPERATION,
      idempotencyKey: dedupeKey,
      state: "completed",
      responseJson: JSON.stringify(payload),
    });

    return jsonOk(payload, { requestId, headers: rlHeaders });
  } catch (err) {
    return mapErrorToResponse(err, requestId, rlHeaders);
  }
}
