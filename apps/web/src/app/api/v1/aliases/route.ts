import { SetAliasInputSchema } from "@agent-wealth/domain";
import { jsonOk, readJsonBody, withApiRoute } from "../../../../lib/http";

export async function GET(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "read" },
    async ({ requestId, db }) => {
      const url = new URL(request.url);
      const query = url.searchParams.get("query")?.trim();
      if (query) {
        const targetTypeParam = url.searchParams.get("targetType");
        const targetType = targetTypeParam === "person" ? "person" : "account";
        const data = await db.services.resolveAlias({ query, targetType });
        return jsonOk(data, { requestId });
      }
      const data = await db.services.listAliases();
      return jsonOk(data, { requestId });
    },
  );
}

export async function POST(request: Request) {
  return withApiRoute(
    request,
    { scope: "write", rateLimitBucket: "write" },
    async ({ requestId, db }) => {
      const raw = await readJsonBody(request);
      const input = SetAliasInputSchema.parse(raw);
      const result = await db.services.setAlias(input);
      return jsonOk(result, { requestId, status: 201 });
    },
  );
}
