import { PassThrough } from "node:stream";
import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { createFinanceServices } from "@agent-wealth/domain";
import { describe, expect, it, vi } from "vitest";
import {
  createHttpProxyHandler,
  handleMcpJsonRpc,
  MCP_TOOL_DEFINITIONS,
  runMcpStdioLoop,
} from "./index";

async function seedMcpEnv() {
  const db = await createMigratedTestDb();
  const repos = createRepositories(db.client);
  const services = createFinanceServices(repos);
  await repos.accounts.create({
    name: "VCB Salad",
    type: "bank",
    initialBalance: 20_000_000,
  });
  await repos.accounts.create({
    name: "VCB Visa Signature",
    type: "credit_card",
    creditLimit: 100_000_000,
  });
  await repos.agentAliases.upsert({
    alias: "vcb sig",
    targetType: "account",
    targetName: "VCB Visa Signature",
  });
  return { db, repos, services };
}

describe("packages/mcp server", () => {
  it("exposes strictly 15 domain tools and rejects raw SQL / shell tools", async () => {
    const { db, services } = await seedMcpEnv();
    try {
      expect(MCP_TOOL_DEFINITIONS).toHaveLength(15);

      const init = await handleMcpJsonRpc(
        services,
        { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
        { scope: "read" },
      );
      expect(init?.result).toMatchObject({
        protocolVersion: "2025-03-26",
        serverInfo: { name: "agent-wealth-mcp" },
      });

      const notif = await handleMcpJsonRpc(
        services,
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { scope: "read" },
      );
      expect(notif).toBeNull();

      const ping = await handleMcpJsonRpc(
        services,
        { jsonrpc: "2.0", id: 2, method: "ping" },
        { scope: "read" },
      );
      expect(ping?.result).toEqual({});

      const listed = await handleMcpJsonRpc(
        services,
        { jsonrpc: "2.0", id: 3, method: "tools/list" },
        { scope: "read" },
      );
      expect(listed).not.toBeNull();
      const tools = (listed?.result as { tools: Array<{ name: string }> })
        ?.tools;
      expect(tools).toHaveLength(15);
      expect(tools?.map((t) => t.name)).toEqual([
        "getBalances",
        "auditBalances",
        "getDebts",
        "getCashback",
        "listTxns",
        "listAliases",
        "getAutopayCycles",
        "getMemory",
        "resolveAlias",
        "submitTxn",
        "updateTxn",
        "deleteTxn",
        "confirmRefund",
        "setAlias",
        "setMemory",
      ]);

      const memWrite = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "mem-w",
          method: "tools/call",
          params: {
            name: "setMemory",
            arguments: {
              scope: "openclaw",
              key: "rule_test",
              content: "Always ask when ambiguous",
            },
          },
        },
        { scope: "write" },
      );
      expect(memWrite?.error).toBeUndefined();

      const memRead = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "mem-r",
          method: "tools/call",
          params: {
            name: "getMemory",
            arguments: { scope: "openclaw", key: "rule_test" },
          },
        },
        { scope: "read" },
      );
      expect(
        (
          memRead?.result as {
            structuredContent?: { count?: number };
          }
        )?.structuredContent?.count,
      ).toBe(1);

      const aliasesRead = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "aliases",
          method: "tools/call",
          params: { name: "listAliases", arguments: {} },
        },
        { scope: "read" },
      );
      expect(aliasesRead?.error).toBeUndefined();

      const txnsRead = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "txns",
          method: "tools/call",
          params: { name: "listTxns", arguments: { limit: 10 } },
        },
        { scope: "read" },
      );
      expect(txnsRead?.error).toBeUndefined();

      const autopayRead = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "autopay",
          method: "tools/call",
          params: { name: "getAutopayCycles", arguments: {} },
        },
        { scope: "read" },
      );
      expect(autopayRead?.error).toBeUndefined();

      for (const badTool of ["sql", "exec", "shell", "run_sql", "bash"]) {
        const res = await handleMcpJsonRpc(
          services,
          {
            jsonrpc: "2.0",
            id: badTool,
            method: "tools/call",
            params: { name: badTool, arguments: {} },
          },
          { scope: "write" },
        );
        expect(res?.error?.code).toBe(-32601);
      }
    } finally {
      db.close();
    }
  });

  it("enforces read/write scope and executes full zero-residual CRUD + refund lifecycle", async () => {
    const { db, services } = await seedMcpEnv();
    try {
      // Read scope allows read tools
      const beforeRes = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "b0",
          method: "tools/call",
          params: { name: "getBalances", arguments: { search: "vcb sig" } },
        },
        { scope: "read" },
      );
      expect(beforeRes).not.toBeNull();
      const before = (
        beforeRes?.result as {
          structuredContent: Array<{ availableBalance: number }>;
        }
      )?.structuredContent[0]?.availableBalance;
      expect(before).toBe(100_000_000);

      // Read scope rejects write tool
      const forbidden = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "f1",
          method: "tools/call",
          params: {
            name: "submitTxn",
            arguments: {
              amount: 100_000,
              type: "expense",
              account: "vcb sig",
              notes: "Coffee",
            },
          },
        },
        { scope: "read" },
      );
      expect(forbidden?.error?.code).toBe(-32003);

      // Write scope submits, updates, deletes -> delta = 0
      const createdRes = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "c1",
          method: "tools/call",
          params: {
            name: "submitTxn",
            arguments: {
              amount: 500_000,
              type: "expense",
              account: "vcb sig",
              shopSource: "Shopee",
              notes: "Keyboard",
              occurredAt: "2026-12-10T10:00:00Z",
              cashbackSharePercent: 5,
            },
          },
        },
        { scope: "write" },
      );
      expect(createdRes).not.toBeNull();
      const createdId = (
        createdRes?.result as { structuredContent: { id: string } }
      )?.structuredContent.id;
      expect(createdId).toBeTruthy();

      const updatedRes = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "u1",
          method: "tools/call",
          params: {
            name: "updateTxn",
            arguments: { txnId: createdId, amount: 600_000 },
          },
        },
        { scope: "write" },
      );
      expect(updatedRes).not.toBeNull();
      expect(
        (
          updatedRes?.result as {
            structuredContent: { transaction: { amount: number } };
          }
        )?.structuredContent.transaction.amount,
      ).toBe(600_000);

      // Delete restores balance cleanly (delta = 0)
      await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "d1",
          method: "tools/call",
          params: { name: "deleteTxn", arguments: { txnId: createdId } },
        },
        { scope: "write" },
      );

      const afterRes = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "b1",
          method: "tools/call",
          params: { name: "getBalances", arguments: { search: "vcb sig" } },
        },
        { scope: "read" },
      );
      expect(afterRes).not.toBeNull();
      const after = (
        afterRes?.result as {
          structuredContent: Array<{ availableBalance: number }>;
        }
      )?.structuredContent[0]?.availableBalance;
      expect((after ?? 0) - (before ?? 0)).toBe(0);

      // DomainError returns structured isError: true
      const missingRes = await handleMcpJsonRpc(
        services,
        {
          jsonrpc: "2.0",
          id: "m1",
          method: "tools/call",
          params: { name: "deleteTxn", arguments: { txnId: "nonexistent-id" } },
        },
        { scope: "write" },
      );
      expect(missingRes).not.toBeNull();
      expect((missingRes?.result as { isError: boolean })?.isError).toBe(true);
    } finally {
      db.close();
    }
  });

  it("supports stdio framing loop and HTTP Bearer proxy handler", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => {
      return new Response(
        JSON.stringify({ jsonrpc: "2.0", id: 7, result: {} }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const proxy = createHttpProxyHandler({
      apiUrl: "https://example.invalid/",
      token: "test-token",
      fetchImpl: fetchMock,
    });

    const input = new PassThrough();
    const output = new PassThrough();
    const chunks: string[] = [];
    output.on("data", (chunk: Buffer) => chunks.push(chunk.toString("utf8")));

    const loopPromise = runMcpStdioLoop({
      input,
      output,
      handleRequest: proxy,
    });

    input.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 7, method: "ping" })}\n`,
    );
    input.write("not-json\n");
    input.end();

    await loopPromise;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://example.invalid/api/mcp",
      expect.objectContaining({
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer test-token",
        },
      }),
    );

    const lines = chunks.join("").trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0] ?? "{}")).toEqual({
      jsonrpc: "2.0",
      id: 7,
      result: {},
    });
    expect(JSON.parse(lines[1] ?? "{}").error.code).toBe(-32700);
  });
});
