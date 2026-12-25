import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { createFinanceServices } from "@agent-wealth/domain";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  resetServerContextForTesting,
  setServerContextForTesting,
} from "../../../../lib/db";
import {
  resetRateLimiterForTesting,
  setRateLimitOverridesForTesting,
} from "../../../../lib/rateLimit";
import { GET as mcpGet, POST as mcpPost } from "../../mcp/route";
import { GET as aliasesGet, POST as aliasesPost } from "../aliases/route";
import { POST as auditPost } from "../balances/audit/route";
import { GET as balancesGet } from "../balances/route";
import { GET as cashbackGet } from "../cashback/route";
import { GET as debtsGet } from "../debts/route";
import { POST as intentPost } from "../intent/route";
import { POST as refundConfirmPost } from "../refunds/confirm/route";
import {
  DELETE as txnDelete,
  GET as txnGet,
  PATCH as txnPatch,
} from "../txns/[id]/route";
import { GET as txnsGet, POST as txnsPost } from "../txns/route";
import { GET as bootstrapGet } from "../views/bootstrap/route";

const READ_TOKEN = "test-read-token-abc";
const WRITE_TOKEN = "test-write-token-xyz";

function req(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Request {
  const headers = new Headers(options.headers);
  if (options.token !== null) {
    headers.set("authorization", `Bearer ${options.token ?? WRITE_TOKEN}`);
  }
  if (options.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  return new Request(`http://localhost:3000${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Next.js API gateway routes & E2E invariants", () => {
  let closeDb: (() => void) | null = null;
  let vcbSigId = "";

  beforeEach(async () => {
    process.env.API_READ_TOKEN = READ_TOKEN;
    process.env.API_WRITE_TOKEN = WRITE_TOKEN;
    resetRateLimiterForTesting();

    const testDb = await createMigratedTestDb();
    closeDb = () => testDb.close();
    const repos = createRepositories(testDb.client);
    const services = createFinanceServices(repos);

    await repos.accounts.create({
      name: "VCB Salad",
      type: "bank",
      initialBalance: 50_000_000,
    });
    const vcbSig = await repos.accounts.create({
      name: "VCB Visa Signature",
      type: "credit_card",
      creditLimit: 100_000_000,
      billingDay: 20,
    });
    vcbSigId = vcbSig.id;
    await repos.people.create({ name: "Tuan", label: "Tuấn" });
    await repos.agentAliases.upsert({
      alias: "vcb sig",
      targetType: "account",
      targetName: "VCB Visa Signature",
    });
    await repos.cashbackCycles.upsertCycle({
      accountId: vcbSig.id,
      cycleTag: "2026-12",
      virtualProfit: 100_000,
      cbMinSpend: 1_000_000,
      cbMaxBudget: 500_000,
    });

    setServerContextForTesting({ client: testDb.client, repos, services });
  });

  afterEach(() => {
    resetServerContextForTesting();
    resetRateLimiterForTesting();
    closeDb?.();
    closeDb = null;
  });

  it("enforces fail-closed Bearer auth scopes and rate limiting", async () => {
    // Missing token -> 401
    const unauth = await balancesGet(req("/api/v1/balances", { token: null }));
    expect(unauth.status).toBe(401);

    // Wrong token -> 401
    const badTok = await balancesGet(
      req("/api/v1/balances", { token: "wrong-token" }),
    );
    expect(badTok.status).toBe(401);

    // Read token on write route -> 403
    const forbidden = await txnsPost(
      req("/api/v1/txns", {
        method: "POST",
        token: READ_TOKEN,
        body: { amount: 100_000, type: "expense", account: "vcb sig" },
      }),
    );
    expect(forbidden.status).toBe(403);

    // Rate limit enforcement -> 429 with Retry-After
    setRateLimitOverridesForTesting({ read: { limit: 2, windowMs: 60_000 } });
    expect(
      (await balancesGet(req("/api/v1/balances", { token: READ_TOKEN })))
        .status,
    ).toBe(200);
    expect(
      (await balancesGet(req("/api/v1/balances", { token: READ_TOKEN })))
        .status,
    ).toBe(200);
    const limited = await balancesGet(
      req("/api/v1/balances", { token: READ_TOKEN }),
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
    expect(limited.headers.get("X-RateLimit-Remaining")).toBe("0");
  });

  it("executes full E2E CRUD zero-residual lifecycle (delta = 0 ₫)", async () => {
    const beforeRes = await balancesGet(
      req("/api/v1/balances?search=vcb%20sig", { token: READ_TOKEN }),
    );
    expect(beforeRes.status).toBe(200);
    const beforeBody = await beforeRes.json();
    const beforeAvail = beforeBody.data[0].availableBalance;
    expect(beforeAvail).toBe(100_000_000);

    // 1. Create txn (201)
    const createRes = await txnsPost(
      req("/api/v1/txns", {
        method: "POST",
        headers: { "Idempotency-Key": "e2e-crud-1" },
        body: {
          amount: 1_500_000,
          type: "expense",
          account: "vcb sig",
          person: "Tuấn",
          shopSource: "Shopee",
          notes: "Standing desk",
          occurredAt: "2026-12-10T10:00:00Z",
          cashbackSharePercent: 5,
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()).data;
    const txnId: string = created.id;
    expect(created.replayed).toBe(false);
    expect(created.updatedAccount.availableBalance).toBe(98_500_000);

    // 2. Replay same Idempotency-Key -> 200 replayed: true
    const replayRes = await txnsPost(
      req("/api/v1/txns", {
        method: "POST",
        headers: { "Idempotency-Key": "e2e-crud-1" },
        body: {
          amount: 1_500_000,
          type: "expense",
          account: "vcb sig",
          notes: "Standing desk",
          occurredAt: "2026-12-10T10:00:00Z",
        },
      }),
    );
    expect(replayRes.status).toBe(200);
    const replayed = (await replayRes.json()).data;
    expect(replayed.replayed).toBe(true);
    expect(replayed.id).toBe(txnId);

    // 3. Duplicate without key -> 409 DUPLICATE_TRANSACTION
    const dupRes = await txnsPost(
      req("/api/v1/txns", {
        method: "POST",
        body: {
          amount: 1_500_000,
          type: "expense",
          account: "vcb sig",
          notes: "Standing desk",
          occurredAt: "2026-12-10T10:00:00Z",
        },
      }),
    );
    expect(dupRes.status).toBe(409);
    expect((await dupRes.json()).error.code).toBe("DUPLICATE_TRANSACTION");

    // 4. Read single & list + debts + cashback + audit
    const getOne = await txnGet(req(`/api/v1/txns/${txnId}`), {
      params: Promise.resolve({ id: txnId }),
    });
    expect(getOne.status).toBe(200);
    expect((await txnsGet(req("/api/v1/txns?limit=10"))).status).toBe(200);

    const debtsBody = await (
      await debtsGet(req("/api/v1/debts?person=Tu%E1%BA%A5n"))
    ).json();
    expect(debtsBody.data[0].netDebt).toBe(1_425_000);

    const cbBody = await (
      await cashbackGet(req("/api/v1/cashback?card=vcb%20sig"))
    ).json();
    expect(cbBody.data[0].remainingCbCap).toBe(400_000);

    const auditBody = await (
      await auditPost(
        req("/api/v1/balances/audit", {
          method: "POST",
          token: READ_TOKEN,
          body: { claims: [{ label: "vcb sig", real: "99,000,000" }] },
        }),
      )
    ).json();
    expect(auditBody.data[0].delta).toBe(500_000);

    // 5. Update txn (PATCH)
    const patchRes = await txnPatch(
      req(`/api/v1/txns/${txnId}`, {
        method: "PATCH",
        body: { amount: 2_000_000, notes: "Standing desk v2" },
      }),
      { params: Promise.resolve({ id: txnId }) },
    );
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).data.updatedAccount.availableBalance).toBe(
      98_000_000,
    );

    // 6. Delete txn -> zero residual (delta = 0 ₫)
    const delRes = await txnDelete(
      req(`/api/v1/txns/${txnId}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: txnId }) },
    );
    expect(delRes.status).toBe(200);

    const afterBody = await (
      await balancesGet(req("/api/v1/balances?search=vcb%20sig"))
    ).json();
    const afterAvail = afterBody.data[0].availableBalance;
    expect(afterAvail - beforeAvail).toBe(0);
  });

  it("enforces refund zero-cashback invariant and returns 2 real UUIDs", async () => {
    const createRes = await txnsPost(
      req("/api/v1/txns", {
        method: "POST",
        body: {
          amount: 400_000,
          type: "expense",
          account: "vcb sig",
          shopSource: "Lazada",
          notes: "Water flosser",
          occurredAt: "2026-12-14T10:00:00Z",
          cashbackSharePercent: 5,
        },
      }),
    );
    const originalId: string = (await createRes.json()).data.id;

    const refundRes = await refundConfirmPost(
      req("/api/v1/refunds/confirm", {
        method: "POST",
        headers: { "Idempotency-Key": "ref-e2e-1" },
        body: { originalTxnId: originalId },
      }),
    );
    expect(refundRes.status).toBe(201);
    const refundData = (await refundRes.json()).data;
    expect(refundData.originalTransactionId).toBe(originalId);
    expect(refundData.refundTransactionId).toBeTruthy();
    expect(refundData.refundTransactionId).not.toBe(originalId);
    expect(refundData.afterBalance.availableBalance).toBe(100_000_000);

    const bootRes = await bootstrapGet(req("/api/v1/views/bootstrap"));
    expect(bootRes.status).toBe(200);
    const bootData = (await bootRes.json()).data;
    for (const row of bootData.recentTransactions) {
      expect(row.computedSumBack).toBe(0);
      expect(row.totalBack).toBe(0);
      expect(row.profit).toBe(0);
    }
    expect(
      bootData.accounts.find(
        (a: { accountId: string }) => a.accountId === vcbSigId,
      ).availableBalance,
    ).toBe(100_000_000);
  });

  it("handles aliases, intent router, and HTTP /api/mcp with strict zero-SQL enforcement", async () => {
    // Alias set + resolve
    const setRes = await aliasesPost(
      req("/api/v1/aliases", {
        method: "POST",
        body: { alias: "salad", targetName: "VCB Salad" },
      }),
    );
    expect(setRes.status).toBe(201);

    const resolveRes = await aliasesGet(
      req("/api/v1/aliases?query=salad", { token: READ_TOKEN }),
    );
    expect((await resolveRes.json()).data.matches).toEqual(["VCB Salad"]);

    // Intent: read token can query, cannot mutate (403)
    const intentRead = await intentPost(
      req("/api/v1/intent", {
        method: "POST",
        token: READ_TOKEN,
        body: { prompt: "cho tui số dư bank" },
      }),
    );
    expect(intentRead.status).toBe(200);
    expect((await intentRead.json()).data.status).toBe("clarify");

    const intentForbidden = await intentPost(
      req("/api/v1/intent", {
        method: "POST",
        token: READ_TOKEN,
        body: { prompt: "chi 200k thẻ vcb sig cafe" },
      }),
    );
    expect(intentForbidden.status).toBe(403);

    // MCP: GET -> 405
    expect((await mcpGet()).status).toBe(405);

    // MCP: notifications/initialized -> 202
    const notif = await mcpPost(
      req("/api/mcp", {
        method: "POST",
        token: READ_TOKEN,
        body: { jsonrpc: "2.0", method: "notifications/initialized" },
      }),
    );
    expect(notif.status).toBe(202);

    // MCP: tools/list -> 10 tools
    const listRes = await mcpPost(
      req("/api/mcp", {
        method: "POST",
        token: READ_TOKEN,
        body: { jsonrpc: "2.0", id: 1, method: "tools/list" },
      }),
    );
    const listJson = await listRes.json();
    expect(listJson.result.tools).toHaveLength(10);

    // MCP: read token cannot call submitTxn
    const mcpWriteBlocked = await mcpPost(
      req("/api/mcp", {
        method: "POST",
        token: READ_TOKEN,
        body: {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "submitTxn",
            arguments: { amount: 10000, type: "expense", account: "vcb sig" },
          },
        },
      }),
    );
    expect((await mcpWriteBlocked.json()).error.code).toBe(-32003);

    // MCP: write token cannot call raw SQL
    const mcpSqlBlocked = await mcpPost(
      req("/api/mcp", {
        method: "POST",
        token: WRITE_TOKEN,
        body: {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: {
            name: "executeSql",
            arguments: { sql: "SELECT * FROM transactions" },
          },
        },
      }),
    );
    expect((await mcpSqlBlocked.json()).error.code).toBe(-32601);
  });
});
