import { SubmitTxnInputSchema } from "@agent-wealth/domain";
import { jsonOk, readJsonBody, withApiRoute } from "../../../../lib/http";

export async function GET(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "read" },
    async ({ requestId, db }) => {
      const url = new URL(request.url);
      const limitParam = url.searchParams.get("limit");
      const parsed = limitParam ? Number.parseInt(limitParam, 10) : 50;
      const limit =
        Number.isFinite(parsed) && parsed > 0 ? Math.min(500, parsed) : 50;
      const data = await db.repos.transactions.listEnriched(limit);
      return jsonOk(data, { requestId });
    },
  );
}

export async function POST(request: Request) {
  return withApiRoute(
    request,
    { scope: "write", rateLimitBucket: "write" },
    async ({ requestId, db }) => {
      const raw = (await readJsonBody(request)) as Record<string, unknown>;
      const headerKey = request.headers.get("idempotency-key")?.trim();
      const input = SubmitTxnInputSchema.parse({
        ...raw,
        idempotencyKey:
          typeof raw?.idempotencyKey === "string" && raw.idempotencyKey.trim()
            ? raw.idempotencyKey
            : headerKey || undefined,
      });
      const result = await db.services.submitTxn(input);
      return jsonOk(result, {
        requestId,
        status: result.replayed ? 200 : 201,
      });
    },
  );
}
