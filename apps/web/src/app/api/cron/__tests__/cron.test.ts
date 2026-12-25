import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { createFinanceServices } from "@agent-wealth/domain";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resetServerContextForTesting,
  setServerContextForTesting,
} from "../../../../lib/db";
import { resetRateLimiterForTesting } from "../../../../lib/rateLimit";
import { POST as monthlyPost } from "../monthly-automation/route";
import { POST as autopayPost } from "../services-autopay/route";
import { POST as memberSplitPost } from "../services-member-split/route";

const CRON_SECRET = "test-cron-secret-m3-s3-xyz";

function cronReq(
  path: string,
  options: { secret?: string | null; body?: unknown } = {},
): Request {
  const headers = new Headers();
  if (options.secret !== null) {
    headers.set("authorization", `Bearer ${options.secret ?? CRON_SECRET}`);
  }
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return new Request(`http://localhost:3000${path}`, {
    method: "POST",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Vercel Schedules /api/cron/* routes", () => {
  let closeDb: (() => void) | null = null;
  let originalCronSecret: string | undefined;

  beforeEach(async () => {
    originalCronSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = CRON_SECRET;
    resetRateLimiterForTesting();

    const testDb = await createMigratedTestDb();
    closeDb = () => testDb.close();
    const repos = createRepositories(testDb.client);
    const services = createFinanceServices(repos);

    const salad = await repos.accounts.create({
      name: "Vcb Salad",
      type: "bank",
      initialBalance: 10_000_000,
    });
    await repos.accounts.create({
      name: "Vcb Digi",
      type: "bank",
      initialBalance: 0,
    });
    const tuan = await repos.people.create({ name: "Tuan", label: "Tuấn" });
    await repos.automation.upsertDeployConfig({
      type: "people_sync",
      personId: tuan.id,
      sheetUrl: "https://script.google.com/macros/s/mock-tuan/exec",
    });

    const gOne = await repos.automation.createService({
      name: "Google One",
      code: "google_one",
      pricePerCycle: 145_456,
      totalSlots: 4,
      accountId: salad.id,
    });
    await repos.automation.createSubscription({
      serviceId: gOne,
      personId: tuan.id,
      accountId: salad.id,
      slotNumber: 1,
      nextDue: "2026-12-01",
    });

    setServerContextForTesting({ client: testDb.client, repos, services });
  });

  afterEach(() => {
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
    vi.restoreAllMocks();
    resetServerContextForTesting();
    resetRateLimiterForTesting();
    closeDb?.();
    closeDb = null;
  });

  it("rejects missing, wrong, and unconfigured CRON_SECRET with 401 across all cron routes", async () => {
    for (const [path, handler] of [
      ["/api/cron/monthly-automation", monthlyPost],
      ["/api/cron/services-autopay", autopayPost],
      ["/api/cron/services-member-split", memberSplitPost],
    ] as const) {
      expect((await handler(cronReq(path, { secret: null }))).status).toBe(401);
      expect((await handler(cronReq(path, { secret: "wrong" }))).status).toBe(
        401,
      );
    }

    delete process.env.CRON_SECRET;
    expect(
      (await monthlyPost(cronReq("/api/cron/monthly-automation"))).status,
    ).toBe(401);
  });

  it("runs monthly-automation with end-of-month preflight and idempotent replay", async () => {
    const firstRes = await monthlyPost(
      cronReq("/api/cron/monthly-automation", {
        body: { date: "2026-11-30", executionId: "exec-m1" },
      }),
    );
    expect(firstRes.status).toBe(200);
    const first = await firstRes.json();
    expect(first.data.idempotentReplay).toBe(false);
    expect(first.data.summary.isLastDayOfMonth).toBe(true);
    expect(first.data.summary.memberSplitPreflightCount).toBe(1);

    const replayRes = await monthlyPost(
      cronReq("/api/cron/monthly-automation", {
        body: { date: "2026-11-30", executionId: "exec-m1" },
      }),
    );
    const replay = await replayRes.json();
    expect(replay.data.idempotentReplay).toBe(true);
  });

  it("runs services-autopay dryRun, posts 629,812 transfer + due charges, and stays idempotent", async () => {
    const dryRes = await autopayPost(
      cronReq("/api/cron/services-autopay", {
        body: { date: "2026-12-20", dryRun: true },
      }),
    );
    const dry = await dryRes.json();
    expect(dry.data.dryRun).toBe(true);
    expect(dry.data.totalTransferAmount).toBe(629_812);
    expect(dry.data.created).toHaveLength(5);

    const runRes = await autopayPost(
      cronReq("/api/cron/services-autopay", {
        body: { date: "2026-12-20", executionId: "svc-2026-12-20" },
      }),
    );
    expect(runRes.status).toBe(200);
    const run = await runRes.json();
    expect(run.data.idempotentReplay).toBe(false);
    expect(run.data.created).toHaveLength(5);

    // Same executionId replays idempotently
    const replayRes = await autopayPost(
      cronReq("/api/cron/services-autopay", {
        body: { date: "2026-12-20", executionId: "svc-2026-12-20" },
      }),
    );
    const replay = await replayRes.json();
    expect(replay.data.idempotentReplay).toBe(true);

    // New executionId on same month skips already-posted rows
    const secondRes = await autopayPost(
      cronReq("/api/cron/services-autopay", {
        body: { date: "2026-12-21", executionId: "svc-2026-12-21" },
      }),
    );
    const second = await secondRes.json();
    expect(second.data.created).toHaveLength(0);
  });

  it("runs services-member-split, advances next_due, syncs GAS once per person, and stays idempotent", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, count: 1 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const firstRes = await memberSplitPost(
      cronReq("/api/cron/services-member-split", {
        body: { date: "2026-12-01", executionId: "split-2026-12" },
      }),
    );
    expect(firstRes.status).toBe(200);
    const first = await firstRes.json();
    expect(first.data.dueCount).toBe(1);
    expect(first.data.created[0].amount).toBe(36_364);
    expect(first.data.created[0].advanced).toBe(true);
    expect(first.data.sheetSyncs.Tuan.status).toBe("ok");
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const replayRes = await memberSplitPost(
      cronReq("/api/cron/services-member-split", {
        body: { date: "2026-12-01", executionId: "split-2026-12" },
      }),
    );
    const replay = await replayRes.json();
    expect(replay.data.idempotentReplay).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
