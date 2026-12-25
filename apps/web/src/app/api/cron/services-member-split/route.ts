import {
  buildPersonSheetRecords,
  createGasClient,
  type GasSyncResult,
} from "@agent-wealth/integrations";
import { z } from "zod";
import {
  authenticateCronRequest,
  getVietnamDateParts,
} from "../../../../lib/cronAuth";
import { getServerContext } from "../../../../lib/db";
import {
  jsonError,
  jsonOk,
  mapErrorToResponse,
  readOptionalJsonBody,
  resolveRequestId,
} from "../../../../lib/http";
import {
  applyRateLimitHeaders,
  checkRateLimit,
  getClientIdentifier,
} from "../../../../lib/rateLimit";

const MemberSplitBodySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  dryRun: z.boolean().optional(),
  syncSheet: z.boolean().optional(),
  executionId: z.string().min(1).max(128).optional(),
});

const OPERATION = "cron:services-member-split";

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  const auth = authenticateCronRequest(request);
  if (!auth.ok) {
    return jsonError(auth.code, auth.message, {
      requestId,
      status: auth.status,
    });
  }

  const rlHeaders = new Headers();
  const rl = checkRateLimit("cron", getClientIdentifier(request, "cron"));
  applyRateLimitHeaders(rlHeaders, rl);
  if (!rl.allowed) {
    return jsonError("RATE_LIMITED", "Rate limit exceeded", {
      requestId,
      status: 429,
      headers: rlHeaders,
    });
  }

  try {
    const raw = await readOptionalJsonBody(request);
    const body = MemberSplitBodySchema.parse(raw);
    const vn = getVietnamDateParts(body.date);
    const executionKey = body.executionId ?? vn.cycleMonth;
    const db = getServerContext();

    if (!body.dryRun) {
      const existing = await db.repos.transactions.getIdempotency(
        OPERATION,
        executionKey,
      );
      if (existing?.state === "completed" && existing.responseJson) {
        const stored = JSON.parse(existing.responseJson) as Record<
          string,
          unknown
        >;
        return jsonOk(
          { ...stored, idempotentReplay: true },
          { requestId, headers: rlHeaders },
        );
      }
    }

    const dueSlots = await db.repos.automation.listDueSubscriptions(
      vn.isoDate,
      vn.cycleMonth,
    );

    const planned = dueSlots.map((slot) => ({
      subscriptionId: slot.subscriptionId,
      serviceName: slot.serviceName,
      slot: `${slot.slotNumber}/${slot.totalSlots}`,
      personName: slot.personName,
      accountName: slot.accountName,
      amount: Math.round(slot.pricePerCycle / Math.max(1, slot.totalSlots)),
      note: `${slot.serviceName} ${vn.cycleMonth} (Slot ${slot.slotNumber}/${slot.totalSlots})`,
    }));

    if (body.dryRun) {
      return jsonOk(
        {
          runDate: vn.isoDate,
          cycleMonth: vn.cycleMonth,
          executionKey,
          dryRun: true,
          idempotentReplay: false,
          dueCount: planned.length,
          created: planned,
          sheetSyncs: {},
        },
        { requestId, headers: rlHeaders },
      );
    }

    const created: Array<{
      subscriptionId: string;
      transactionId: string;
      personName: string | null;
      amount: number;
      note: string;
      advanced: boolean;
    }> = [];
    const affectedPeople = new Set<string>();

    for (const item of planned) {
      const res = await db.services.submitTxn({
        amount: item.amount,
        type: "expense",
        subtype: "lent",
        account: item.accountName,
        category: "Bills & Utilities",
        person: item.personName ?? undefined,
        shopSource: item.serviceName,
        notes: item.note,
        occurredAt: `${vn.isoDate}T07:15:00+07:00`,
        cashbackSharePercent: 0,
        cashbackShareFixed: 0,
        persistedCycleTag: vn.cycleMonth,
        debtCycleTag: vn.cycleMonth,
        idempotencyKey: `services-cron:${vn.cycleMonth}:${item.subscriptionId}`,
      });
      const advanced = await db.repos.automation.advanceSubscriptionNextDue(
        item.subscriptionId,
        vn.isoDate,
      );
      created.push({
        subscriptionId: item.subscriptionId,
        transactionId: res.transaction.id,
        personName: item.personName,
        amount: item.amount,
        note: item.note,
        advanced,
      });
      if (item.personName) {
        affectedPeople.add(item.personName);
      }
    }

    // Sync Google Sheet at most once per affected person (anti-loop invariant).
    const sheetSyncs: Record<
      string,
      GasSyncResult | { status: "skipped"; reason: string }
    > = {};
    if (body.syncSheet !== false && affectedPeople.size > 0) {
      const gasClient = createGasClient({
        sharedSecret: process.env.GAS_SHEET_SHARED_SECRET,
      });
      for (const personName of [...affectedPeople].sort()) {
        const cfg = await db.repos.automation.findPersonSheetConfig(personName);
        if (!cfg?.gasUrl) {
          sheetSyncs[personName] = {
            status: "skipped",
            reason: "no_gas_url_configured",
          };
          continue;
        }
        const txns = await db.repos.automation.listPersonSheetTransactions(
          cfg.personId,
          vn.cycleMonth,
          cfg.sheetMode,
        );
        const records = buildPersonSheetRecords(txns, vn.cycleMonth);
        sheetSyncs[personName] = await gasClient.syncPersonSheet(cfg.gasUrl, {
          personName: cfg.personName,
          cycleTag: vn.cycleMonth,
          sheetMode: cfg.sheetMode,
          records,
          sheetShowBankAccount: cfg.sheetShowBankAccount,
          sheetShowQrImage: cfg.sheetShowQrImage,
        });
      }
    }

    const payload = {
      runDate: vn.isoDate,
      cycleMonth: vn.cycleMonth,
      executionKey,
      dryRun: false,
      idempotentReplay: false,
      dueCount: planned.length,
      created,
      sheetSyncs,
    };

    await db.repos.transactions.saveIdempotency({
      operation: OPERATION,
      idempotencyKey: executionKey,
      state: "completed",
      responseJson: JSON.stringify(payload),
    });

    return jsonOk(payload, { requestId, headers: rlHeaders });
  } catch (err) {
    return mapErrorToResponse(err, requestId, rlHeaders);
  }
}
