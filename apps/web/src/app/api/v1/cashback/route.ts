import { jsonOk, withApiRoute } from "../../../../lib/http";

export async function GET(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "read" },
    async ({ requestId, db }) => {
      const url = new URL(request.url);
      const card = url.searchParams.get("card")?.trim() || undefined;
      const data = await db.services.getCashback({ card });
      return jsonOk(data, { requestId });
    },
  );
}
