import { handleNaturalLanguageCommand } from "@agent-wealth/llm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { formatCommandReply } from "../../../../lib/chatReply";
import { getServerContext } from "../../../../lib/db";
import {
  jsonError,
  mapErrorToResponse,
  resolveRequestId,
} from "../../../../lib/http";
import {
  applyRateLimitHeaders,
  checkRateLimit,
  getClientIdentifier,
} from "../../../../lib/rateLimit";
import { verifyDiscordWebhook } from "../../../../lib/webhookAuth";

const DISCORD_PING = 1;
const DISCORD_APPLICATION_COMMAND = 2;
const DISCORD_RESPONSE_PONG = 1;
const DISCORD_RESPONSE_MESSAGE = 4;
const DISCORD_EPHEMERAL_FLAG = 64;

const DiscordOptionSchema = z.object({
  name: z.string(),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
});

const DiscordInteractionSchema = z.object({
  id: z.string().min(1),
  type: z.number().int(),
  channel_id: z.string().optional(),
  data: z
    .object({
      name: z.string().optional(),
      options: z.array(DiscordOptionSchema).optional(),
    })
    .optional(),
});

const OPERATION = "webhook:discord";

function commandToPrompt(
  name: string,
  options: Array<{ name: string; value?: string | number | boolean }>,
): string {
  const byName = new Map(
    options.map((opt) => [
      opt.name.toLowerCase(),
      String(opt.value ?? "").trim(),
    ]),
  );
  const normalized = name.toLowerCase();

  if (normalized === "balance" || normalized === "sodu") {
    const query = byName.get("account") ?? byName.get("name") ?? "";
    return query ? `số dư ${query}` : "số dư tất cả";
  }
  if (normalized === "debts" || normalized === "no") {
    const person = byName.get("person") ?? byName.get("name") ?? "";
    return person ? `công nợ ${person}` : "công nợ";
  }
  if (normalized === "cashback") {
    const card = byName.get("card") ?? byName.get("account") ?? "";
    return card ? `cashback ${card}` : "cashback";
  }
  if (normalized === "autopay") {
    const cycle = byName.get("cycle") ?? "";
    const cluster = byName.get("cluster") ?? "";
    return `autopay ${cycle} ${cluster}`.trim();
  }
  if (normalized === "txns") {
    const account = byName.get("account") ?? "";
    return account ? `giao dịch gần đây ${account}` : "giao dịch gần đây";
  }
  if (normalized === "butler") {
    return byName.get("prompt") ?? "tổng quan tài chính tháng này";
  }
  if (normalized === "wealth") {
    return byName.get("prompt") ?? "số dư đầu tư vàng";
  }
  if (normalized === "insurance") {
    return byName.get("prompt") ?? "danh sách bảo hiểm";
  }
  if (normalized === "ask" || normalized === "txn") {
    return byName.get("prompt") ?? byName.get("text") ?? "";
  }
  return byName.get("prompt") ?? normalized;
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  const rlHeaders = new Headers();
  const rl = checkRateLimit("webhook", getClientIdentifier(request, "discord"));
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
    const auth = await verifyDiscordWebhook(request, rawBody);
    if (!auth.ok) {
      return jsonError(auth.code, auth.message, {
        requestId,
        status: auth.status,
        headers: rlHeaders,
      });
    }

    const interaction = DiscordInteractionSchema.parse(JSON.parse(rawBody));

    if (interaction.type === DISCORD_PING) {
      return NextResponse.json(
        { type: DISCORD_RESPONSE_PONG },
        { status: 200, headers: rlHeaders },
      );
    }

    if (
      interaction.type !== DISCORD_APPLICATION_COMMAND ||
      !interaction.data?.name
    ) {
      return NextResponse.json(
        {
          type: DISCORD_RESPONSE_MESSAGE,
          data: {
            content: "Loại interaction chưa được hỗ trợ.",
            flags: DISCORD_EPHEMERAL_FLAG,
          },
        },
        { status: 200, headers: rlHeaders },
      );
    }

    const db = getServerContext();
    const existing = await db.repos.transactions.getIdempotency(
      OPERATION,
      interaction.id,
    );
    if (existing?.state === "completed" && existing.responseJson) {
      const stored = JSON.parse(existing.responseJson) as Record<
        string,
        unknown
      >;
      return NextResponse.json(stored, { status: 200, headers: rlHeaders });
    }

    const prompt = commandToPrompt(
      interaction.data.name,
      interaction.data.options ?? [],
    );
    const commandResult = await handleNaturalLanguageCommand(
      db.services,
      prompt,
      {
        allowWrites: true,
        dryRun: true,
      },
    );
    const content = formatCommandReply(commandResult);
    const responseBody = {
      type: DISCORD_RESPONSE_MESSAGE,
      data: {
        content,
        flags: DISCORD_EPHEMERAL_FLAG,
      },
    };

    await db.repos.transactions.saveIdempotency({
      operation: OPERATION,
      idempotencyKey: interaction.id,
      state: "completed",
      responseJson: JSON.stringify(responseBody),
    });

    return NextResponse.json(responseBody, { status: 200, headers: rlHeaders });
  } catch (err) {
    return mapErrorToResponse(err, requestId, rlHeaders);
  }
}
