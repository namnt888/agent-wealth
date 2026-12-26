import type { ViewsBootstrapPayload } from "@agent-wealth/domain";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  auditBalancesApi,
  isZeroCashbackTxn,
  mapBootstrapToSnapshot,
  projectLiveSnapshot,
} from "./financeApi";

function makeBootstrap(): ViewsBootstrapPayload {
  return {
    generatedAt: "2026-12-25T12:00:00.000Z",
    dialect: "sqlite",
    accounts: [
      {
        accountId: "acc-vib-max",
        accountName: "Vib Max",
        type: "credit_card",
        isActive: true,
        parentId: null,
        familyRootName: "Vib Max",
        isFamily: false,
        accountNumber: "1234",
        billingDay: 27,
        paymentDueDay: 22,
        cashbackType: "vib_max_elite",
        interestConfig: null,
        ownCreditLimit: 200_000_000,
        effectiveCreditLimit: 200_000_000,
        // Intentionally distinct from creditLimit - ownBalance to verify verbatim pass-through
        ownBalance: -1_500_000,
        availableBalance: 198_500_000,
      },
      {
        accountId: "acc-vcb-salad",
        accountName: "VCB Salad",
        type: "bank",
        isActive: true,
        parentId: null,
        familyRootName: "VCB Salad",
        isFamily: false,
        accountNumber: "5678",
        billingDay: null,
        paymentDueDay: null,
        cashbackType: null,
        interestConfig: null,
        ownCreditLimit: 0,
        effectiveCreditLimit: 0,
        ownBalance: 25_000_000,
        availableBalance: 25_000_000,
      },
    ],
    people: [
      {
        id: "person-tuan",
        name: "Tuan",
        label: "Tuấn",
        isActive: true,
        sheetUrl: null,
        repayAccountId: null,
      },
    ],
    debts: [],
    cashback: [
      {
        accountId: "acc-vib-max",
        accountName: "Vib Max",
        billingDay: 27,
        cashbackType: "vib_max_elite",
        cycleTag: "2026-12",
        spentAmount: 1_500_000,
        minSpendRequired: 10_000_000,
        isMinSpendMet: false,
        minSpendNeeded: 8_500_000,
        estCashback: 100_000,
        maxCashbackCap: 1_500_000,
        remainingCbCap: 1_400_000,
        sharedCashback: 50_000,
        netVolProfit: 50_000,
        realAwarded: 0,
      },
    ],
    pendingAutopay: [],
    recentTransactions: [
      {
        id: "txn-normal",
        amount: 1_000_000,
        type: "expense",
        accountId: "acc-vib-max",
        categoryId: "cat-1",
        personId: "person-tuan",
        occurredAt: "2026-12-10T10:00:00Z",
        notes: "Normal Shopee order",
        rawInput: null,
        status: "posted",
        createdAt: "2026-12-10T10:00:00Z",
        persistedCycleTag: "2026-12",
        cashbackSharePercent: 5,
        cashbackShareFixed: 0,
        shopId: null,
        shopSource: "Shopee",
        subtype: null,
        debtCycleTag: "2026-12",
        fromAccountId: null,
        finalPrice: 950_000,
        recon: null,
        reconStatus: "unreconciled",
        reconciledAt: null,
        reconciledBy: null,
        reconCheckpointId: null,
        notCalculateBalance: false,
        isSyncSheet: true,
        cancelledAt: null,
        idempotencyKey: null,
        settlementStage: "none",
        confirmedPaidAt: null,
        settlementRef: null,
        accountName: "Vib Max",
        accountType: "credit_card",
        personName: "Tuan",
        personLabel: "Tuấn",
        categoryName: "Online Shopping",
        categoryCode: "ONLINE",
        shopName: "Shopee",
        effectiveDebtCycle: "2026-12",
        computedSumBack: 50_000,
        totalBack: 100_000,
        profit: 50_000,
      },
      {
        id: "txn-waiting-refund",
        amount: 500_000,
        type: "expense",
        accountId: "acc-vib-max",
        categoryId: "cat-1",
        personId: null,
        occurredAt: "2026-12-12T10:00:00Z",
        notes: "Waiting refund item",
        rawInput: null,
        status: "posted",
        createdAt: "2026-12-12T10:00:00Z",
        persistedCycleTag: "2026-12",
        cashbackSharePercent: 10,
        cashbackShareFixed: 5000,
        shopId: null,
        shopSource: "Lazada",
        subtype: "waiting_refund",
        debtCycleTag: "2026-12",
        fromAccountId: null,
        finalPrice: 445_000,
        recon: "waiting_refund",
        reconStatus: "unreconciled",
        reconciledAt: null,
        reconciledBy: null,
        reconCheckpointId: null,
        notCalculateBalance: false,
        isSyncSheet: false,
        cancelledAt: null,
        idempotencyKey: null,
        settlementStage: "none",
        confirmedPaidAt: null,
        settlementRef: null,
        accountName: "Vib Max",
        accountType: "credit_card",
        personName: null,
        personLabel: null,
        categoryName: "Online Shopping",
        categoryCode: "ONLINE",
        shopName: "Lazada",
        effectiveDebtCycle: "2026-12",
        computedSumBack: 55_000,
        totalBack: 50_000,
        profit: 5_000,
      },
      {
        id: "txn-refunded",
        amount: 300_000,
        type: "income",
        accountId: "acc-vib-max",
        categoryId: "cat-refund",
        personId: null,
        occurredAt: "2026-12-15T10:00:00Z",
        notes: "Refund for item",
        rawInput: null,
        status: "posted",
        createdAt: "2026-12-15T10:00:00Z",
        persistedCycleTag: "2026-12",
        cashbackSharePercent: 0,
        cashbackShareFixed: 0,
        shopId: null,
        shopSource: "Lazada",
        subtype: "refunded",
        debtCycleTag: "2026-12",
        fromAccountId: null,
        finalPrice: 300_000,
        recon: "refunded",
        reconStatus: "unreconciled",
        reconciledAt: null,
        reconciledBy: null,
        reconCheckpointId: null,
        notCalculateBalance: false,
        isSyncSheet: false,
        cancelledAt: null,
        idempotencyKey: null,
        settlementStage: "confirmed_paid",
        confirmedPaidAt: "2026-12-15T10:00:00Z",
        settlementRef: "txn-waiting-refund",
        accountName: "Vib Max",
        accountType: "credit_card",
        personName: null,
        personLabel: null,
        categoryName: "Refund",
        categoryCode: "REFUND",
        shopName: "Lazada",
        effectiveDebtCycle: "2026-12",
        computedSumBack: 0,
        totalBack: 0,
        profit: 0,
      },
    ],
  };
}

