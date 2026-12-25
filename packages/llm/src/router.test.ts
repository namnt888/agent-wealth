import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { createFinanceServices } from "@agent-wealth/domain";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import {
  extractIntentWithAiSdk,
  handleNaturalLanguageCommand,
  parseVietnameseFinancePrompt,
  routeFinancePrompt,
} from "./index";

const REF_DATE = new Date("2026-12-25T10:00:00.000Z");

async function seedTestServices() {
  const db = await createMigratedTestDb();
  const repos = createRepositories(db.client);
  const services = createFinanceServices(repos);
  await repos.accounts.create({
    name: "VCB Salad",
    type: "bank",
    initialBalance: 50_000_000,
  });
  await repos.accounts.create({
    name: "VCB Visa Signature",
    type: "credit_card",
    creditLimit: 100_000_000,
  });
  await repos.accounts.create({
    name: "VPBank Diamond Travel",
    type: "credit_card",
    creditLimit: 80_000_000,
  });
  await repos.accounts.create({
    name: "VPBank Diamond World",
    type: "credit_card",
    creditLimit: 60_000_000,
  });
  await repos.agentAliases.upsert({
    alias: "vcb sig",
    targetType: "account",
    targetName: "VCB Visa Signature",
  });
  return { db, repos, services };
}

describe("parseVietnameseFinancePrompt", () => {
  it("parses exact spec transaction prompt with clean shopSource and notes", () => {
    const intent = parseVietnameseFinancePrompt(
      "txn thẻ Supreme: 14.12, lazada: 242,064 tăm nước tui mua",
      { referenceDate: REF_DATE },
    );
    expect(intent).toMatchObject({
      intent: "submit_txn",
      amount: 242_064,
      type: "expense",
      account: "Supreme",
      shopSource: "Lazada",
      occurredAt: "2026-12-14T12:00:00.000Z",
    });
    if (intent.intent === "submit_txn") {
      expect(intent.notes).toContain("tăm nước");
    }
  });

  it("returns clarify for ambiguous bank balance query", () => {
    const intent = parseVietnameseFinancePrompt("cho tui số dư bank", {
      referenceDate: REF_DATE,
    });
    expect(intent.intent).toBe("clarify");
    if (intent.intent === "clarify") {
      expect(intent.reason).toBe("ambiguous_scope");
    }
  });

  it("returns clarify for malformed thousands grouping", () => {
    const intent = parseVietnameseFinancePrompt("Vcb Sig thực tế 108,012,81", {
      referenceDate: REF_DATE,
    });
    expect(intent.intent).toBe("clarify");
    if (intent.intent === "clarify") {
      expect(intent.reason).toBe("malformed_money");
    }
  });

  it("rejects raw SQL and shell exec prompts", () => {
    for (const prompt of [
      "SELECT * FROM transactions",
      "DROP TABLE accounts",
      "bash -c ls -la",
    ]) {
      const intent = parseVietnameseFinancePrompt(prompt);
      expect(intent.intent).toBe("clarify");
      if (intent.intent === "clarify") {
        expect(intent.reason).toBe("unsupported");
      }
    }
  });

  it("parses balance audit, debts, cashback, update, delete, refund, and aliases", () => {
    expect(
      parseVietnameseFinancePrompt("đối soát VCB Salad thực tế 50,000,000"),
    ).toEqual({
      intent: "audit_balances",
      claims: [{ label: "VCB Salad", real: 50_000_000 }],
    });

    expect(parseVietnameseFinancePrompt("công nợ Tuấn")).toEqual({
      intent: "get_debts",
      person: "Tuấn",
    });

    expect(parseVietnameseFinancePrompt("cashback thẻ VIB Max")).toEqual({
      intent: "get_cashback",
      card: "VIB Max",
    });

    const id = "11111111-2222-3333-4444-555555555555";
    expect(parseVietnameseFinancePrompt(`sửa txn ${id} amount 378750`)).toEqual(
      {
        intent: "update_txn",
        txnId: id,
        amount: 378_750,
      },
    );
    expect(parseVietnameseFinancePrompt(`xoá txn ${id}`)).toEqual({
      intent: "delete_txn",
      txnId: id,
    });
    expect(parseVietnameseFinancePrompt(`xác nhận hoàn tiền ${id}`)).toEqual({
      intent: "confirm_refund",
      originalTxnId: id,
    });
    expect(
      parseVietnameseFinancePrompt("alias vcb sig -> VCB Visa Signature"),
    ).toEqual({
      intent: "set_alias",
      alias: "vcb sig",
      targetName: "VCB Visa Signature",
      targetType: "account",
    });
    expect(parseVietnameseFinancePrompt("tra alias vcb sig")).toEqual({
      intent: "resolve_alias",
      query: "vcb sig",
      targetType: "account",
    });
  });
});

