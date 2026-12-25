import {
  type GasBatchSyncInput,
  type GasHealthResponse,
  GasHealthResponseSchema,
  type GasPersonSyncInput,
  type GasPersonSyncRecord,
  type GasPersonTxnSource,
  type GasSyncResult,
} from "./schemas";

const MIN_TIMEOUT_MS = 3_000;
const MAX_TIMEOUT_MS = 30_000;
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 65_536;
const ZERO_CASHBACK_MARKERS = new Set([
  "waiting_refund",
  "refunded",
  "refund",
  "cancelled",
  "canceled",
]);

export function clampGasTimeoutMs(timeoutMs?: number): number {
  if (timeoutMs === undefined || !Number.isFinite(timeoutMs)) {
    return DEFAULT_TIMEOUT_MS;
  }
  return Math.min(
    MAX_TIMEOUT_MS,
    Math.max(MIN_TIMEOUT_MS, Math.round(timeoutMs)),
  );
}

/**
 * Format an ISO timestamp into Vietnam local time (`YYYY-MM-DD HH:mm:ss`, UTC+7)
 * using pure arithmetic (zero Postgres `AT TIME ZONE`).
 */
export function formatVietnamTimestamp(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  const vn = new Date(parsed.getTime() + 7 * 3_600_000);
  return vn.toISOString().replace("T", " ").slice(0, 19);
}

/**
 * Convert DB transaction rows into GAS `FULL_SYNC` records.
 * Enforces integer VND and zeroes cashback for cancelled / waiting_refund / refunded rows.
 */
export function buildPersonSheetRecords(
  txns: GasPersonTxnSource[],
  fallbackCycleTag: string,
): GasPersonSyncRecord[] {
  return txns.map((txn) => {
    const subtype = txn.subtype?.trim().toLowerCase() ?? "";
    const recon = txn.recon?.trim().toLowerCase() ?? "";
    const status = txn.status?.trim().toLowerCase() ?? "posted";
    const isZeroCashback =
      status !== "posted" ||
      Boolean(txn.cancelledAt) ||
      ZERO_CASHBACK_MARKERS.has(subtype) ||
      ZERO_CASHBACK_MARKERS.has(recon);

    const sharePercent = isZeroCashback
      ? 0
      : Number(txn.cashbackSharePercent ?? 0);
    const shareFixed = isZeroCashback
      ? 0
      : Math.round(Number(txn.cashbackShareFixed ?? 0));

    return {
      id: txn.id,
      type: txn.type,
      subtype: txn.subtype ?? null,
      occurred_at: formatVietnamTimestamp(txn.occurredAt),
      notes: txn.notes ?? "",
      amount: Math.round(txn.amount),
      cashback_share_percent: sharePercent > 0 ? sharePercent : "",
      cashback_share_fixed: shareFixed > 0 ? shareFixed : "",
      shop_source: txn.shopSource ?? "",
      recon: txn.recon ?? "",
      cycle_tag: txn.resolvedCycleTag || fallbackCycleTag,
    };
  });
}

async function readBoundedJson(
  response: Response,
  maxBytes = MAX_RESPONSE_BYTES,
): Promise<{
  ok: boolean;
  data: Record<string, unknown> | null;
  tooLarge?: boolean;
}> {
  const declaredLength = Number.parseInt(
    response.headers.get("content-length") ?? "",
    10,
  );
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body?.cancel();
    return { ok: false, data: null, tooLarge: true };
  }

  if (!response.body) {
    return { ok: true, data: { status: response.status } };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      return { ok: false, data: null, tooLarge: true };
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const text = new TextDecoder().decode(combined);
  try {
    const parsed = JSON.parse(text) as unknown;
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return { ok: false, data: null };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, data: null };
  }
}

export interface GasClientOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  sharedSecret?: string;
}

export interface GasClient {
  checkHealth: (
    gasUrl: string,
  ) => Promise<
    | { ok: true; health: GasHealthResponse }
    | { ok: false; error: string; httpStatus?: number }
  >;
  syncPersonSheet: (
    gasUrl: string,
    input: GasPersonSyncInput,
  ) => Promise<GasSyncResult>;
  syncBatchSheet: (
    gasUrl: string,
    input: GasBatchSyncInput,
  ) => Promise<GasSyncResult>;
}

/**
 * Create a single-shot (zero-retry) GAS Web App HTTP sync client.
 */
