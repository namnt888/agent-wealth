import { jsonOk, withApiRoute } from "../../../../../lib/http";

export async function GET(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "read" },
    async ({ requestId, db }) => {
      const url = new URL(request.url);
      const rawLimit = url.searchParams.get("recentLimit");
      const parsed = rawLimit ? Number.parseInt(rawLimit, 10) : undefined;
      const recentLimit =
        parsed !== undefined && Number.isFinite(parsed) && parsed > 0
          ? Math.min(1000, parsed)
          : undefined;
      const data = await db.services.buildViewsBootstrap(
        recentLimit !== undefined ? { recentLimit } : undefined,
      );
      return jsonOk(data, { requestId });
    },
  );
}
