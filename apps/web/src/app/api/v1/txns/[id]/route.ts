import {
  DeleteTxnInputSchema,
  UpdateTxnInputSchema,
} from "@agent-wealth/domain";
import {
  ApiError,
  jsonOk,
  readJsonBody,
  readOptionalJsonBody,
  withApiRoute,
} from "../../../../../lib/http";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "read" },
    async ({ requestId, db }) => {
      const { id } = await context.params;
      const txn = await db.repos.transactions.findById(id);
      if (!txn) {
        throw new ApiError("NOT_FOUND", 404, `Transaction not found: '${id}'`);
      }
      return jsonOk(txn, { requestId });
    },
  );
}

export async function PATCH(request: Request, context: RouteContext) {
  return withApiRoute(
    request,
    { scope: "write", rateLimitBucket: "write" },
    async ({ requestId, db }) => {
      const { id } = await context.params;
      const raw = (await readJsonBody(request)) as Record<string, unknown>;
      const input = UpdateTxnInputSchema.parse({
        ...raw,
        txnId: id,
      });
      const result = await db.services.updateTxn(input);
      return jsonOk(result, { requestId });
    },
  );
}

export async function DELETE(request: Request, context: RouteContext) {
  return withApiRoute(
    request,
    { scope: "write", rateLimitBucket: "write" },
    async ({ requestId, db }) => {
      const { id } = await context.params;
      const url = new URL(request.url);
      const queryOverride = url.searchParams.get("overrideLock") === "true";
      const body = await readOptionalJsonBody(request);
      const input = DeleteTxnInputSchema.parse({
        txnId: id,
        overrideLock:
          body.overrideLock === true || queryOverride ? true : undefined,
      });
      const result = await db.services.deleteTxn(input);
      return jsonOk(result, { requestId });
    },
  );
}
