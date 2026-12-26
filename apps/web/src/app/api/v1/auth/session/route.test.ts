import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { createFinanceServices } from "@agent-wealth/domain";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  resetServerContextForTesting,
  setServerContextForTesting,
} from "../../../../../lib/db";
import { resetRateLimiterForTesting } from "../../../../../lib/rateLimit";
import { GET as balancesGet } from "../../balances/route";
import { POST as txnsPost } from "../../txns/route";
import {
  DELETE as sessionDelete,
  GET as sessionGet,
  POST as sessionPost,
} from "./route";

const READ_TOKEN = "session-test-read-token";
const WRITE_TOKEN = "session-test-write-token";
const SESSION_SECRET = "session-test-hmac-secret-12345";

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) return "";
  return setCookieHeader.split(";")[0]?.trim() ?? "";
}

describe("HttpOnly session cookie auth (/api/v1/auth/session)", () => {
  let closeDb: (() => void) | null = null;

  beforeEach(async () => {
    process.env.API_READ_TOKEN = READ_TOKEN;
    process.env.API_WRITE_TOKEN = WRITE_TOKEN;
    process.env.SESSION_SECRET = SESSION_SECRET;
    resetRateLimiterForTesting();

    const testDb = await createMigratedTestDb();
    closeDb = () => testDb.close();
    const repos = createRepositories(testDb.client);
    const services = createFinanceServices(repos);
    await repos.accounts.create({
      name: "VCB Salad",
      type: "bank",
      initialBalance: 10_000_000,
    });
    setServerContextForTesting({ client: testDb.client, repos, services });
  });

  afterEach(() => {
    resetServerContextForTesting();
    resetRateLimiterForTesting();
    closeDb?.();
    closeDb = null;
  });

  it("returns 200 authenticated:false on unauthenticated GET (zero 401 console noise)", async () => {
    const res = await sessionGet(
      new Request("http://localhost:3000/api/v1/auth/session"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data).toEqual({ authenticated: false, scope: null });
  });

  it("rejects invalid token on POST with 401", async () => {
    const res = await sessionPost(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: "nope-invalid" }),
      }),
    );
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("sets HttpOnly read-scoped cookie and enforces read-only boundary", async () => {
    const loginRes = await sessionPost(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: READ_TOKEN }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get("set-cookie");
    expect(setCookie).toContain("aw_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/");
    const cookiePair = extractCookiePair(setCookie);

    const statusRes = await sessionGet(
      new Request("http://localhost:3000/api/v1/auth/session", {
        headers: { cookie: cookiePair },
      }),
    );
    expect((await statusRes.json()).data.scope).toBe("read");

    const balRes = await balancesGet(
      new Request("http://localhost:3000/api/v1/balances", {
        headers: { cookie: cookiePair },
      }),
    );
    expect(balRes.status).toBe(200);

    const writeRes = await txnsPost(
      new Request("http://localhost:3000/api/v1/txns", {
        method: "POST",
        headers: { cookie: cookiePair, "content-type": "application/json" },
        body: JSON.stringify({
          amount: 100_000,
          type: "expense",
          account: "VCB Salad",
        }),
      }),
    );
    expect(writeRes.status).toBe(403);
  });

  it("grants write scope with write token, rejects tampered cookie, and clears on DELETE", async () => {
    const loginRes = await sessionPost(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: WRITE_TOKEN }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const cookiePair = extractCookiePair(loginRes.headers.get("set-cookie"));

    const writeRes = await txnsPost(
      new Request("http://localhost:3000/api/v1/txns", {
        method: "POST",
        headers: { cookie: cookiePair, "content-type": "application/json" },
        body: JSON.stringify({
          amount: 50_000,
          type: "expense",
          account: "VCB Salad",
          notes: "Coffee",
        }),
      }),
    );
    expect(writeRes.status).toBe(201);

    // Tampered cookie -> 401
    const tampered = `${cookiePair}tampered`;
    const badRes = await balancesGet(
      new Request("http://localhost:3000/api/v1/balances", {
        headers: { cookie: tampered },
      }),
    );
    expect(badRes.status).toBe(401);

    // DELETE clears cookie
    const delRes = await sessionDelete(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "DELETE",
      }),
    );
    expect(delRes.status).toBe(200);
    expect(delRes.headers.get("set-cookie")).toContain("Max-Age=0");
  });
});
