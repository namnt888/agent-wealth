import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST } from "./route";

const BOT_TOKEN = "123456:TEST_TELEGRAM_BOT_TOKEN";
const OWNER_ID = "99887766";

function buildInitData(
  userId: string,
  authDateSec: number,
  token = BOT_TOKEN,
): string {
  const params = new URLSearchParams({
    auth_date: String(authDateSec),
    query_id: "AAEAAAE",
    user: JSON.stringify({ id: Number(userId), first_name: "Rei" }),
  });
  const entries: string[] = [];
  params.forEach((v, k) => {
    entries.push(`${k}=${v}`);
  });
  entries.sort();
  const secretKey = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secretKey)
    .update(entries.join("\n"))
    .digest("hex");
  params.set("hash", hash);
  return params.toString();
}

describe("POST /api/v1/auth/telegram-miniapp", () => {
  beforeEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
    process.env.TELEGRAM_OWNER_USER_ID = OWNER_ID;
    process.env.SESSION_SECRET = "test-session-secret-0123456789";
  });

  afterEach(() => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_OWNER_USER_ID;
    delete process.env.SESSION_SECRET;
  });

  it("issues HttpOnly aw_session cookie for valid allowlisted owner initData", async () => {
    const initData = buildInitData(OWNER_ID, Math.floor(Date.now() / 1000));
    const res = await POST(
      new Request(
        "https://agent-wealth.vercel.app/api/v1/auth/telegram-miniapp",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ initData }),
        },
      ),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("aw_session=");
    expect(res.headers.get("set-cookie")).toContain("HttpOnly");
  });

  it("rejects unauthorized user id with 403", async () => {
    const initData = buildInitData("11223344", Math.floor(Date.now() / 1000));
    const res = await POST(
      new Request(
        "https://agent-wealth.vercel.app/api/v1/auth/telegram-miniapp",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ initData }),
        },
      ),
    );
    expect(res.status).toBe(403);
  });

  it("rejects forged HMAC signature and stale auth_date with 401", async () => {
    const forged = buildInitData(
      OWNER_ID,
      Math.floor(Date.now() / 1000),
      "wrong-bot-token",
    );
    const badSig = await POST(
      new Request(
        "https://agent-wealth.vercel.app/api/v1/auth/telegram-miniapp",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ initData: forged }),
        },
      ),
    );
    expect(badSig.status).toBe(401);

    const stale = buildInitData(OWNER_ID, Math.floor(Date.now() / 1000) - 600);
    const staleRes = await POST(
      new Request(
        "https://agent-wealth.vercel.app/api/v1/auth/telegram-miniapp",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ initData: stale }),
        },
      ),
    );
    expect(staleRes.status).toBe(401);
  });
});
