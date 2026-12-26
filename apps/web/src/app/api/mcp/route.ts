import { handleMcpJsonRpc } from "@agent-wealth/mcp";
import { NextResponse } from "next/server";
import { readJsonBody, withApiRoute } from "../../../lib/http";

export async function POST(request: Request) {
  return withApiRoute(
    request,
    { scope: "read", rateLimitBucket: "mcp", rawResponse: true },
    async ({ auth, db }) => {
      const payload = await readJsonBody(request);
      const result = await handleMcpJsonRpc(db.services, payload, {
        scope: auth.scope,
      });
      if (result === null) {
        return new NextResponse(null, { status: 202 });
      }
      return NextResponse.json(result, { status: 200 });
    },
  );
}

export async function GET() {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: null,
      error: {
        code: -32600,
        message: "Method not allowed; use POST for MCP JSON-RPC requests",
      },
    },
    { status: 405, headers: { Allow: "POST" } },
  );
}
