import { DB_DIALECT } from "@agent-wealth/db";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      dialect: DB_DIALECT,
      service: "agent-wealth",
    },
    { status: 200 },
  );
}