export function createGasClient(options: GasClientOptions = {}): GasClient {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = clampGasTimeoutMs(options.timeoutMs);
  const sharedSecret = options.sharedSecret?.trim() || "";

  async function checkHealth(gasUrl: string) {
    try {
      const response = await fetchImpl(gasUrl, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
      });
      const bounded = await readBoundedJson(response);
      if (bounded.tooLarge) {
        return {
          ok: false as const,
          error: "GAS_RESPONSE_TOO_LARGE",
          httpStatus: response.status,
        };
      }
      if (!response.ok || !bounded.ok || !bounded.data) {
        return {
          ok: false as const,
          error: "GAS_HEALTH_FAILED",
          httpStatus: response.status,
        };
      }
      const parsed = GasHealthResponseSchema.safeParse(bounded.data);
      if (!parsed.success) {
        return {
          ok: false as const,
          error: "GAS_HEALTH_INVALID",
          httpStatus: response.status,
        };
      }
      return { ok: true as const, health: parsed.data };
    } catch (err) {
      const isTimeout =
        err instanceof Error &&
        (err.name === "TimeoutError" ||
          err.name === "AbortError" ||
          /timeout|timed out|abort/i.test(err.message));
      return {
        ok: false as const,
        error: isTimeout ? "GAS_SYNC_TIMEOUT" : "GAS_SYNC_FAILED",
      };
    }
  }

  async function postPayload(
    gasUrl: string,
    body: Record<string, unknown>,
    targetTab: string,
    matchedCount: number,
  ): Promise<GasSyncResult> {
    try {
      const response = await fetchImpl(gasUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(sharedSecret ? { shared_secret: sharedSecret } : {}),
          ...body,
        }),
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
      });
      const bounded = await readBoundedJson(response);
      if (bounded.tooLarge) {
        return {
          status: "error",
          httpStatus: response.status,
          targetTab,
          matchedCount,
          syncedCount: 0,
          error: "GAS_RESPONSE_TOO_LARGE",
        };
      }
      const gasJson = bounded.data;
      if (
        !response.ok ||
        !bounded.ok ||
        !gasJson ||
        gasJson.error ||
        gasJson.success === false ||
        gasJson.status === "error" ||
        (gasJson.success !== true && gasJson.status !== "ok")
      ) {
        return {
          status: "error",
          httpStatus: response.status,
          targetTab,
          matchedCount,
          syncedCount: 0,
          error: "GAS_SYNC_FAILED",
          gas: gasJson ?? undefined,
        };
      }

      const syncedCount =
        typeof gasJson.count === "number" && Number.isSafeInteger(gasJson.count)
          ? gasJson.count
          : matchedCount;

      return {
        status: "ok",
        httpStatus: response.status,
        targetTab,
        matchedCount,
        syncedCount,
        gas: gasJson,
      };
    } catch (err) {
      const isTimeout =
        err instanceof Error &&
        (err.name === "TimeoutError" ||
          err.name === "AbortError" ||
          /timeout|timed out|abort/i.test(err.message));
      return {
        status: isTimeout ? "timeout" : "error",
        targetTab,
        matchedCount,
        syncedCount: 0,
        error: isTimeout ? "GAS_SYNC_TIMEOUT" : "GAS_SYNC_FAILED",
      };
    }
  }

  async function syncPersonSheet(
    gasUrl: string,
    input: GasPersonSyncInput,
  ): Promise<GasSyncResult> {
    const sheetMode = input.sheetMode === "year" ? "year" : "cycle";
    const yearMatch =
      sheetMode === "year"
        ? /^(\d{4})(?:-\d{2})?$/.exec(input.cycleTag.trim())
        : null;
    const targetTab = yearMatch?.[1] ?? input.cycleTag.trim();

    return postPayload(
      gasUrl,
      {
        type: "FULL_SYNC",
        table: "transactions",
        record: {
          cycle_tag: targetTab,
          target_sheet_tab: targetTab,
          target_tab: targetTab,
          requested_cycle_tag: input.cycleTag.trim(),
          sheet_mode: sheetMode,
          records: input.records,
          sheet_bank_info: input.sheetBankInfo ?? "",
          sheet_full_img: input.sheetFullImg ?? "",
          sheet_show_bank_account: Boolean(input.sheetShowBankAccount),
          sheet_show_qr_image: Boolean(input.sheetShowQrImage),
        },
      },
      targetTab,
      input.records.length,
    );
  }

  async function syncBatchSheet(
    gasUrl: string,
    input: GasBatchSyncInput,
  ): Promise<GasSyncResult> {
    const requiredVersion = input.pruneOnly ? 35 : 32;
    const healthRes = await checkHealth(gasUrl);
    if (!healthRes.ok) {
      return {
        status: healthRes.error === "GAS_SYNC_TIMEOUT" ? "timeout" : "error",
        httpStatus: healthRes.httpStatus,
        targetTab: input.targetSheetTab,
        matchedCount: input.records.length,
        syncedCount: 0,
        error: healthRes.error,
      };
    }

    const deployedVersion = healthRes.health.version ?? 0;
    const features = healthRes.health.features ?? [];
    if (
      deployedVersion < requiredVersion ||
      (input.pruneOnly && !features.includes("BATCH_PRUNE"))
    ) {
      return {
        status: "error",
        targetTab: input.targetSheetTab,
        matchedCount: input.records.length,
        syncedCount: 0,
        gasVersion: deployedVersion,
        error: "GAS_BATCH_SYNC_VERSION_UNSUPPORTED",
      };
    }

    return postPayload(
      gasUrl,
      {
        type: "BATCH_SYNC",
        table: "card_autopay_items",
        record: {
          cycle_month: input.cycleMonth,
          cycle_tag: input.cycleMonth,
          target_sheet_tab: input.targetSheetTab,
          target_tab: input.targetSheetTab,
          export_bank: input.exportBank ?? "",
          total_amount: Math.round(input.totalAmount),
          records: input.records,
          remove_records: input.removeRecords ?? [],
          ...(input.pruneOnly
            ? {
                prune_only: true,
                preview_only: Boolean(input.previewOnly),
                expected_before: input.expectedBefore,
                ...(input.expectedBeforeHash
                  ? { expected_before_hash: input.expectedBeforeHash }
                  : {}),
              }
            : {}),
          idempotency_key:
            input.idempotencyKey ??
            `batch-sheet:${input.cycleMonth}:${input.exportBank ?? "generic"}`,
        },
      },
      input.targetSheetTab,
      input.records.length,
    );
  }

  return {
    checkHealth,
    syncPersonSheet,
    syncBatchSheet,
  };
}
