import {
  extractOcrDraftFromImage,
  handleNaturalLanguageCommand,
  matchInternalTransferByStk,
  VisionUnconfiguredError,
} from "@agent-wealth/llm";
import { z } from "zod";
import {
  getTelegramBotToken,
  getTelegramMiniAppUrl,
  isTelegramChatAllowed,
} from "../../../../lib/chatChannels";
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
      message_thread_id: z.number().int().optional(),
      date: z.number().int().optional(),
      text: z.string().optional(),
      caption: z.string().optional(),
      photo: z
        .array(
          z.object({
            file_id: z.string().min(1),
            file_size: z.number().int().optional(),
          }),
        )
        .optional(),
      from: z.object({ id: z.union([z.number(), z.string()]) }).optional(),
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
    const fromUserId = update.message?.from?.id ?? null;
    const threadId = update.message?.message_thread_id ?? null;

    if (!isTelegramChatAllowed(chatId, fromUserId)) {
      return jsonError("FORBIDDEN", "Telegram chat is not allowlisted", {
        requestId,
        status: 403,
        headers: rlHeaders,
      });
    }

    const text = (update.message?.text ?? update.message?.caption ?? "").trim();
    const photos = update.message?.photo;

    if (photos && photos.length > 0) {
      const largest = photos[photos.length - 1];
      const botToken = getTelegramBotToken();
      let reply =
        "Đã nhận ảnh nhưng chưa cấu hình TELEGRAM_FORUM_BOT_TOKEN để tải ảnh.";
      let draftPayload: Record<string, unknown> | undefined;

      if (botToken && largest) {
        try {
          const metaRes = await fetch(
            `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(largest.file_id)}`,
          );
          const metaJson = (await metaRes.json()) as {
            ok?: boolean;
            result?: { file_path?: string; file_size?: number };
          };
          const filePath = metaJson.result?.file_path;
          const fileSize = metaJson.result?.file_size ?? largest.file_size ?? 0;

          if (!metaRes.ok || !metaJson.ok || !filePath) {
            reply = "Không thể tải file ảnh từ Telegram.";
          } else if (fileSize > 4 * 1024 * 1024) {
            reply = "Ảnh vượt quá giới hạn 4 MB.";
          } else {
            const imgRes = await fetch(
              `https://api.telegram.org/file/bot${botToken}/${filePath}`,
            );
            const buf = Buffer.from(await imgRes.arrayBuffer());
            const mimeType = filePath.endsWith(".png")
              ? "image/png"
              : filePath.endsWith(".webp")
                ? "image/webp"
                : "image/jpeg";
            const draft = await extractOcrDraftFromImage({
              imageBase64: buf.toString("base64"),
              mimeType,
            });
            const accounts = await db.repos.accounts.listActive();
            const stk = matchInternalTransferByStk(draft, accounts);
            const amountStr = `${new Intl.NumberFormat("vi-VN").format(draft.amount)} ₫`;
            reply = [
              `📄 Preview từ ảnh (chưa ghi DB):`,
              `• Số tiền: ${amountStr} (${draft.direction})`,
              draft.merchant ? `• Nơi chi: ${draft.merchant}` : null,
              draft.occurredAt ? `• Ngày: ${draft.occurredAt}` : null,
              stk.isInternalTransfer
                ? `• Phát hiện chuyển nội bộ: ${stk.matchedSourceAccount?.name ?? "?"} → ${stk.matchedTargetAccount?.name ?? "?"}`
                : null,
            ]
              .filter(Boolean)
              .join("\n");
            draftPayload = { draft, stk, confirm: false };
          }
        } catch (err) {
          reply =
            err instanceof VisionUnconfiguredError
              ? "Chưa cấu hình AI_API_KEY (hoặc backup GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY) để đọc ảnh."
              : "Lỗi khi phân tích ảnh giao dịch.";
        }
      }

      const photoResponse = {
        updateId: update.update_id,
        chatId,
        threadId,
        reply,
        ...(draftPayload ? { ocrDraft: draftPayload } : {}),
        idempotentReplay: false,
      };
      await db.repos.transactions.saveIdempotency({
        operation: OPERATION,
        idempotencyKey: dedupeKey,
        state: "completed",
        responseJson: JSON.stringify(photoResponse),
      });
      return jsonOk(photoResponse, { requestId, headers: rlHeaders });
    }

    if (!text) {
      const ackPayload = {
        updateId: update.update_id,
        chatId,
        threadId,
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

    if (text === "/app" || text === "/miniapp") {
      const miniAppUrl = getTelegramMiniAppUrl();
      const appPayload = {
        updateId: update.update_id,
        chatId,
        threadId,
        reply: `Mở Finance OS Mini App tại: ${miniAppUrl}`,
        replyMarkup: {
          inline_keyboard: [
            [
              {
                text: "Mở Finance OS Mini App",
                web_app: { url: miniAppUrl },
              },
            ],
          ],
        },
        idempotentReplay: false,
      };
      await db.repos.transactions.saveIdempotency({
        operation: OPERATION,
        idempotencyKey: dedupeKey,
        state: "completed",
        responseJson: JSON.stringify(appPayload),
      });
      return jsonOk(appPayload, { requestId, headers: rlHeaders });
    }

    if (text === "/start" || text === "/help") {
      const helpPayload = {
        updateId: update.update_id,
        chatId,
        threadId,
        reply:
          "Finance OS Bot sẵn sàng. Hỏi số dư, công nợ, cashback, /app mở Mini App hoặc nhập giao dịch để xem preview.",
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
      threadId,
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
