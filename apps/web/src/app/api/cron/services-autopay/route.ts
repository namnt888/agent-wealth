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

const ServiceItemSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  amount: z.number().finite().nonnegative(),
  pay_day: z.number().int().min(1).max(31),
  enabled: z.boolean().default(true),
});

const ServicesSettingsSchema = z.object({
  services_digi: z
    .object({
      source_account: z.string().min(1).default("Vcb Salad"),
      target_account: z.string().min(1).default("Vcb Digi"),
      auto_transfer_enabled: z.boolean().default(true),
      auto_transfer_day: z.number().int().min(1).max(31).default(1),
      items: z.array(ServiceItemSchema).optional(),
    })
    .optional(),
});

const DEFAULT_SERVICES_CONFIG = {
  sourceAccount: "Vcb Salad",
  targetAccount: "Vcb Digi",
  autoTransferEnabled: true,
  autoTransferDay: 1,
  items: [
    {
      key: "google_one",
      name: "Google One",
      amount: 145_456,
      payDay: 1,
      enabled: true,
    },
    {
      key: "icloud",
      name: "iCloud",
      amount: 308_900,
      payDay: 18,
      enabled: true,
    },
    {
      key: "youtube",
      name: "YouTube",
      amount: 175_456,
      payDay: 20,
      enabled: true,
    },
  ],
};

const ServicesAutopayBodySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  dryRun: z.boolean().optional(),
  executionId: z.string().min(1).max(128).optional(),
});

const OPERATION = "cron:services-autopay";

function resolveConfig(rawJson: string | null) {
  if (!rawJson) return DEFAULT_SERVICES_CONFIG;
  try {
    const parsed = ServicesSettingsSchema.parse(JSON.parse(rawJson));
    const digi = parsed.services_digi;
    if (!digi) return DEFAULT_SERVICES_CONFIG;
    return {
      sourceAccount: digi.source_account,
      targetAccount: digi.target_account,
      autoTransferEnabled: digi.auto_transfer_enabled,
      autoTransferDay: digi.auto_transfer_day,
      items:
        digi.items && digi.items.length > 0
          ? digi.items.map((item) => ({
              key: item.key,
              name: item.name,
              amount: Math.round(item.amount),
              payDay: item.pay_day,
              enabled: item.enabled,
            }))
          : DEFAULT_SERVICES_CONFIG.items,
    };
  } catch {
    return DEFAULT_SERVICES_CONFIG;
  }
}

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
    const body = ServicesAutopayBodySchema.parse(raw);
    const vn = getVietnamDateParts(body.date);
    const executionKey = body.executionId ?? vn.isoDate;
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

    const rawSettings = await db.repos.automation.getSystemSettings();
    const cfg = resolveConfig(rawSettings);
    const enabledItems = cfg.items.filter(
      (item) => item.enabled && item.amount > 0,
    );
    const totalTransferAmount = enabledItems.reduce(
      (sum, item) => sum + Math.round(item.amount),
      0,
    );

    const created: Array<{
      kind: string;
      id: string | null;
      account: string;
      amount: number;
      note: string;
    }> = [];
    const skipped: Array<{ kind: string; reason: string }> = [];

    // 1. Monthly 2-leg internal transfer source -> target
    if (cfg.autoTransferEnabled && totalTransferAmount > 0) {
      const namesList = enabledItems.map((i) => i.name).join(" + ");
      const outNote = `Auto-pay: ${namesList} (${vn.cycleMonth})`;
      const inNote = `Từ ${cfg.sourceAccount} chuyển sang (${outNote})`;
      const alreadyTransferred = await db.repos.automation.hasPostedNoteInMonth(
        `Auto-pay: ${namesList} (${vn.cycleMonth})`,
        vn.cycleMonth,
      );

      if (alreadyTransferred) {
        skipped.push({ kind: "monthly_transfer", reason: "already_posted" });
      } else {
        const stamp = `${vn.cycleMonth}-${String(cfg.autoTransferDay).padStart(2, "0")}T08:00:00+07:00`;
        if (body.dryRun) {
          created.push({
            kind: "transfer_out",
            id: null,
            account: cfg.sourceAccount,
            amount: totalTransferAmount,
            note: outNote,
          });
          created.push({
            kind: "transfer_in",
            id: null,
            account: cfg.targetAccount,
            amount: totalTransferAmount,
            note: inNote,
          });
        } else {
          const outRes = await db.services.submitTxn({
            amount: totalTransferAmount,
            type: "expense",
            account: cfg.sourceAccount,
            category: "Internal Transfer",
            occurredAt: stamp,
            notes: outNote,
            idempotencyKey: `cron:services-autopay:transfer-out:${vn.cycleMonth}`,
          });
          const inRes = await db.services.submitTxn({
            amount: totalTransferAmount,
            type: "income",
            account: cfg.targetAccount,
            category: "Internal Transfer",
            occurredAt: stamp,
            notes: inNote,
            idempotencyKey: `cron:services-autopay:transfer-in:${vn.cycleMonth}`,
          });
          created.push({
            kind: "transfer_out",
            id: outRes.transaction.id,
            account: cfg.sourceAccount,
            amount: totalTransferAmount,
            note: outNote,
          });
          created.push({
            kind: "transfer_in",
            id: inRes.transaction.id,
            account: cfg.targetAccount,
            amount: totalTransferAmount,
            note: inNote,
          });
        }
      }
    }

    // 2. Post due service charges on target account (payDay <= vn.day)
    for (const item of enabledItems) {
      if (item.payDay > vn.day) {
        skipped.push({ kind: `charge:${item.key}`, reason: "not_due_yet" });
        continue;
      }
      const note = `Thanh toán ${item.name}`;
      const alreadyCharged = await db.repos.automation.hasPostedNoteInMonth(
        note,
        vn.cycleMonth,
      );
      if (alreadyCharged) {
        skipped.push({ kind: `charge:${item.key}`, reason: "already_posted" });
        continue;
      }
      const chargeAmount = Math.round(item.amount);
      if (body.dryRun) {
        created.push({
          kind: `charge:${item.key}`,
          id: null,
          account: cfg.targetAccount,
          amount: chargeAmount,
          note,
        });
      } else {
        const stamp = `${vn.cycleMonth}-${String(item.payDay).padStart(2, "0")}T08:00:00+07:00`;
        const chargeRes = await db.services.submitTxn({
          amount: chargeAmount,
          type: "expense",
          account: cfg.targetAccount,
          category: "Bills & Utilities",
          occurredAt: stamp,
          notes: note,
          shopSource: item.name,
          idempotencyKey: `cron:services-autopay:charge:${item.key}:${vn.cycleMonth}`,
        });
        created.push({
          kind: `charge:${item.key}`,
          id: chargeRes.transaction.id,
          account: cfg.targetAccount,
          amount: chargeAmount,
          note,
        });
      }
    }

    const payload = {
      runDate: vn.isoDate,
      cycleMonth: vn.cycleMonth,
      executionKey,
      dryRun: Boolean(body.dryRun),
      idempotentReplay: false,
      totalTransferAmount,
      created,
      skipped,
    };

    if (!body.dryRun) {
      await db.repos.transactions.saveIdempotency({
        operation: OPERATION,
        idempotencyKey: executionKey,
        state: "completed",
        responseJson: JSON.stringify(payload),
      });
    }

    return jsonOk(payload, { requestId, headers: rlHeaders });
  } catch (err) {
    return mapErrorToResponse(err, requestId, rlHeaders);
  }
}
