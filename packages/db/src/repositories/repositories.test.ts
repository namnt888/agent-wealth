import { describe, expect, it } from "vitest";
import { createMigratedTestDb } from "../testing/createTestDb";
import { createRepositories } from "./index";

describe("packages/db migrations & repositories", () => {
  it("applies SQLite migrations, enforces views, and supports all 8 repositories", async () => {
    const db = await createMigratedTestDb();
    try {
      const repos = createRepositories(db.client);

      // Seeded Balance Adjustment category
      const adjCat = await repos.categories.findByCode("balance_adjustment");
      expect(adjCat?.name).toBe("Balance Adjustment");

      // Accounts (bank + standalone card + family card)
      const vcb = await repos.accounts.create({
        name: "VCB Salad",
        type: "bank",
        initialBalance: 10_000_000,
      });
      const parentCard = await repos.accounts.create({
        name: "VIB Max",
        type: "credit_card",
        creditLimit: 100_000_000,
      });
      const childCard = await repos.accounts.create({
        name: "VIB Online 2in1",
        type: "credit_card",
        parentId: parentCard.id,
        creditLimit: 0,
      });
      expect(await repos.accounts.findByName("vcb salad")).toMatchObject({
        id: vcb.id,
      });

      const person = await repos.people.create({ name: "Tuan", label: "Tuấn" });
      const food = await repos.categories.create({
        name: "Food",
        code: "food",
        type: "expense",
      });

      // Normal expense on parent card + waiting_refund expense on child card
      const tx1 = await repos.transactions.insert({
        amount: 2_000_000,
        finalPrice: 1_840_000,
        type: "expense",
        accountId: parentCard.id,
        categoryId: food.id,
        personId: person.id,
        persistedCycleTag: "2026-12",
        debtCycleTag: "2026-12",
        cashbackSharePercent: 8,
        occurredAt: "2026-12-10T10:00:00Z",
        notes: "Dining",
      });
      const tx2 = await repos.transactions.insert({
        amount: 500_000,
        finalPrice: 500_000,
        type: "expense",
        accountId: childCard.id,
        categoryId: food.id,
        personId: person.id,
        persistedCycleTag: "2026-12",
        debtCycleTag: "2026-12",
        cashbackSharePercent: 10,
        subtype: "waiting_refund",
        occurredAt: "2026-12-11T10:00:00Z",
        notes: "Pending refund",
      });

      await repos.transactions.insertCashbackEntry({
        transactionId: tx1.id,
        accountId: parentCard.id,
        amount: 160_000,
      });
      expect(await repos.transactions.listCashbackEntries(tx1.id)).toHaveLength(
        1,
      );
      expect(await repos.transactions.clearCashbackEntries(tx1.id)).toBe(1);

      // Shared-limit family credit card balance
      const balances = await repos.accounts.listBalances({
        type: "credit_card",
      });
      const parentBal = balances.find((b) => b.accountId === parentCard.id);
      const childBal = balances.find((b) => b.accountId === childCard.id);
      expect(parentBal?.availableBalance).toBe(97_500_000);
      expect(childBal?.availableBalance).toBe(97_500_000);
      expect(parentBal?.isFamily).toBe(true);

      // Enriched view zeroes cashback for waiting_refund
      const enriched = await repos.transactions.listEnriched(10);
      const enrichedTx1 = enriched.find((t) => t.id === tx1.id);
      const enrichedTx2 = enriched.find((t) => t.id === tx2.id);
      expect(enrichedTx1?.computedSumBack).toBe(160_000);
      expect(enrichedTx2?.computedSumBack).toBe(0);

      // Debt view zeroes cashback for waiting_refund
      const debts = await repos.people.listCycleDebts({
        personNames: ["Tuan"],
      });
      expect(debts[0]?.totalCashback).toBe(160_000);

      // Cashback cycle repo + view
      await repos.cashbackCycles.upsertCycle({
        accountId: parentCard.id,
        cycleTag: "2026-12",
        virtualProfit: 300_000,
        cbMinSpend: 1_000_000,
        cbMaxBudget: 600_000,
      });
      await repos.cashbackCycles.upsertCycle({
        accountId: parentCard.id,
        cycleTag: "2026-12",
        virtualProfit: 320_000,
        cbMinSpend: 1_000_000,
        cbMaxBudget: 600_000,
      });
      const cbRows = await repos.cashbackCycles.listCardCycleCashback({
        accountNames: ["VIB Max"],
      });
      expect(cbRows[0]?.estCashback).toBe(320_000);
      expect(cbRows[0]?.remainingCbCap).toBe(280_000);
      expect(cbRows[0]?.sharedCashback).toBe(160_000);

      // Aliases
      await repos.agentAliases.upsert({
        alias: "vib m",
        targetType: "account",
        targetName: "VIB Max",
      });
      expect((await repos.agentAliases.findByAlias("VIB M"))?.targetName).toBe(
        "VIB Max",
      );
      expect(await repos.agentAliases.listAll()).toHaveLength(1);

      // Autopay cycles & items
      const cycle = await repos.cardAutopayCycles.upsertCycle({
        cycleMonth: "2026-12",
        clusterKey: "vib",
        clusterName: "VIB Cluster",
        sourceBankId: vcb.id,
        paymentDueDay: 25,
        dueDate: "2026-12-25",
        totalAmount: 2_500_000,
      });
      await repos.cardAutopayCycles.upsertItem({
        cycleId: cycle.id,
        cardAccountId: parentCard.id,
        statementAmount: 2_500_000,
      });
      expect(await repos.cardAutopayCycles.listPending("2026-12")).toHaveLength(
        1,
      );

      // Memories & episodes
      await repos.agentMemories.set({
        key: "pref",
        content: "always vnd",
      });
      expect((await repos.agentMemories.get("global", "pref"))?.content).toBe(
        "always vnd",
      );
      expect(await repos.agentMemories.listByScope("global")).toHaveLength(1);
      await repos.agentMemories.addEpisode({
        channel: "cli",
        summary: "smoke",
        entities: ["VCB Salad"],
      });
      expect(
        await repos.agentMemories.listEpisodes({ channel: "cli" }),
      ).toHaveLength(1);
      expect(await repos.agentMemories.delete("global", "pref")).toBe(true);

      // Reconciliation checkpoint locking
      const cpId = await repos.transactions.sealReconciliationCheckpoint({
        accountId: parentCard.id,
        checkpointAt: "2026-12-15T00:00:00Z",
        reconciledBy: "test",
      });
      expect(cpId).toBeTruthy();
      expect(await repos.transactions.isLockedByReconciliation(tx1)).toBe(true);

      // Automation repo: system settings
      expect(await repos.automation.getSystemSettings()).toBeNull();
      await repos.automation.saveSystemSettings(
        JSON.stringify({ salary: { enabled: true } }),
      );
      expect(await repos.automation.getSystemSettings()).toContain("salary");

      // Automation repo: services & due subscriptions + advance next_due
      const serviceId = await repos.automation.createService({
        name: "Google One",
        code: "google_one",
        pricePerCycle: 145_456,
        totalSlots: 4,
        accountId: vcb.id,
      });
      const subId = await repos.automation.createSubscription({
        serviceId,
        personId: person.id,
        accountId: vcb.id,
        slotNumber: 2,
        nextDue: "2026-12-01",
      });
      const dueBefore = await repos.automation.listDueSubscriptions(
        "2026-12-01",
        "2026-12",
      );
      expect(dueBefore).toHaveLength(1);
      expect(dueBefore[0]?.serviceName).toBe("Google One");
      expect(dueBefore[0]?.accountName).toBe("VCB Salad");
      expect(
        await repos.automation.advanceSubscriptionNextDue(subId, "2026-12-01"),
      ).toBe(true);
      await repos.transactions.insert({
        amount: 36_364,
        finalPrice: 36_364,
        type: "expense",
        subtype: "lent",
        accountId: vcb.id,
        categoryId: food.id,
        personId: person.id,
        persistedCycleTag: "2026-12",
        debtCycleTag: "2026-12",
        occurredAt: "2026-12-01T07:15:00+07:00",
        notes: "Google One 2026-12 (Slot 2/4)",
      });
      expect(
        await repos.automation.hasPostedNoteInMonth("Google One", "2026-12"),
      ).toBe(true);
      expect(
        await repos.automation.listDueSubscriptions("2026-12-01", "2026-12"),
      ).toHaveLength(0);

      // Automation repo: person sheet config & transactions
      await repos.automation.upsertDeployConfig({
        type: "people_sync",
        personId: person.id,
        sheetUrl: "https://script.google.com/macros/s/test-deploy/exec",
        spreadsheetUrl: "https://docs.google.com/spreadsheets/d/test/edit",
      });
      const sheetCfg = await repos.automation.findPersonSheetConfig("Tuấn");
      expect(sheetCfg?.gasUrl).toBe(
        "https://script.google.com/macros/s/test-deploy/exec",
      );
      expect(sheetCfg?.sheetMode).toBe("cycle");
      const sheetTxns = await repos.automation.listPersonSheetTransactions(
        person.id,
        "2026-12",
        "cycle",
      );
      expect(sheetTxns.length).toBeGreaterThanOrEqual(3);

      // Automation repo: bank mappings
      await repos.automation.upsertBankMapping({
        bankCode: "VCB",
        shortName: "Vietcombank",
        mbbName: "VCB - NHTMCP Ngoai Thuong Viet Nam",
        vibName: "NH TMCP Ngoai thuong Viet Nam (VCB)",
        aliases: ["vietcom"],
        exportBankType: "MBB",
        exportDisplayName: "VCB - NHTMCP Ngoai Thuong Viet Nam",
      });
      const mappings = await repos.automation.listBankMappings("MBB");
      expect(mappings).toHaveLength(1);
      expect(mappings[0]?.aliases).toEqual(["vietcom"]);
      expect(mappings[0]?.exportDisplayName).toBe(
        "VCB - NHTMCP Ngoai Thuong Viet Nam",
      );
    } finally {
      db.close();
    }
  });
});