describe("financeApi adapter invariants", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("detects waiting_refund, refunded, and cancelled rows for zero cashback", () => {
    expect(isZeroCashbackTxn({ subtype: "waiting_refund" })).toBe(true);
    expect(isZeroCashbackTxn({ recon: "refunded" })).toBe(true);
    expect(isZeroCashbackTxn({ cancelled_at: "2026-12-01T00:00:00Z" })).toBe(
      true,
    );
    expect(isZeroCashbackTxn({ status: "cancelled" })).toBe(true);
    expect(isZeroCashbackTxn({ status: "posted", type: "expense" })).toBe(
      false,
    );
  });

  it("preserves credit card available_balance verbatim and zeroes refund cashback", () => {
    const bootstrap = makeBootstrap();
    const snap = mapBootstrapToSnapshot(bootstrap);
    const vibRaw = snap.balances.find((b) => b.account_id === "acc-vib-max");
    expect(vibRaw?.available_balance).toBe(198_500_000);
    // Must NOT be credit_limit - own_balance (which would wrongly be 201_500_000)
    expect(vibRaw?.available_balance).not.toBe(
      (vibRaw?.effective_credit_limit ?? 0) - (vibRaw?.own_balance ?? 0),
    );

    const dashboard = projectLiveSnapshot(
      snap,
      { kind: "card", id: "acc-vib-max", name: "Vib Max" },
      "2026-12",
    );
    expect(dashboard.summary.availableBalance).toBe(198_500_000);

    const waiting = dashboard.transactions.find(
      (t) => t.id === "txn-waiting-refund",
    );
    expect(waiting).toBeDefined();
    expect(waiting?.cashbackAmount).toBe(0);
    expect(waiting?.realEstCardBack).toBe(0);
    expect(waiting?.profitAmount).toBe(0);
    expect(waiting?.backRate).toBe("0%");
    expect(waiting?.finalPrice).toBe(500_000);

    const refunded = dashboard.transactions.find(
      (t) => t.id === "txn-refunded",
    );
    expect(refunded?.cashbackAmount).toBe(0);
    expect(refunded?.realEstCardBack).toBe(0);
    expect(refunded?.profitAmount).toBe(0);
    expect(refunded?.statusLabel).toBe("Đã hoàn");
  });

  it("preserves Real - DB sign and surfaces AMBIGUOUS_MATCH candidates", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          data: [
            {
              label: "vcb sig",
              real: 99_000_000,
              db: 98_500_000,
              delta: 500_000,
              dbField: "available_balance",
              accounts: ["VCB Visa Signature"],
              lastPostedAt: null,
              hint: null,
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const okRes = await auditBalancesApi([
      { label: "vcb sig", real: "99,000,000" },
    ]);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.results[0]?.delta).toBe(500_000);
    }

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: false,
          error: {
            code: "AMBIGUOUS_MATCH",
            message: "Ambiguous match",
            details: { candidates: ["VCB Salad", "VCB Visa Signature"] },
          },
        }),
        { status: 409, headers: { "content-type": "application/json" } },
      ),
    );

    const ambRes = await auditBalancesApi([
      { label: "vcb", real: "50,000,000" },
    ]);
    expect(ambRes.ok).toBe(false);
    if (!ambRes.ok) {
      expect(ambRes.code).toBe("AMBIGUOUS_MATCH");
      expect(ambRes.candidates).toEqual(["VCB Salad", "VCB Visa Signature"]);
    }
  });
});
