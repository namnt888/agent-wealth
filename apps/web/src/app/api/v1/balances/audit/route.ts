import { AuditBalancesInputSchema } from "@agent-wealth/domain";
import { jsonOk, readJsonBody, withApiRoute } from "../../../../../lib/http";

export async function POST(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "read" },
    async ({ requestId, db }) => {
      const raw = await readJsonBody(request);
      const input = AuditBalancesInputSchema.parse(raw);
      const data = await db.services.auditBalances(input);
      return jsonOk(data, { requestId });
    },
  );
}
