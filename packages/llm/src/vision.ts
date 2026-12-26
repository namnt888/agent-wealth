import { createHash } from "node:crypto";
import { z } from "zod";

export const OcrDraftSchema = z.object({
  amount: z.number().int().positive(),
  direction: z.enum(["expense", "income", "transfer"]),
  merchant: z.string().min(1).max(160).optional(),
  occurredAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  sourceAccountHint: z.string().max(120).optional(),
  targetAccountHint: z.string().max(120).optional(),
  sourceStk: z.string().max(40).optional(),
  targetStk: z.string().max(40).optional(),
  confidence: z.number().min(0).max(1),
  notes: z.string().max(300).optional(),
});

export type OcrDraft = z.infer<typeof OcrDraftSchema>;

export interface AccountStkCandidate {
  id: string;
  name: string;
  type: string;
  accountNumber: string | null;
}

export interface StkMatchResult {
  isInternalTransfer: boolean;
  matchedSourceAccount: AccountStkCandidate | null;
  matchedTargetAccount: AccountStkCandidate | null;
}

export function computeImageHash(buffer: Uint8Array): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function normalizeDigits(value: string | null | undefined): string {
  if (!value) return "";
  return value.replace(/\D/g, "");
}

function findAccountByStk(
  stk: string | undefined,
  accounts: readonly AccountStkCandidate[],
): AccountStkCandidate | null {
  const query = normalizeDigits(stk);
  if (query.length < 4) return null;

  // Exact normalized digits first
  const exact = accounts.find(
    (acc) => normalizeDigits(acc.accountNumber) === query,
  );
  if (exact) return exact;

  // Last-4 suffix fallback only when unambiguous
  const last4 = query.slice(-4);
  const suffixMatches = accounts.filter((acc) => {
    const num = normalizeDigits(acc.accountNumber);
    return num.length >= 4 && num.endsWith(last4);
  });
  return suffixMatches.length === 1 ? (suffixMatches[0] ?? null) : null;
}

export function matchInternalTransferByStk(
  draft: Pick<OcrDraft, "sourceStk" | "targetStk" | "direction">,
  accounts: readonly AccountStkCandidate[],
): StkMatchResult {
  const matchedSourceAccount = findAccountByStk(draft.sourceStk, accounts);
  const matchedTargetAccount = findAccountByStk(draft.targetStk, accounts);
  const isInternalTransfer =
    Boolean(matchedSourceAccount && matchedTargetAccount) &&
    matchedSourceAccount?.id !== matchedTargetAccount?.id;

  return {
    isInternalTransfer,
    matchedSourceAccount,
    matchedTargetAccount,
  };
}

export class VisionUnconfiguredError extends Error {
  constructor() {
    super(
      "Vision OCR provider is not configured (set VISION_API_URL and VISION_API_KEY or LLM_API_KEY)",
    );
    this.name = "VisionUnconfiguredError";
  }
}

export interface ExtractOcrOptions {
  imageBase64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  fetchImpl?: typeof fetch;
  apiUrl?: string;
  apiKey?: string;
  model?: string;
}

export interface VisionProviderConfig {
  name: string;
  apiUrl: string;
  apiKey: string;
  model: string;
}

export function resolveVisionProviders(
  options: Pick<ExtractOcrOptions, "apiUrl" | "apiKey" | "model"> = {},
): VisionProviderConfig[] {
  // Explicit direct override mode (used in unit tests and custom callers).
  if (
    options.apiUrl !== undefined ||
    options.apiKey !== undefined ||
    options.model !== undefined
  ) {
    const apiUrl = (
      options.apiUrl !== undefined
        ? options.apiUrl
        : (process.env.AI_BASE_URL ??
          process.env.VISION_API_URL ??
          "https://integrate.api.nvidia.com/v1/chat/completions")
    ).trim();
    const apiKey = (
      options.apiKey !== undefined
        ? options.apiKey
        : (process.env.AI_API_KEY ??
          process.env.VISION_API_KEY ??
          process.env.LLM_API_KEY ??
          "")
    ).trim();
    const model = (
      options.model ??
      process.env.AI_MODEL ??
      process.env.VISION_MODEL ??
      "nvidia/nemotron-3.5-super-vl-120b-a12b"
    ).trim();
    return apiUrl && apiKey ? [{ name: "custom", apiUrl, apiKey, model }] : [];
  }

  const providers: VisionProviderConfig[] = [];
  const primaryKey = (
    process.env.AI_API_KEY ??
    process.env.VISION_API_KEY ??
    process.env.LLM_API_KEY ??
    ""
  ).trim();
  if (primaryKey) {
    providers.push({
      name: "primary",
      apiUrl: (
        process.env.AI_BASE_URL ??
        process.env.VISION_API_URL ??
        "https://integrate.api.nvidia.com/v1/chat/completions"
      ).trim(),
      apiKey: primaryKey,
      model: (
        process.env.AI_MODEL ??
        process.env.VISION_MODEL ??
        "nvidia/nemotron-3.5-super-vl-120b-a12b"
      ).trim(),
    });
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (geminiKey) {
    providers.push({
      name: "gemini",
      apiUrl:
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      apiKey: geminiKey,
      model: "gemini-2.5-flash",
    });
  }

  const groqKey = process.env.GROQ_API_KEY?.trim() ?? "";
  if (groqKey) {
    providers.push({
      name: "groq",
      apiUrl: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      model: "meta-llama/llama-4-scout-17b-16e-instruct",
    });
  }

  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() ?? "";
  if (openRouterKey) {
    providers.push({
      name: "openrouter",
      apiUrl: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: openRouterKey,
      model: "nvidia/nemotron-nano-12b-v2-vl:free",
    });
  }

  return providers;
}

async function callVisionProvider(
  provider: VisionProviderConfig,
  options: Pick<ExtractOcrOptions, "imageBase64" | "mimeType">,
  fetchFn: typeof fetch,
): Promise<OcrDraft> {
  const response = await fetchFn(provider.apiUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            'Extract Vietnamese bank transfer or receipt fields strictly as JSON: {"amount": integer VND, "direction": "expense"|"income"|"transfer", "merchant"?: string, "occurredAt"?: "YYYY-MM-DD", "sourceAccountHint"?: string, "targetAccountHint"?: string, "sourceStk"?: string, "targetStk"?: string, "confidence": 0..1, "notes"?: string}. Never include card numbers, CVV, or OTP.',
        },
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:${options.mimeType};base64,${options.imageBase64}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Vision API (${provider.name}) failed with HTTP ${response.status}`,
    );
  }

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawContent = body.choices?.[0]?.message?.content;
  if (!rawContent) {
    throw new Error(`Vision API (${provider.name}) returned empty content`);
  }

  return OcrDraftSchema.parse(JSON.parse(rawContent));
}

export async function extractOcrDraftFromImage(
  options: ExtractOcrOptions,
): Promise<OcrDraft> {
  const providers = resolveVisionProviders(options);
  if (providers.length === 0) {
    throw new VisionUnconfiguredError();
  }

  const fetchFn = options.fetchImpl ?? fetch;
  let lastError: unknown;
  for (const provider of providers) {
    try {
      return await callVisionProvider(provider, options, fetchFn);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("All Vision OCR providers failed");
}