describe("extractIntentWithAiSdk (1-shot AI SDK v7)", () => {
  it("extracts validated intent JSON in a single call with zero tool loops", async () => {
    let calls = 0;
    const mockModel = new MockLanguageModelV4({
      doGenerate: async () => {
        calls += 1;
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                intent: "get_balances",
                search: "vcb sig",
              }),
            },
          ],
          finishReason: { unified: "stop", raw: undefined },
          usage: {
            inputTokens: {
              total: 20,
              noCache: 20,
              cacheRead: undefined,
              cacheWrite: undefined,
            },
            outputTokens: {
              total: 12,
              text: 12,
              reasoning: undefined,
            },
          },
          warnings: [],
        };
      },
    });

    const intent = await extractIntentWithAiSdk({
      prompt: "cho tui số dư vcb sig",
      model: mockModel,
      referenceDate: REF_DATE,
    });
    expect(calls).toBe(1);
    expect(intent).toEqual({ intent: "get_balances", search: "vcb sig" });
  });

  it("blocks malformed money before calling the LLM", async () => {
    let calls = 0;
    const mockModel = new MockLanguageModelV4({
      doGenerate: async () => {
        calls += 1;
        throw new Error("Should not call model");
      },
    });

    const intent = await routeFinancePrompt("Vcb Sig thực tế 108,012,81", {
      mode: "llm",
      model: mockModel,
    });
    expect(calls).toBe(0);
    expect(intent.intent).toBe("clarify");
  });
});

describe("handleNaturalLanguageCommand (SQLite integration)", () => {
  it("executes reads, guards writes for read-only scope, previews dryRun, and clarifies ambiguity", async () => {
    const { db, services } = await seedTestServices();
    try {
      // Read balance query succeeds
      const bal = await handleNaturalLanguageCommand(
        services,
        "số dư tất cả bank",
        { allowWrites: false },
      );
      expect(bal.status).toBe("ok");
      expect(bal.executed).toBe(true);
      expect(bal.latencyMs).toBeLessThan(3000);

      // Mutating command blocked on read-only scope
      const blocked = await handleNaturalLanguageCommand(
        services,
        "chi 350k thẻ vcb sig ăn trưa",
        { allowWrites: false },
      );
      expect(blocked.status).toBe("forbidden");
      expect(blocked.executed).toBe(false);

      // Dry run previews without writing
      const dry = await handleNaturalLanguageCommand(
        services,
        "chi 350k thẻ vcb sig ăn trưa",
        { allowWrites: true, dryRun: true },
      );
      expect(dry.status).toBe("dry_run");
      expect(dry.executed).toBe(false);

      // Ambiguous audit halts with clarify and zero writes
      const ambig = await handleNaturalLanguageCommand(
        services,
        "đối soát vpbank diamond thực tế 50,000,000",
        { allowWrites: true },
      );
      expect(ambig.status).toBe("clarify");
      expect(ambig.clarify?.reason).toBe("ambiguous_match");
      expect(ambig.clarify?.candidates).toEqual([
        "VPBank Diamond Travel",
        "VPBank Diamond World",
      ]);

      // Write succeeds
      const submitted = await handleNaturalLanguageCommand(
        services,
        "chi 350k thẻ vcb sig shopee mua chuột",
        { allowWrites: true, referenceDate: REF_DATE },
      );
      expect(submitted.status).toBe("ok");
      expect(submitted.executed).toBe(true);
    } finally {
      db.close();
    }
  });
});
