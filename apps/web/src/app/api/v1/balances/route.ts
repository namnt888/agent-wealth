import { jsonOk, withApiRoute } from "../../../../lib/http";

export async function GET(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "read" },
    async ({ requestId, db }) => {
      const url = new URL(request.url);
      const type = url.searchParams.get("type")?.trim() || undefined;
      const search = url.searchParams.get("search")?.trim() || undefined;
      const limitParam = url.searchParams.get("limit");
      const limit = limitParam ? Number.parseInt(limitParam, 10) : undefined;

      const data = await db.services.getBalances({
        type,
        search,
        limit:
          limit !== undefined && Number.isFinite(limit) && limit > 0
            ? limit
            : undefined,
      });
      return jsonOk(data, { requestId });
    },
  );
}
