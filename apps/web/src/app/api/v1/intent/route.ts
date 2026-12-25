import { handleNaturalLanguageCommand } from "@agent-wealth/llm";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  readJsonBody,
  withApiRoute,
} from "../../../../lib/http";

const IntentRequestSchema = z.object({
  prompt: z.string().min(1).max(2000),
  dryRun: z.boolean().optional(),
  referenceDate: z.string().datetime().optional(),
});

export async function POST(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "intent" },
    async ({ requestId, auth, db }) => {
      const raw = await readJsonBody(request);
      const body = IntentRequestSchema.parse(raw);

      const result = await handleNaturalLanguageCommand(
        db.services,
        body.prompt,
        {
          allowWrites: auth.scope === "write",
          dryRun: body.dryRun,
          referenceDate: body.referenceDate
            ? new Date(body.referenceDate)
            : undefined,
        },
      );

      if (result.status === "forbidden") {
        return jsonError(
          "FORBIDDEN",
          result.message ?? "Write scope required for mutating intent",
          {
            requestId,
            status: 403,
            details: { intent: result.intent },
          },
        );
      }

      return jsonOk(result, { requestId });
    },
  );
}
