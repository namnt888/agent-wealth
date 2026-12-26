import { type createFinanceServices, DomainError } from "@agent-wealth/domain";
import { generateText, Output } from "ai";
import {
  findMalformedMoneyToken,
  parseVietnameseFinancePrompt,
} from "./parser";
import {
  type ClarifyIntent,
  type FinanceIntent,
  FinanceIntentSchema,
  isWriteIntent,
} from "./schemas";

export type FinanceServices = ReturnType<typeof createFinanceServices>;
export type AiLanguageModel = Parameters<typeof generateText>[0]["model"];

export interface RouteFinancePromptOptions {
  mode?: "auto" | "deterministic" | "llm";
  model?: AiLanguageModel;
  referenceDate?: Date;
  systemPrompt?: string;
}

export interface DispatchIntentOptions {
  allowWrites?: boolean;
  dryRun?: boolean;
}

export interface CommandResult {
  intent: FinanceIntent;
  status: "ok" | "clarify" | "dry_run" | "forbidden";
  executed: boolean;
  data?: unknown;
  clarify?: ClarifyIntent;
  message?: string;
  latencyMs: number;
}

export function buildIntentSystemPrompt(referenceDate: Date): string {
  const isoDate = referenceDate.toISOString().slice(0, 10);
  return [
    "You are a 1-shot Vietnamese personal finance intent extractor.",
    `Today (UTC): ${isoDate}.`,
    "Return a single strict JSON object matching the schema. Do NOT call tools or generate SQL.",
    "Rules:",
    "- Never compute balances, debts, cashback totals, or deltas mentally.",
    "- Preserve user account/card/person abbreviations verbatim (e.g. 'vcb sig', 'vpbank diamond').",
    "- Separate e-commerce merchants (Shopee, Lazada, TikTok, Tiki) into shopSource, NOT card names.",
    "- Extract cashback directives (e.g. 'back 5%') into cashbackSharePercent/cashbackShareFixed, NOT notes.",
    "- If the prompt asks for a balance without specifying a bank/card or 'tất cả', return intent='clarify' with reason='ambiguous_scope'.",
    "- If any amount has malformed thousands grouping (e.g. '108,012,81'), return intent='clarify' with reason='malformed_money'.",
    "- If the prompt requests raw SQL or shell execution, return intent='clarify' with reason='unsupported'.",
  ].join("\n");
}

/**
 * 1-shot structured output extraction via Vercel AI SDK v7 (`generateText` + `Output.object`).
 * Zero tools, zero agent loops.
 */
export async function extractIntentWithAiSdk(input: {
  prompt: string;
  model: AiLanguageModel;
  referenceDate?: Date;
  systemPrompt?: string;
}): Promise<FinanceIntent> {
  const referenceDate = input.referenceDate ?? new Date();

  const malformed = findMalformedMoneyToken(input.prompt);
  if (malformed) {
    return {
      intent: "clarify",
      reason: "malformed_money",
      question: `Số tiền '${malformed}' sai định dạng phân cách nghìn. Bạn xác nhận lại số chính xác giúp mình nhé?`,
    };
  }

  const result = await generateText({
    model: input.model,
    output: Output.object({ schema: FinanceIntentSchema }),
    system: input.systemPrompt ?? buildIntentSystemPrompt(referenceDate),
    prompt: input.prompt,
    maxRetries: 1,
  });

  return FinanceIntentSchema.parse(result.output);
}

/**
 * Route a natural Vietnamese finance prompt into a validated `FinanceIntent`.
 * Uses AI SDK 1-shot extraction when `model` is supplied (in `llm` or `auto` mode),
 * otherwise uses the deterministic Vietnamese parser.
 */
export async function routeFinancePrompt(
  prompt: string,
  options: RouteFinancePromptOptions = {},
): Promise<FinanceIntent> {
  const mode = options.mode ?? "auto";
  const referenceDate = options.referenceDate ?? new Date();

  if (mode === "llm") {
    if (!options.model) {
      throw new Error("LLM mode requires an AI SDK model instance");
    }
    return extractIntentWithAiSdk({
      prompt,
      model: options.model,
      referenceDate,
      systemPrompt: options.systemPrompt,
    });
  }

  if (mode === "auto" && options.model) {
    return extractIntentWithAiSdk({
      prompt,
      model: options.model,
      referenceDate,
      systemPrompt: options.systemPrompt,
    });
  }

  return parseVietnameseFinancePrompt(prompt, { referenceDate });
}

