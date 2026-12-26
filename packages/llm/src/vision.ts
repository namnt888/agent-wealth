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

export async function extractOcrDraftFromImage(
  options: ExtractOcrOptions,
): Promise<OcrDraft> {
  const apiUrl = (
    options.apiUrl !== undefined
      ? options.apiUrl
      : (process.env.AI_BASE_URL ??
        process.env.VISION_API_URL ??
        "https://integrate.api.nvidia.com/v1/chat/completions")
  ).trim();
  const apiKey = (
    options.apiKey ??
    process.env.AI_API_KEY ??
    process.env.VISION_API_KEY ??
    process.env.LLM_API_KEY ??
    ""
  ).trim();
  const model = (
    options.model ??
    process.env.AI_MODEL ??
    process.env.VISION_MODEL ??
    "nvidia/nemotron-3.5-super-vl-120b-a12b"
  ).trim();

  if (!apiUrl || !apiKey) {
    throw new VisionUnconfiguredError();
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const response = await fetchFn(apiUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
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
    throw new Error(`Vision API failed with HTTP ${response.status}`);
  }

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawContent = body.choices?.[0]?.message?.content;
  if (!rawContent) {
    throw new Error("Vision API returned empty content");
  }

  return OcrDraftSchema.parse(JSON.parse(rawContent));
}
