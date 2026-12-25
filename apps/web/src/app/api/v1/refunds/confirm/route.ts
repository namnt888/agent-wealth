import { ConfirmRefundInputSchema } from "@agent-wealth/domain";
import { jsonOk, readJsonBody, withApiRoute } from "../../../../../lib/http";

export async function POST(request: Request) {
  return withApiRoute(
    request,
    { scope: "write", rateLimitBucket: "write" },
    async ({ requestId, db }) => {
      const raw = (await readJsonBody(request)) as Record<string, unknown>;
      const headerKey = request.headers.get("idempotency-key")?.trim();
      const input = ConfirmRefundInputSchema.parse({
        ...raw,
        idempotencyKey:
          typeof raw?.idempotencyKey === "string" && raw.idempotencyKey.trim()
            ? raw.idempotencyKey
            : headerKey || undefined,
      });
      const result = await db.services.confirmRefund(input);
      return jsonOk(result, { requestId, status: 201 });
    },
  );
}