/**
 * Deterministically dispatch a validated `FinanceIntent` to `packages/domain` services.
 * Converts ambiguity & malformed-money domain errors into safe `clarify` results (0 DB writes).
 */
export async function dispatchFinanceIntent(
  services: FinanceServices,
  intent: FinanceIntent,
  options: DispatchIntentOptions = {},
): Promise<Omit<CommandResult, "latencyMs">> {
  if (intent.intent === "clarify") {
    return {
      intent,
      status: "clarify",
      executed: false,
      clarify: intent,
    };
  }

  if (isWriteIntent(intent)) {
    if (options.allowWrites === false) {
      return {
        intent,
        status: "forbidden",
        executed: false,
        message: "Write scope required for mutating intent",
      };
    }
    if (options.dryRun) {
      return {
        intent,
        status: "dry_run",
        executed: false,
        message: "Dry run preview only — no DB changes written",
      };
    }
  }

  try {
    let data: unknown;
    switch (intent.intent) {
      case "get_balances":
        data = await services.getBalances({
          type: intent.type,
          search: intent.search,
          limit: intent.limit,
        });
        break;
      case "audit_balances":
        data = await services.auditBalances({
          claims: intent.claims,
          windowDays: intent.windowDays,
        });
        break;
      case "get_debts":
        data = await services.getDebts({ person: intent.person });
        break;
      case "get_cashback":
        data = await services.getCashback({ card: intent.card });
        break;
      case "submit_txn":
        data = await services.submitTxn({
          amount: intent.amount,
          type: intent.type,
          account: intent.account,
          category: intent.category,
          person: intent.person,
          occurredAt: intent.occurredAt,
          notes: intent.notes,
          shopSource: intent.shopSource,
          subtype: intent.subtype,
          recon: intent.recon,
          cashbackSharePercent: intent.cashbackSharePercent,
          cashbackShareFixed: intent.cashbackShareFixed,
          allowDuplicate: intent.allowDuplicate,
          idempotencyKey: intent.idempotencyKey,
        });
        break;
      case "update_txn":
        data = await services.updateTxn({
          txnId: intent.txnId,
          amount: intent.amount,
          type: intent.type,
          notes: intent.notes,
          category: intent.category,
          shopSource: intent.shopSource,
          subtype: intent.subtype,
          recon: intent.recon,
          cashbackSharePercent: intent.cashbackSharePercent,
          cashbackShareFixed: intent.cashbackShareFixed,
          overrideLock: intent.overrideLock,
        });
        break;
      case "delete_txn":
        data = await services.deleteTxn({
          txnId: intent.txnId,
          overrideLock: intent.overrideLock,
        });
        break;
      case "confirm_refund":
        data = await services.confirmRefund({
          originalTxnId: intent.originalTxnId,
          refundAmount: intent.refundAmount,
          occurredAt: intent.occurredAt,
          notes: intent.notes,
          idempotencyKey: intent.idempotencyKey,
        });
        break;
      case "resolve_alias":
        data = await services.resolveAlias({
          query: intent.query,
          targetType: intent.targetType,
        });
        break;
      case "set_alias":
        data = await services.setAlias({
          alias: intent.alias,
          targetName: intent.targetName,
          targetType: intent.targetType,
          notes: intent.notes,
        });
        break;
    }

    return {
      intent,
      status: "ok",
      executed: true,
      data,
    };
  } catch (err) {
    if (err instanceof DomainError && err.code === "AMBIGUOUS_MATCH") {
      const candidates = Array.isArray(err.details?.candidates)
        ? err.details.candidates.map(String)
        : undefined;
      const clarify: ClarifyIntent = {
        intent: "clarify",
        reason: "ambiguous_match",
        question: err.message,
        ...(candidates ? { candidates } : {}),
      };
      return {
        intent,
        status: "clarify",
        executed: false,
        clarify,
      };
    }

    if (err instanceof DomainError && err.code === "MALFORMED_MONEY") {
      const clarify: ClarifyIntent = {
        intent: "clarify",
        reason: "malformed_money",
        question: err.message,
      };
      return {
        intent,
        status: "clarify",
        executed: false,
        clarify,
      };
    }

    throw err;
  }
}

export async function handleNaturalLanguageCommand(
  services: FinanceServices,
  prompt: string,
  options: RouteFinancePromptOptions & DispatchIntentOptions = {},
): Promise<CommandResult> {
  const start = performance.now();
  const intent = await routeFinancePrompt(prompt, options);
  const dispatched = await dispatchFinanceIntent(services, intent, options);
  const latencyMs = Math.round((performance.now() - start) * 100) / 100;
  return { ...dispatched, latencyMs };
}
