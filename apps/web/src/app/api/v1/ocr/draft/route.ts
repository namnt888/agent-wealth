import {
  computeImageHash,
  extractOcrDraftFromImage,
  matchInternalTransferByStk,
  type OcrDraft,
  VisionUnconfiguredError,
} from "@agent-wealth/llm";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  readJsonBody,
  withApiRoute,
} from "../../../../../lib/http";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_HASH_CACHE_SIZE = 200;

const OcrRequestSchema = z.object({
  imageBase64: z.string().min(1),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  fileName: z.string().max(200).optional(),
});

const seenImageHashes = new Set<string>();

function rememberImageHash(hash: string): boolean {
  const isDuplicate = seenImageHashes.has(hash);
  if (!isDuplicate) {
    if (seenImageHashes.size >= MAX_HASH_CACHE_SIZE) {
      const oldest = seenImageHashes.values().next().value;
      if (oldest) seenImageHashes.delete(oldest);
    }
    seenImageHashes.add(hash);
  }
  return isDuplicate;
}

export function resetOcrHashCacheForTesting(): void {
  seenImageHashes.clear();
}

type OcrExtractor = (input: {
  imageBase64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}) => Promise<OcrDraft>;

let extractorOverride: OcrExtractor | null = null;

export function setOcrExtractorForTesting(fn: OcrExtractor | null): void {
  extractorOverride = fn;
}

export async function POST(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "intent" },
    async ({ db, requestId, headers }) => {
      const parsed = OcrRequestSchema.parse(await readJsonBody(request));
      const cleanBase64 = parsed.imageBase64.replace(/^data:[^;]+;base64,/, "");
      const bytes = Buffer.from(cleanBase64, "base64");

      if (bytes.byteLength === 0) {
        return jsonError("VALIDATION_ERROR", "Empty image payload", {
          requestId,
          status: 400,
          headers,
        });
      }
      if (bytes.byteLength > MAX_IMAGE_BYTES) {
        return jsonError("VALIDATION_ERROR", "Image exceeds 4 MB limit", {
          requestId,
          status: 400,
          headers,
        });
      }

      const imageHash = computeImageHash(bytes);
      const duplicateImage = rememberImageHash(imageHash);

      let draft: OcrDraft;
      try {
        draft = extractorOverride
          ? await extractorOverride({
              imageBase64: cleanBase64,
              mimeType: parsed.mimeType,
            })
          : await extractOcrDraftFromImage({
              imageBase64: cleanBase64,
              mimeType: parsed.mimeType,
            });
      } catch (err) {
        if (err instanceof VisionUnconfiguredError) {
          return jsonError("VISION_UNCONFIGURED", err.message, {
            requestId,
            status: 503,
            headers,
          });
        }
        throw err;
      }

      const accounts = await db.repos.accounts.listActive();
      const stkMatch = matchInternalTransferByStk(draft, accounts);

      return jsonOk(
        {
          draft,
          isInternalTransfer: stkMatch.isInternalTransfer,
          matchedSourceAccount: stkMatch.matchedSourceAccount,
          matchedTargetAccount: stkMatch.matchedTargetAccount,
          imageHash,
          duplicateImage,
          confirm: false as const,
        },
        { requestId, headers },
      );
    },
  );
}
