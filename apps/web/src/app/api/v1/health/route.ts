import { DB_DIALECT } from "@agent-wealth/db";
import { NextResponse } from "next/server";
import { getServerContext, isDbConfigured } from "../../../../lib/db";
import { resolveRequestId } from "../../../../lib/http";

export async function GET(request?: Request) {
  const requestId = request ? resolveRequestId(request) : crypto.randomUUID();
  const baseHeaders = {
    "x-request-id": requestId,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  };

  if (!isDbConfigured()) {
    return NextResponse.json(
      {
        status: "ok",
        dialect: DB_DIALECT,
        service: "agent-wealth",
        requestId,
        db: {
          status: "unconfigured",
          dialect: DB_DIALECT,
          viewsOk: null,
        },
      },
      { status: 200, headers: baseHeaders },
    );
  }

  try {
    const { client } = getServerContext();
    await client.execute("SELECT 1 AS ok");
    const parityRes = await client.execute(
      "SELECT COUNT(*) AS cnt FROM v_account_available_balance",
    );
    const rawCount = parityRes.rows[0]?.cnt;
    const accountsCount = Number(rawCount ?? 0);

    return NextResponse.json(
      {
        status: "ok",
        dialect: DB_DIALECT,
        service: "agent-wealth",
        requestId,
        db: {
          status: "ok",
          dialect: DB_DIALECT,
          viewsOk: true,
          accountsCount: Number.isFinite(accountsCount) ? accountsCount : 0,
        },
      },
      { status: 200, headers: baseHeaders },
    );
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        dialect: DB_DIALECT,
        service: "agent-wealth",
        requestId,
        db: {
          status: "error",
          dialect: DB_DIALECT,
          viewsOk: false,
        },
      },
      { status: 503, headers: baseHeaders },
    );
  }
}
