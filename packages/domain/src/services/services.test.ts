import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { describe, expect, it } from "vitest";
import { DomainError } from "../schemas";
import { createFinanceServices } from "./index";

async function seedTestEnv() {
  const db = await createMigratedTestDb();
  const repos = createRepositories(db.client);
  const services = createFinanceServices(repos);

  const vcbSalad = await repos.accounts.create({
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
  const vpDiamondA = await repos.accounts.create({
    name: "VPBank Diamond Travel",
    type: "credit_card",
    creditLimit: 80_000_000,
  });
  const vpDiamondB = await repos.accounts.create({
    name: "VPBank Diamond World",
    type: "credit_card",
    creditLimit: 60_000_000,
  });
  const vibMax = await repos.accounts.create({
    name: "VIB Max",
    type: "credit_card",
    creditLimit: 200_000_000,
  });
  const tuan = await repos.people.create({
    name: "Tuan",
    label: "Tuấn",
  });
  await repos.agentAliases.upsert({
    alias: "vcb sig",
    targetType: "account",
    targetName: "VCB Visa Signature",
  });
  await repos.agentAliases.upsert({
    alias: "t",
    targetType: "person",
    targetName: "Tuan",
  });

  return {
    db,
    repos,
    services,
    accounts: { vcbSalad, vcbSig, vpDiamondA, vpDiamondB, vibMax },
    people: { tuan },
  };
}

describe("packages/domain services (in-memory SQLite integration)", () => {
  it("handles aliases, balances, debts, cashback, and credit card available_balance invariant", async () => {
    const { db, repos, services, accounts } = await seedTestEnv();
    try {
      // vcb sig alias resolves strictly to VCB Visa Signature
      const resolved = await services.resolveAlias({
        query: "vcb sig",
        targetType: "account",
      });
      expect(resolved.matches).toEqual(["VCB Visa Signature"]);

      // setAlias validates and persists canonical target
      const savedAlias = await services.setAlias({
        alias: "max",
        targetName: "VIB Max",
        targetType: "account",
      });
      expect(savedAlias.targetName).toBe("VIB Max");
      expect(await services.listAliases()).toHaveLength(3);

      // setAlias for person label
      const personAlias = await services.setAlias({
        alias: "anh tuan",
        targetName: "Tuấn",
        targetType: "person",
      });
      expect(personAlias.targetName).toBe("Tuan");
      expect(
        (
          await services.resolveAlias({
            query: "anh tuan",
            targetType: "person",
          })
        ).matches,
      ).toEqual(["Tuan"]);

      await expect(
        services.setAlias({ alias: "bad", targetName: "Nope Card" }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });

      // Spend on VCB Visa Signature for Tuấn via Shopee (auto Online Shopping category)
      const submitted = await services.submitTxn({
        amount: 2_000_000,
        type: "expense",
        account: "vcb sig",
        person: "t",
        shopSource: "Shopee",
        notes: "Headphones",
        occurredAt: "2026-12-10T10:00:00Z",
        cashbackSharePercent: 5,
        idempotencyKey: "idem-001",
      });
      expect(submitted.replayed).toBe(false);
      expect(submitted.transaction.finalPrice).toBe(1_900_000);
      expect(submitted.updatedAccount?.availableBalance).toBe(98_000_000);

      // Credit card available_balance equals remaining credit verbatim
      const cardBalances = await services.getBalances({
        search: "vcb sig",
        limit: 1,
      });
      expect(cardBalances).toHaveLength(1);
      expect(cardBalances[0]?.accountName).toBe("VCB Visa Signature");
      expect(cardBalances[0]?.availableBalance).toBe(98_000_000);

      // All balances & type filter
      expect(
        (await services.getBalances({ type: "bank" })).map(
          (a) => a.accountName,
        ),
      ).toEqual(["VCB Salad"]);

      // Debts resolution
      const debts = await services.getDebts({ person: "t" });
      expect(debts[0]?.netDebt).toBe(1_900_000);
      expect(debts[0]?.totalCashback).toBe(100_000);
      expect((await services.getDebts()).length).toBe(1);
      expect(await services.getDebts({ person: "nobody" })).toEqual([]);

      // Cashback resolution
      await repos.cashbackCycles.upsertCycle({
        accountId: accounts.vcbSig.id,
        cycleTag: "2026-12",
        virtualProfit: 250_000,
        cbMinSpend: 1_000_000,
        cbMaxBudget: 500_000,
      });
      const cb = await services.getCashback({ card: "vcb sig" });
      expect(cb[0]?.remainingCbCap).toBe(250_000);
      expect((await services.getCashback()).length).toBe(1);
      expect(await services.getCashback({ card: "missing" })).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("enforces auditBalances ambiguity, malformed money, delta = real - db, and hints", async () => {
    const { db, services, accounts } = await seedTestEnv();
    try {
      // Malformed money rejected
      await expect(
        services.auditBalances({
          claims: [{ label: "VCB Salad", real: "108,012,81" }],
        }),
      ).rejects.toMatchObject({ code: "MALFORMED_MONEY" });

      // vpbank diamond ambiguity rejected with candidates
      let ambErr: unknown;
      try {
        await services.auditBalances({
          claims: [{ label: "vpbank diamond", real: 10_000_000 }],
        });
      } catch (err) {
        ambErr = err;
      }
      expect(ambErr).toBeInstanceOf(DomainError);
      expect((ambErr as DomainError).code).toBe("AMBIGUOUS_MATCH");
      expect((ambErr as DomainError).details?.candidates).toEqual([
        "VPBank Diamond Travel",
        "VPBank Diamond World",
      ]);

      // Record a recent expense so hint matches delta
      await services.submitTxn({
        amount: 500_000,
        type: "expense",
        account: "VCB Salad",
        notes: "Coffee beans",
        occurredAt: new Date().toISOString(),
      });

      const audit = await services.auditBalances({
        claims: [
          { label: "VCB Salad", real: "50,000,000" },
          { accountId: accounts.vcbSig.id, real: 99_500_000 },
          { account: "VIB Max", real: 200_000_000 },
          { family: "VIB Max", real: 200_000_000 },
        ],
      });
      // VCB Salad DB = 49,500,000 → real - db = +500,000
      expect(audit[0]?.delta).toBe(500_000);
      expect(audit[0]?.dbField).toBe("own_balance");
      expect(audit[0]?.hint).toContain("Coffee beans");
      // Credit card uses available_balance
      expect(audit[1]?.dbField).toBe("available_balance");
      expect(audit[1]?.delta).toBe(-500_000);
      expect(audit[2]?.delta).toBe(0);
      expect(audit[3]?.delta).toBe(0);

      // Missing selectors throw typed errors
      await expect(
        services.auditBalances({ claims: [{ real: 100 }] }),
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
      await expect(
        services.auditBalances({
          claims: [{ accountId: "nope", real: 100 }],
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        services.auditBalances({
          claims: [{ account: "nope", real: 100 }],
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        services.auditBalances({
          claims: [{ family: "nope", real: 100 }],
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        services.auditBalances({
          claims: [{ label: "completely missing", real: 100 }],
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    } finally {
      db.close();
    }
  });

  it("enforces idempotency replay, duplicate skip, reconciliation lock, update, delete, refund, and bootstrap", async () => {
    const { db, repos, services, accounts } = await seedTestEnv();
    try {
      const occurredAt = new Date().toISOString();

      // 1) submitTxn + idempotency replay
      const first = await services.submitTxn({
        amount: 1_000_000,
        type: "expense",
        account: "VIB Max",
        person: "Tuan",
        notes: "Keyboard",
        occurredAt,
        cashbackSharePercent: 8,
        idempotencyKey: "key-abc",
      });
      const replay = await services.submitTxn({
        amount: 1_000_000,
        type: "expense",
        account: "VIB Max",
        person: "Tuan",
        notes: "Keyboard",
        occurredAt,
        idempotencyKey: "key-abc",
      });
      expect(replay.replayed).toBe(true);
      expect(replay.id).toBe(first.id);

      // 2) Duplicate guard blocks identical txn unless allowDuplicate=true
      await expect(
        services.submitTxn({
          amount: 1_000_000,
          type: "expense",
          account: "VIB Max",
          notes: "Keyboard",
          occurredAt,
        }),
      ).rejects.toMatchObject({ code: "DUPLICATE_TRANSACTION" });

      const forced = await services.submitTxn({
        amount: 1_000_000,
        type: "expense",
        account: "VIB Max",
        notes: "Keyboard",
        occurredAt,
        allowDuplicate: true,
        cashbackShareFixed: 50_000,
      });
      expect(forced.id).not.toBe(first.id);

      // Ambiguous/missing account or person on submitTxn
      await expect(
        services.submitTxn({
          amount: 100_000,
          type: "expense",
          account: "vpbank diamond",
        }),
      ).rejects.toMatchObject({ code: "AMBIGUOUS_MATCH" });
      await expect(
        services.submitTxn({
          amount: 100_000,
          type: "expense",
          account: "unknown card",
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        services.submitTxn({
          amount: 100_000,
          type: "expense",
          account: "VIB Max",
          person: "unknown person",
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });

      // Add cashback_entry to verify confirmRefund clears it
      await repos.transactions.insertCashbackEntry({
        transactionId: first.id,
        accountId: accounts.vibMax.id,
        amount: 80_000,
      });

      // 3) confirmRefund creates income refund txn, clears cashback on both, returns 2 real UUIDs
      const refund = await services.confirmRefund({
        originalTxnId: first.id,
        occurredAt,
      });
      expect(refund.originalTransactionId).toBe(first.id);
      expect(refund.refundTransactionId).not.toBe(first.id);
      expect(refund.clearedCashbackEntries).toBe(1);
      expect(refund.originalTransaction.subtype).toBe("refunded");
      expect(refund.originalTransaction.recon).toBe("refunded");
      expect(refund.originalTransaction.settlementStage).toBe("confirmed_paid");
      expect(refund.originalTransaction.cashbackSharePercent).toBe(0);
      expect(refund.originalTransaction.cashbackShareFixed).toBe(0);
      expect(refund.originalTransaction.finalPrice).toBe(1_000_000);
      expect(refund.originalTransaction.settlementRef).toBe(
        refund.refundTransactionId,
      );
      expect(refund.refundTransaction.type).toBe("income");
      expect(refund.refundTransaction.subtype).toBe("refunded");
      expect(refund.refundTransaction.recon).toBe("refunded");
      expect(refund.refundTransaction.settlementStage).toBe("confirmed_paid");
      expect(refund.refundTransaction.settlementRef).toBe(first.id);
      expect(refund.beforeBalance?.availableBalance).toBe(198_000_000);
      expect(refund.afterBalance?.availableBalance).toBe(199_000_000);

      // Cannot refund an income transaction or missing txn
      await expect(
        services.confirmRefund({ originalTxnId: refund.refundTransactionId }),
      ).rejects.toMatchObject({ code: "INVALID_STATE" });
      await expect(
        services.confirmRefund({ originalTxnId: "missing-txn" }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });

      // 4) updateTxn clears cashback when marked waiting_refund
      const updated = await services.updateTxn({
        txnId: forced.id,
        subtype: "waiting_refund",
        category: "Online Shopping",
        notes: "Awaiting seller refund",
      });
      expect(updated.transaction.cashbackShareFixed).toBe(0);
      expect(updated.transaction.finalPrice).toBe(1_000_000);

      // 5) buildViewsBootstrap zeroes computedSumBack/totalBack/profit for refunded/waiting_refund
      const bootstrap = await services.buildViewsBootstrap({ recentLimit: 20 });
      expect(bootstrap.dialect).toBe("sqlite");
      for (const tx of bootstrap.recentTransactions) {
        if (tx.subtype === "refunded" || tx.subtype === "waiting_refund") {
          expect(tx.computedSumBack).toBe(0);
          expect(tx.totalBack).toBe(0);
          expect(tx.profit).toBe(0);
        }
      }

      // 6) Reconciliation lock blocks update & delete unless overrideLock=true
      await repos.transactions.sealReconciliationCheckpoint({
        accountId: accounts.vibMax.id,
        checkpointAt: new Date(Date.now() + 60_000).toISOString(),
        reconciledBy: "qa",
      });
      await expect(
        services.updateTxn({ txnId: forced.id, notes: "Blocked" }),
      ).rejects.toMatchObject({ code: "RECONCILIATION_LOCKED" });
      await expect(
        services.deleteTxn({ txnId: forced.id }),
      ).rejects.toMatchObject({ code: "RECONCILIATION_LOCKED" });

      const deleted = await services.deleteTxn({
        txnId: forced.id,
        overrideLock: true,
      });
      expect(deleted.deleted.id).toBe(forced.id);
      expect(deleted.updatedAccount?.availableBalance).toBe(200_000_000);

      await expect(
        services.updateTxn({ txnId: "missing" }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        services.deleteTxn({ txnId: "missing" }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    } finally {
      db.close();
    }
  });

  it("handles child credit limit, bank cashback bootstrap profit, refund isSyncSheet=false, and card spent exclusion", async () => {
    const db = await createMigratedTestDb();
    const repos = createRepositories(db.client);
    const services = createFinanceServices(repos);
    try {
      const parent = await repos.accounts.create({
        name: "VPBank Diamond World",
        type: "credit_card",
        creditLimit: 270_000_000,
      });
      await db.client.execute({
        sql: `INSERT INTO accounts (id, name, type, parent_id, credit_limit, is_active)
              VALUES (?, ?, 'credit_card', ?, ?, 1)`,
        args: ["vp-child-dd", "VPBank Diamond Digital", parent.id, 90_000_000],
      });

      // Spend on parent card — child card with its own credit_limit must stay at 90M
      await services.submitTxn({
        amount: 20_000_000,
        type: "expense",
        account: "VPBank Diamond World",
        category: "Online Shopping",
        notes: "Parent purchase",
        persistedCycleTag: "2026-12",
      });
      const childBal = await services.getBalances({
        search: "VPBank Diamond Digital",
      });
      expect(childBal[0]?.effectiveCreditLimit).toBe(90_000_000);
      expect(childBal[0]?.availableBalance).toBe(90_000_000);

      // Seed 5% cashback rule for Online Shopping on parent card
      const onlineCat = await repos.categories.findByName("Online Shopping");
      expect(onlineCat).not.toBeNull();
      await db.client.execute({
        sql: `INSERT INTO cashback_rules (id, account_id, category_id, rate, is_excluded)
              VALUES (?, ?, ?, ?, 0)`,
        args: ["rule-vp-online", parent.id, onlineCat?.id ?? null, 0.05],
      });

      // Normal expense: bank cashback 5% of 10M = 500k, shared 2% = 200k => profit = 300k
      const normal = await services.submitTxn({
        amount: 10_000_000,
        type: "expense",
        account: "VPBank Diamond World",
        category: "Online Shopping",
        notes: "Normal cashback purchase",
        cashbackSharePercent: 2,
        persistedCycleTag: "2026-12",
      });

      // Refunded expense: excluded from spent_amount and sets isSyncSheet=false on both rows
      const toRefund = await services.submitTxn({
        amount: 5_000_000,
        type: "expense",
        account: "VPBank Diamond World",
        category: "Online Shopping",
        notes: "Cancelled order",
        cashbackSharePercent: 2,
        persistedCycleTag: "2026-12",
      });
      const refunded = await services.confirmRefund({
        originalTxnId: toRefund.id,
        occurredAt: "2026-12-20T10:00:00.000Z",
      });
      expect(refunded.originalTransaction.isSyncSheet).toBe(false);
      expect(refunded.refundTransaction.isSyncSheet).toBe(false);

      // Verify v_card_cycle_cashback excludes refunded purchase (20M + 10M = 30M, not 35M)
      const cb = await services.getCashback({ card: "VPBank Diamond World" });
      const dec = cb.find((r) => r.cycleTag === "2026-12");
      expect(dec?.spentAmount).toBe(30_000_000);
      expect(dec?.sharedCashback).toBe(200_000);

      // Verify buildViewsBootstrap reports bank cashback & net profit (500k - 200k = 300k)
      const boot = await services.buildViewsBootstrap({ recentLimit: 20 });
      const normalRow = boot.recentTransactions.find((r) => r.id === normal.id);
      expect(normalRow?.totalBack).toBe(500_000);
      expect(normalRow?.computedSumBack).toBe(200_000);
      expect(normalRow?.profit).toBe(300_000);

      const origRefundRow = boot.recentTransactions.find(
        (r) => r.id === toRefund.id,
      );
      expect(origRefundRow?.totalBack).toBe(0);
      expect(origRefundRow?.computedSumBack).toBe(0);
      expect(origRefundRow?.profit).toBe(0);
    } finally {
      db.close();
    }
  });
});
