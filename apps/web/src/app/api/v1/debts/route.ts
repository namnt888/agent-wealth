import { jsonOk, withApiRoute } from "../../../../lib/http";

export async function GET(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "read" },
    async ({ requestId, db }) => {
      const url = new URL(request.url);
      const person = url.searchParams.get("person")?.trim() || undefined;
      const data = await db.services.getDebts({ person });
      return jsonOk(data, { requestId });
    },
  );
}
