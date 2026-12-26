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

const MonthlyAutomationBodySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  dryRun: z.boolean().optional(),
  executionId: z.string().min(1).max(128).optional(),
});

const OPERATION = "cron:monthly-automation";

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
    const body = MonthlyAutomationBodySchema.parse(raw);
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

    const [bootstrap, pendingCycles, preflightSlots] = await Promise.all([
      db.services.buildViewsBootstrap({ recentLimit: 50 }),
      db.repos.cardAutopayCycles.listPending(vn.cycleMonth),
      vn.isLastDayOfMonth
        ? db.repos.automation.listDueSubscriptions(
            vn.tomorrowIsoDate,
            vn.tomorrowCycleMonth,
          )
        : Promise.resolve([]),
    ]);

    const payload = {
      runDate: vn.isoDate,
      cycleMonth: vn.cycleMonth,
      executionKey,
      dryRun: Boolean(body.dryRun),
      idempotentReplay: false,
      summary: {
        accountsCount: bootstrap.accounts.length,
        debtsCount: bootstrap.debts.length,
        cashbackCount: bootstrap.cashback.length,
        pendingAutopayCycles: pendingCycles.length,
        isLastDayOfMonth: vn.isLastDayOfMonth,
        memberSplitPreflightCount: preflightSlots.length,
        memberSplitPreflightTotal: preflightSlots.reduce(
          (sum, slot) =>
            sum + Math.round(slot.pricePerCycle / Math.max(1, slot.totalSlots)),
          0,
        ),
      },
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
