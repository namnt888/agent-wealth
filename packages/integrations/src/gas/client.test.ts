import { describe, expect, it, vi } from "vitest";
import {
  buildPersonSheetRecords,
  clampGasTimeoutMs,
  createGasClient,
  formatVietnamTimestamp,
} from "./client";

describe("GAS HTTP sync client", () => {
  it("clamps timeouts and formats Vietnam timestamps without Postgres AT TIME ZONE", () => {
    expect(clampGasTimeoutMs(500)).toBe(3_000);
    expect(clampGasTimeoutMs(99_000)).toBe(30_000);
    expect(clampGasTimeoutMs(undefined)).toBe(15_000);
    expect(formatVietnamTimestamp("2026-12-01T00:15:00.000Z")).toBe(
      "2026-12-01 07:15:00",
    );
  });

  it("zeroes cashback for waiting_refund, refunded, and cancelled rows", () => {
    const records = buildPersonSheetRecords(
      [
        {
          id: "t1",
          type: "expense",
          occurredAt: "2026-12-05T10:00:00Z",
          amount: 100_000.4,
          cashbackSharePercent: 8,
          cashbackShareFixed: 5_000,
          resolvedCycleTag: "2026-12",
        },
        {
          id: "t2",
          type: "expense",
          subtype: "waiting_refund",
          occurredAt: "2026-12-06T10:00:00Z",
          amount: 200_000,
          cashbackSharePercent: 10,
          cashbackShareFixed: 20_000,
          resolvedCycleTag: "2026-12",
        },
        {
          id: "t3",
          type: "expense",
          recon: "cancelled",
          occurredAt: "2026-12-07T10:00:00Z",
          amount: 50_000,
          cashbackSharePercent: 5,
          resolvedCycleTag: "2026-12",
        },
      ],
      "2026-12",
    );

    expect(records[0]?.amount).toBe(100_000);
    expect(records[0]?.cashback_share_percent).toBe(8);
    expect(records[0]?.cashback_share_fixed).toBe(5_000);
    expect(records[1]?.cashback_share_percent).toBe("");
    expect(records[1]?.cashback_share_fixed).toBe("");
    expect(records[2]?.cashback_share_percent).toBe("");
    expect(records[2]?.cashback_share_fixed).toBe("");
  });

  it("runs mocked Tuấn 2026-12 FULL_SYNC roundtrip (create -> sync -> delete -> 0 rows) with shared_secret", async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchMock = vi.fn<typeof fetch>(async (url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      calls.push({ url: String(url), body });
      const record = body.record as { records?: unknown[] };
      return new Response(
        JSON.stringify({
          success: true,
          action: "full_sync",
          count: record.records?.length ?? 0,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const client = createGasClient({
      fetchImpl: fetchMock,
      sharedSecret: "gas-secret-test",
    });
    const gasUrl = "https://script.google.com/macros/s/mock-tuan/exec";

    const first = await client.syncPersonSheet(gasUrl, {
      personName: "Tuấn",
      cycleTag: "2026-12",
      records: buildPersonSheetRecords(
        [
          {
            id: "test-row-1",
            type: "expense",
            subtype: "lent",
            occurredAt: "2026-12-01T00:15:00Z",
            notes: "M3-S3 test row",
            amount: 50_000,
            resolvedCycleTag: "2026-12",
          },
        ],
        "2026-12",
      ),
    });
    expect(first.status).toBe("ok");
    expect(first.syncedCount).toBe(1);
    expect(calls[0]?.body.shared_secret).toBe("gas-secret-test");
    expect(calls[0]?.body.type).toBe("FULL_SYNC");

    // Clean back to exact baseline (0 residual rows)
    const cleanup = await client.syncPersonSheet(gasUrl, {
      personName: "Tuấn",
      cycleTag: "2026-12",
      records: [],
    });
    expect(cleanup.status).toBe("ok");
    expect(cleanup.syncedCount).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("enforces v32/v35 BATCH_PRUNE version gates on syncBatchSheet", async () => {
    const fetchOld = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify({ status: "ok", version: 31 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const oldClient = createGasClient({ fetchImpl: fetchOld });
    const oldRes = await oldClient.syncBatchSheet(
      "https://script.google.com/macros/s/mock-mbb/exec",
      {
        cycleMonth: "2026-12",
        targetSheetTab: "eMB_BulkPayment",
        totalAmount: 100_000,
        records: [],
      },
    );
    expect(oldRes.status).toBe("error");
    expect(oldRes.error).toBe("GAS_BATCH_SYNC_VERSION_UNSUPPORTED");
    expect(fetchOld).toHaveBeenCalledTimes(1);

    const fetchNoPrune = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({ status: "ok", version: 34, features: ["BATCH_SYNC"] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    const noPruneClient = createGasClient({ fetchImpl: fetchNoPrune });
    const pruneRes = await noPruneClient.syncBatchSheet(
      "https://script.google.com/macros/s/mock-mbb/exec",
      {
        cycleMonth: "2026-12",
        targetSheetTab: "eMB_BulkPayment",
        totalAmount: 0,
        records: [],
        pruneOnly: true,
      },
    );
    expect(pruneRes.status).toBe("error");
    expect(pruneRes.error).toBe("GAS_BATCH_SYNC_VERSION_UNSUPPORTED");
  });

  it("rejects oversized responses and never retries on timeout", async () => {
    const bigFetch = vi.fn<typeof fetch>(async () => {
      return new Response("x".repeat(70_000), {
        status: 200,
        headers: { "content-length": "70000" },
      });
    });
    const bigRes = await createGasClient({
      fetchImpl: bigFetch,
    }).syncPersonSheet("https://script.google.com/macros/s/mock/exec", {
      personName: "Tuấn",
      cycleTag: "2026-12",
      records: [],
    });
    expect(bigRes.error).toBe("GAS_RESPONSE_TOO_LARGE");

    const timeoutFetch = vi.fn<typeof fetch>(async () => {
      const err = new Error("Request timed out");
      err.name = "TimeoutError";
      throw err;
    });
    const timeoutRes = await createGasClient({
      fetchImpl: timeoutFetch,
    }).syncPersonSheet("https://script.google.com/macros/s/mock/exec", {
      personName: "Tuấn",
      cycleTag: "2026-12",
      records: [],
    });
    expect(timeoutRes.status).toBe("timeout");
    expect(timeoutRes.error).toBe("GAS_SYNC_TIMEOUT");
    // Anti-loop invariant: exactly 1 call, zero retries.
    expect(timeoutFetch).toHaveBeenCalledTimes(1);
  });
});
