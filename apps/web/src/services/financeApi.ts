import type { ViewsBootstrapPayload } from "@agent-wealth/domain";
import { getMockVibMaxData } from "../data/mockVibMax";
import type {
  AutopayCycleItem,
  BatchItem,
  BridgeConfig,
  CardDashboardData,
  CashbackCategoryTier,
  EntityKind,
  EntityNavItem,
  EntitySelection,
  GlobalSearchAccountHit,
  GlobalSearchPersonHit,
  GlobalSearchResult,
  GlobalSearchTxnHit,
  LinkedCardItem,
  NavCatalog,
  PersonDebtSummary,
  ServiceItem,
  SubscriptionItem,
  TransactionItem,
  TransactionStatusKey,
} from "../types/finance";
import { computeCycleDateRange } from "../utils/urlSlug";

const STORAGE_URL_KEY = "finledger_api_base_url";
const DEFAULT_API_BASE_URL = "";

export interface AuthSessionStatus {
  authenticated: boolean;
  scope: "read" | "write" | null;
  tokenId?: string;
}

export interface AliasItem {
  alias: string;
  targetType: "account" | "person";
  targetName: string;
  notes?: string | null;
}

export interface AuditBalanceEntry {
  label: string;
  real: number;
  db: number;
  delta: number;
  dbField: "own_balance" | "available_balance" | "available_balance(sum)";
  accounts: string[];
  lastPostedAt: string | null;
  hint: string | null;
}

export type AuditBalancesResponse =
  | { ok: true; results: AuditBalanceEntry[] }
  | {
      ok: false;
      code: string;
      message: string;
      candidates?: string[];
    };

export interface IntentCommandResult {
  intent: { intent: string; [key: string]: unknown };
  status: "ok" | "clarify" | "dry_run" | "forbidden";
  executed: boolean;
  data?: unknown;
  clarify?: { reason?: string; question?: string; candidates?: string[] };
  message?: string;
  latencyMs: number;
}

export interface ConfirmRefundApiResult {
  originalTransactionId: string;
  refundTransactionId: string;
  beforeBalance: { availableBalance: number; ownBalance: number } | null;
  afterBalance: { availableBalance: number; ownBalance: number } | null;
  clearedCashbackEntries: number;
}

interface RawReconciliation {
  id?: string;
  account_id?: string;
  cluster_key?: string;
  checkpoint_at?: string | null;
  anchor_txn_id?: string | null;
  verified_available_balance?: number | null;
  verified_utilized_debt?: number | null;
  verified_own_balance?: number | null;
  reconciled_by?: string | null;
  is_locked?: boolean | number | null;
  notes?: string | null;
}

interface RawBalance {
  account_id: string;
  account_name: string;
  type: "bank" | "credit_card" | "investment" | string;
  is_active: boolean | number;
  family_root_name?: string;
  account_number?: string | null;
  billing_day?: number | null;
  payment_due_day?: number | null;
  cashback_type?: string | null;
  own_credit_limit?: number;
  effective_credit_limit?: number;
  own_balance?: number;
  available_balance?: number;
  utilized_debt?: number;
  parent_account_name?: string | null;
  payment_bank_name?: string | null;
  image_url?: string | null;
  payment_bank_image_url?: string | null;
  is_yield_pocket?: boolean | number;
  child_yield_pockets?: string[];
  linked_cards?: string[];
  last_reconciliation?: RawReconciliation | null;
}

interface RawCashback {
  account_id: string;
  account_name: string;
  billing_day?: number | null;
  cycle_tag: string;
  spent_amount?: number;
  min_spend_required?: number;
  est_cashback?: number;
  max_cashback_cap?: number;
  remaining_cb_cap?: number;
  shared_cashback?: number;
  net_vol_profit?: number;
  real_awarded?: number;
}

interface RawDebt {
  person_id: string;
  person_name: string;
  debt_cycle_tag: string;
  total_original?: number;
  total_cashback?: number;
  total_final_price?: number;
  total_repaid?: number;
  net_debt?: number;
  txn_count?: number;
  sheet_url?: string | null;
  image_url?: string | null;
}

interface RawPerson {
  person_id: string;
  person_name: string;
  person_label?: string;
  image_url?: string | null;
  sheet_url?: string | null;
}

interface RawTxn {
  id: string;
  ngay?: string;
  type?: string;
  subtype?: string | null;
  recon?: string | null;
  cancelled_at?: string | null;
  account_id?: string;
  account_name?: string;
  person_id?: string;
  person_name?: string | null;
  category_name?: string | null;
  shop_name?: string | null;
  amount?: number;
  final_price?: number;
  notes?: string | null;
  cashback_share_percent?: number | null;
  cashback_share_fixed?: number | null;
  status?: string;
  recon_status?: string | null;
  target_account_name?: string | null;
  shop_image_url?: string | null;
  category_image_url?: string | null;
  account_image_url?: string | null;
  total_back?: number;
  real_cashback_earned?: number | null;
  persisted_cycle_tag?: string | null;
  debt_cycle_tag?: string | null;
  profit?: number;
  shared_cashback?: number;
}

interface RawService {
  id: string;
  name: string;
  code?: string | null;
  price_per_cycle?: number | null;
  total_slots?: number | null;
  is_active?: boolean | number;
  account_id?: string | null;
  account_name?: string | null;
}

interface RawSubscription {
  id: string;
  service_id: string;
  service_name?: string | null;
  service_code?: string | null;
  service_price?: number | null;
  total_slots?: number | null;
  slot_number?: number | null;
  person_id?: string | null;
  person_name?: string | null;
  person_label?: string | null;
  account_id?: string | null;
  account_name?: string | null;
  is_active?: boolean | number;
  is_synced?: boolean | number;
  next_due?: string | null;
  prepaid_until?: string | null;
  last_synced_at?: string | null;
}

interface RawBatchRow {
  batch_item_id: string;
  batch_id: string;
  batch_name?: string | null;
  month_year?: string | null;
  phase_name?: string | null;
  source_account_name?: string | null;
  amount?: number | null;
  item_status?: string | null;
  target_card_name?: string | null;
  cleared_linked_bank_name?: string | null;
  note?: string | null;
  created_at?: string | null;
}

interface RawAutopayCycleRow {
  cycle_id: string;
  cycle_month?: string | null;
  cluster_key?: string | null;
  cluster_name?: string | null;
  source_bank_id?: string | null;
  source_account_name?: string | null;
  payment_due_day?: number | null;
  due_date?: string | null;
  status?: string | null;
  total_amount?: number | null;
  funded_confirmed_at?: string | null;
  completed_at?: string | null;
  last_notified_stage?: string | null;
  notes?: string | null;
  item_id?: string | null;
  card_account_id?: string | null;
  card_account_name?: string | null;
  statement_amount?: number | null;
  item_status?: string | null;
  sheet_sync_status?: string | null;
  sheet_synced_at?: string | null;
  sheet_sync_bank?: string | null;
  bank_out_txn_id?: string | null;
  card_in_txn_id?: string | null;
  export_bank?: string | null;
  settled_amount?: number | null;
}

interface RawCashbackRule {
  id: string;
  account_id: string;
  category_id?: string | null;
  category_name?: string | null;
  rate?: number | null;
  fixed_amount?: number | null;
  max_budget?: number | null;
  is_excluded?: boolean | number | null;
  merchant_match?: string | null;
  min_cycle_spend?: number | null;
  exclude_mcc?: string | null;
}

export interface FullSnapshotPayload {
  generated_at?: string;
  updated_at?: string;
  balances: RawBalance[];
  cashback: RawCashback[];
  cashback_rules?: RawCashbackRule[];
  debts: RawDebt[];
  people: RawPerson[];
  recent_txns: RawTxn[];
  services?: RawService[];
  subscriptions?: RawSubscription[];
  batches?: RawBatchRow[];
  autopay_cycles?: RawAutopayCycleRow[];
}

let cachedSnapshot: FullSnapshotPayload | null = null;
let cachedTokenKey = "";

export function clearSnapshotCache(): void {
  cachedSnapshot = null;
  cachedTokenKey = "";
}

export function isForceMockMode(): boolean {
  if (typeof window === "undefined") return true;
  const params = new URLSearchParams(window.location.search);
  return params.get("mock") === "1";
}

export function parseEntityFromUrl(): { kind: EntityKind; id: string } | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get("entity") || "").trim();
  if (!raw) return null;
  const colonIdx = raw.indexOf(":");
  if (colonIdx <= 0) return null;
  const kindRaw = raw.slice(0, colonIdx).trim().toLowerCase();
  const idRaw = raw.slice(colonIdx + 1).trim();
  if (!idRaw) return null;
  if (kindRaw === "card" || kindRaw === "bank" || kindRaw === "person") {
    return { kind: kindRaw, id: idRaw };
  }
  return null;
}

export function buildEntityUrl(kind: EntityKind, id: string): string {
  const cleanId = (id || "").trim();
  if (!cleanId) return "/";
  return `/?entity=${kind}:${encodeURIComponent(cleanId)}`;
}

function cleanPersonName(name?: string | null): string {
  return (name || "").replace(/^@+/, "").trim();
}

export function getSavedBridgeConfig(): BridgeConfig {
  if (typeof window === "undefined") {
    return { bridgeUrl: DEFAULT_API_BASE_URL, token: "" };
  }
  return {
    bridgeUrl:
      window.localStorage.getItem(STORAGE_URL_KEY) || DEFAULT_API_BASE_URL,
    token: "",
  };
}

export function saveBridgeConfig(config: BridgeConfig): void {
  if (typeof window === "undefined") return;
  const trimmedUrl = config.bridgeUrl.trim().replace(/\/+$/, "");
  if (trimmedUrl) {
    window.localStorage.setItem(STORAGE_URL_KEY, trimmedUrl);
  } else {
    window.localStorage.removeItem(STORAGE_URL_KEY);
  }
  clearSnapshotCache();
}

export function clearBridgeToken(): void {
  clearSnapshotCache();
}

function resolveApiUrl(path: string, overrideBase?: string): string {
  const base = (overrideBase ?? DEFAULT_API_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
  return base ? `${base}${path}` : path;
}

export async function checkAuthSession(
  overrideBase?: string,
): Promise<AuthSessionStatus> {
  const res = await fetch(resolveApiUrl("/api/v1/auth/session", overrideBase), {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) {
    return { authenticated: false, scope: null };
  }
  const json = (await res.json()) as {
    ok?: boolean;
    data?: AuthSessionStatus;
  };
  return json.data ?? { authenticated: false, scope: null };
}

export async function loginAuthSession(
  token: string,
  overrideBase?: string,
): Promise<
  { ok: true; session: AuthSessionStatus } | { ok: false; message: string }
> {
  const res = await fetch(resolveApiUrl("/api/v1/auth/session", overrideBase), {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: token.trim() }),
  });
  const json = (await res.json().catch(() => null)) as {
    ok?: boolean;
    data?: AuthSessionStatus;
    error?: { message?: string };
  } | null;
  if (!res.ok || !json?.ok || !json.data) {
    return {
      ok: false,
      message: json?.error?.message || `Xác thực thất bại (HTTP ${res.status})`,
    };
  }
  clearSnapshotCache();
  return { ok: true, session: json.data };
}

export async function logoutAuthSession(overrideBase?: string): Promise<void> {
  await fetch(resolveApiUrl("/api/v1/auth/session", overrideBase), {
    method: "DELETE",
    credentials: "same-origin",
  }).catch(() => {});
  clearSnapshotCache();
}

export function isZeroCashbackTxn(raw: {
  status?: string | null;
  subtype?: string | null;
  recon?: string | null;
  cancelled_at?: string | null;
  type?: string | null;
}): boolean {
  const status = (raw.status || "").toLowerCase();
  const subtype = (raw.subtype || "").toLowerCase();
  const recon = (raw.recon || "").toLowerCase();
  return (
    (status !== "" && status !== "posted") ||
    Boolean(raw.cancelled_at) ||
    subtype === "waiting_refund" ||
    subtype === "refunded" ||
    subtype === "refund" ||
    subtype === "cancelled" ||
    subtype === "canceled" ||
    recon === "waiting_refund" ||
    recon === "refunded" ||
    recon === "cancelled" ||
    recon === "canceled"
  );
}

/**
 * Pure adapter converting Next.js `/api/v1/views/bootstrap` (SQLite/libSQL camelCase)
 * into the preserved `finledger-web` snapshot shape.
 * - Credit card `available_balance` is preserved verbatim from `v_account_available_balance`.
 * - Cancelled / `waiting_refund` / `refunded` rows always emit 0 cashback / 0 profit.
 */
export function mapBootstrapToSnapshot(
  payload: ViewsBootstrapPayload,
): FullSnapshotPayload {
  const accountById = new Map(payload.accounts.map((a) => [a.accountId, a]));

  const balances: RawBalance[] = payload.accounts.map((a) => ({
    account_id: a.accountId,
    account_name: a.accountName,
    type: a.type,
    is_active: a.isActive,
    family_root_name: a.familyRootName,
    account_number: a.accountNumber,
    billing_day: a.billingDay,
    payment_due_day: a.paymentDueDay,
    cashback_type: a.cashbackType,
    own_credit_limit: a.ownCreditLimit,
    effective_credit_limit: a.effectiveCreditLimit,
    own_balance: a.ownBalance,
    // Invariant: verbatim availableBalance from SQLite view (never credit_limit - own_balance)
    available_balance: a.availableBalance,
    utilized_debt:
      a.type === "credit_card"
        ? Math.max(0, a.effectiveCreditLimit - a.availableBalance)
        : 0,
    parent_account_name: a.parentId
      ? (accountById.get(a.parentId)?.accountName ?? null)
      : null,
    is_yield_pocket: a.type === "savings",
  }));

  const cashback: RawCashback[] = payload.cashback.map((c) => ({
    account_id: c.accountId,
    account_name: c.accountName,
    billing_day: c.billingDay,
    cycle_tag: c.cycleTag,
    spent_amount: c.spentAmount,
    min_spend_required: c.minSpendRequired,
    est_cashback: c.estCashback,
    max_cashback_cap: c.maxCashbackCap,
    remaining_cb_cap: c.remainingCbCap,
    shared_cashback: c.sharedCashback,
    net_vol_profit: c.netVolProfit,
    real_awarded: c.realAwarded,
  }));

  const debts: RawDebt[] = payload.debts.map((d) => ({
    person_id: d.personId,
    person_name: d.personLabel || d.personName,
    debt_cycle_tag: d.debtCycleTag,
    total_original: d.totalOriginal,
    total_cashback: d.totalCashback,
    total_final_price: d.totalFinalPrice,
    total_repaid: d.totalRepaid,
    net_debt: d.netDebt,
    txn_count: d.txnCount,
    sheet_url: d.sheetUrl,
  }));

  const peopleList =
    Array.isArray(payload.people) && payload.people.length > 0
      ? payload.people.map((p) => ({
          person_id: p.id,
          person_name: p.label || p.name,
          person_label: p.label || p.name,
          sheet_url: p.sheetUrl,
        }))
      : Array.from(
          new Map(
            payload.debts.map((d) => [
              d.personId,
              {
                person_id: d.personId,
                person_name: d.personLabel || d.personName,
                person_label: d.personLabel || d.personName,
                sheet_url: d.sheetUrl,
              },
            ]),
          ).values(),
        );

  const recent_txns: RawTxn[] = payload.recentTransactions.map((t) => {
    const zeroCb = isZeroCashbackTxn({
      status: t.status,
      subtype: t.subtype,
      recon: t.recon,
      cancelled_at: t.cancelledAt,
      type: t.type,
    });
    const absAmount = Math.abs(Math.round(Number(t.amount ?? 0)));
    return {
      id: t.id,
      ngay: t.occurredAt,
      type: t.type,
      subtype: t.subtype,
      recon: t.recon,
      cancelled_at: t.cancelledAt,
      account_id: t.accountId ?? undefined,
      account_name: t.accountName ?? undefined,
      person_id: t.personId ?? undefined,
      person_name: t.personLabel || t.personName || null,
      category_name: t.categoryName ?? null,
      shop_name: t.shopSource || t.shopName || null,
      amount: absAmount,
      final_price: zeroCb
        ? absAmount
        : Math.abs(Math.round(Number(t.finalPrice ?? absAmount))),
      notes: t.notes ?? null,
      cashback_share_percent: zeroCb ? 0 : t.cashbackSharePercent,
      cashback_share_fixed: zeroCb ? 0 : t.cashbackShareFixed,
      status: t.status,
      recon_status: t.reconStatus,
      total_back: zeroCb ? 0 : t.totalBack,
      real_cashback_earned: zeroCb ? 0 : t.totalBack,
      persisted_cycle_tag: t.persistedCycleTag,
      debt_cycle_tag: t.debtCycleTag || t.effectiveDebtCycle,
      profit: zeroCb ? 0 : t.profit,
      shared_cashback: zeroCb ? 0 : t.computedSumBack,
    };
  });

  const autopay_cycles: RawAutopayCycleRow[] = payload.pendingAutopay.map(
    (c) => ({
      cycle_id: c.id,
      cycle_month: c.cycleMonth,
      cluster_key: c.clusterKey,
      cluster_name: c.clusterName,
      source_bank_id: c.sourceBankId,
      source_account_name: c.sourceBankId
        ? (accountById.get(c.sourceBankId)?.accountName ?? null)
        : null,
      payment_due_day: c.paymentDueDay,
      due_date: c.dueDate,
      status: c.status,
      total_amount: c.totalAmount,
      export_bank: c.exportBank,
      notes: c.notes,
    }),
  );

  return {
    generated_at: payload.generatedAt,
    updated_at: payload.generatedAt,
    balances,
    cashback,
    debts,
    people: peopleList,
    recent_txns,
    autopay_cycles,
  };
}

export async function fetchViewsBootstrap(
  recentLimit = 200,
  overrideBase?: string,
): Promise<ViewsBootstrapPayload> {
  const endpoint = resolveApiUrl(
    `/api/v1/views/bootstrap?recentLimit=${recentLimit}`,
    overrideBase,
  );
  const response = await fetch(endpoint, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      `API HTTP ${response.status}: không thể tải /api/v1/views/bootstrap`,
    );
  }
  const json = (await response.json()) as {
    ok?: boolean;
    data?: ViewsBootstrapPayload;
    error?: { message?: string };
  };
  if (!json.ok || !json.data) {
    throw new Error(json.error?.message || "Dữ liệu bootstrap không hợp lệ");
  }
  return json.data;
}

export async function sendIntentCommand(
  prompt: string,
  options?: { dryRun?: boolean; overrideBase?: string },
): Promise<
  | { ok: true; result: IntentCommandResult }
  | { ok: false; code: string; message: string; status: number }
> {
  const res = await fetch(
    resolveApiUrl("/api/v1/intent", options?.overrideBase),
    {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        ...(options?.dryRun !== undefined ? { dryRun: options.dryRun } : {}),
      }),
    },
  );
  const json = (await res.json().catch(() => null)) as {
    ok?: boolean;
    data?: IntentCommandResult;
    error?: { code?: string; message?: string };
  } | null;
  if (!res.ok || !json?.ok || !json.data) {
    return {
      ok: false,
      code: json?.error?.code || "INTENT_ERROR",
      message: json?.error?.message || `HTTP ${res.status}`,
      status: res.status,
    };
  }
  return { ok: true, result: json.data };
}

export async function auditBalancesApi(
  claims: Array<{ label: string; real: string | number }>,
  overrideBase?: string,
): Promise<AuditBalancesResponse> {
  const res = await fetch(
    resolveApiUrl("/api/v1/balances/audit", overrideBase),
    {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claims }),
    },
  );
  const json = (await res.json().catch(() => null)) as {
    ok?: boolean;
    data?: AuditBalanceEntry[];
    error?: {
      code?: string;
      message?: string;
      details?: { candidates?: string[] };
    };
  } | null;
  if (!res.ok || !json?.ok || !json.data) {
    return {
      ok: false,
      code: json?.error?.code || "AUDIT_ERROR",
      message: json?.error?.message || `HTTP ${res.status}`,
      candidates: Array.isArray(json?.error?.details?.candidates)
        ? json.error.details.candidates
        : undefined,
    };
  }
  return { ok: true, results: json.data };
}

export async function confirmRefundApi(
  input: {
    originalTxnId: string;
    refundAmount?: number;
    notes?: string;
    idempotencyKey?: string;
  },
  overrideBase?: string,
): Promise<
  | { ok: true; data: ConfirmRefundApiResult }
  | { ok: false; code: string; message: string }
> {
  const res = await fetch(
    resolveApiUrl("/api/v1/refunds/confirm", overrideBase),
    {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  const json = (await res.json().catch(() => null)) as {
    ok?: boolean;
    data?: ConfirmRefundApiResult;
    error?: { code?: string; message?: string };
  } | null;
  if (!res.ok || !json?.ok || !json.data) {
    return {
      ok: false,
      code: json?.error?.code || "REFUND_ERROR",
      message: json?.error?.message || `HTTP ${res.status}`,
    };
  }
  return { ok: true, data: json.data };
}

export async function listAliasesApi(
  overrideBase?: string,
): Promise<AliasItem[]> {
  const res = await fetch(resolveApiUrl("/api/v1/aliases", overrideBase), {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: không thể tải danh sách alias`);
  }
  const json = (await res.json()) as { ok?: boolean; data?: AliasItem[] };
  return json.data ?? [];
}

export async function resolveAliasApi(
  query: string,
  targetType: "account" | "person" = "account",
  overrideBase?: string,
): Promise<string[]> {
  const qs = new URLSearchParams({ query, targetType }).toString();
  const res = await fetch(
    resolveApiUrl(`/api/v1/aliases?${qs}`, overrideBase),
    {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    },
  );
  if (!res.ok) return [];
  const json = (await res.json()) as {
    ok?: boolean;
    data?: { matches?: string[] };
  };
  return json.data?.matches ?? [];
}

export async function setAliasApi(
  input: {
    alias: string;
    targetName: string;
    targetType?: "account" | "person";
    notes?: string;
  },
  overrideBase?: string,
): Promise<
  { ok: true; data: AliasItem } | { ok: false; code: string; message: string }
> {
  const res = await fetch(resolveApiUrl("/api/v1/aliases", overrideBase), {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const json = (await res.json().catch(() => null)) as {
    ok?: boolean;
    data?: AliasItem;
    error?: { code?: string; message?: string };
  } | null;
  if (!res.ok || !json?.ok || !json.data) {
    return {
      ok: false,
      code: json?.error?.code || "ALIAS_ERROR",
      message: json?.error?.message || `HTTP ${res.status}`,
    };
  }
  return { ok: true, data: json.data };
}

function mapLiveStatus(
  raw: RawTxn,
  entityKind: EntityKind = "card",
): {
  statusKey: TransactionStatusKey;
  statusLabel: string;
  tabGroup: TransactionItem["tabGroup"];
} {
  const isRefunded =
    raw.subtype === "refunded" ||
    raw.recon === "refunded" ||
    raw.category_name?.toLowerCase() === "refund";
  const isRepaymentOrIncome =
    raw.type === "income" ||
    raw.subtype === "repayment" ||
    raw.subtype === "refund" ||
    isRefunded;
  const isWaitingRefund =
    !isRefunded &&
    (raw.status === "waiting_refund" ||
      raw.subtype === "waiting_refund" ||
      raw.recon === "waiting_refund" ||
      (raw.type === "expense" && /chờ hoàn/i.test(raw.notes || "")));

  if (isRefunded) {
    return { statusKey: "posted", statusLabel: "Đã hoàn", tabGroup: "refund" };
  }

  if (entityKind === "person") {
    if (isWaitingRefund) {
      return {
        statusKey: "waiting_refund",
        statusLabel: "Chờ hoàn",
        tabGroup: "refund",
      };
    }
    if (isRepaymentOrIncome) {
      return { statusKey: "posted", statusLabel: "Đã trả", tabGroup: "batch" };
    }
    if (raw.recon_status === "locked") {
      return {
        statusKey: "locked",
        statusLabel: "Đã đối soát",
        tabGroup: "lent",
      };
    }
    return { statusKey: "lent", statusLabel: "Quẹt hộ", tabGroup: "lent" };
  }

  if (entityKind === "bank") {
    if (
      raw.type === "transfer" ||
      raw.status === "pending_batch" ||
      raw.subtype === "batch_clear"
    ) {
      return {
        statusKey: raw.status === "pending_batch" ? "pending_batch" : "posted",
        statusLabel:
          raw.status === "pending_batch" ? "Chờ trả Batch" : "Chuyển khoản",
        tabGroup: "batch",
      };
    }
    if (isRepaymentOrIncome) {
      return {
        statusKey: "posted",
        statusLabel: "Thu vào",
        tabGroup: "refund",
      };
    }
    if (raw.recon_status === "locked") {
      return {
        statusKey: "locked",
        statusLabel: "Đã đối soát",
        tabGroup: "expense",
      };
    }
    return {
      statusKey: "posted",
      statusLabel: "Hoàn tất",
      tabGroup: "expense",
    };
  }

  if (isWaitingRefund) {
    return {
      statusKey: "waiting_refund",
      statusLabel: "Chờ hoàn",
      tabGroup: "refund",
    };
  }
  if (raw.recon_status === "locked") {
    return {
      statusKey: "locked",
      statusLabel: "Đã đối soát",
      tabGroup: "expense",
    };
  }
  if (raw.status === "pending_batch" || raw.subtype === "batch_clear") {
    return {
      statusKey: "pending_batch",
      statusLabel: "Chờ trả Batch",
      tabGroup: "batch",
    };
  }
  if (raw.person_name || raw.subtype === "lent") {
    return { statusKey: "lent", statusLabel: "Quẹt hộ", tabGroup: "lent" };
  }
  return {
    statusKey: "posted",
    statusLabel: "Hoàn tất",
    tabGroup: raw.type === "transfer" ? "batch" : "expense",
  };
}

function formatDateParts(rawDate?: string): { short: string; full: string } {
  if (!rawDate) return { short: "—", full: "—" };
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) {
    return { short: rawDate.slice(5, 10), full: rawDate };
  }
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return {
    short: `${dd}/${mm} • ${hh}:${mi}`,
    full: `${dd}/${mm}/${yyyy}, ${hh}:${mi}`,
  };
}

function buildNavCatalog(snap: FullSnapshotPayload): NavCatalog {
  const activeBalances = (snap.balances || []).filter(
    (b) => b.is_active !== false && b.is_active !== 0,
  );

  const cards: EntityNavItem[] = activeBalances
    .filter((b) => b.type === "credit_card")
    .sort((a, b) => (a.account_name || "").localeCompare(b.account_name || ""))
    .map((b) => ({
      id: b.account_id,
      entityId: b.account_id,
      name: b.account_name,
      kind: "card",
      subtitle: b.billing_day ? `SK ${b.billing_day}` : "Credit",
      amount: Number(b.available_balance ?? 0),
      imageUrl: b.image_url ?? null,
    }));

  const banks: EntityNavItem[] = activeBalances
    .filter((b) => b.type === "bank" || b.type === "investment")
    .sort((a, b) => Number(b.own_balance ?? 0) - Number(a.own_balance ?? 0))
    .map((b) => {
      const isYield = Boolean(b.is_yield_pocket);
      return {
        id: b.account_id,
        entityId: b.account_id,
        name: b.account_name,
        kind: "bank",
        subtitle: isYield
          ? "Hũ sinh lời"
          : b.type === "investment"
            ? "Đầu tư"
            : "Ngân hàng",
        amount: Number(
          isYield
            ? (b.own_balance ?? 0)
            : (b.available_balance ?? b.own_balance ?? 0),
        ),
        isYieldPocket: isYield,
        imageUrl: b.image_url ?? null,
      };
    });

  // Aggregate total net_debt & paid status per person across ALL cycles FIRST (merging shared-sheet people)
  const sharedGroups = buildSharedSheetPersonGroups(snap.people);
  const aggregatedDebts = aggregateDebtsByPerson(snap.debts, snap.people);

  const people: EntityNavItem[] = (snap.people || [])
    .filter((p) => !sharedGroups.secondaryIds.has(p.person_id))
    .map((p) => {
      const cleaned = cleanPersonName(p.person_name) || p.person_name;
      const stats = aggregatedDebts.get(cleaned.toLowerCase());
      const netDebt = stats?.netDebt ?? 0;
      const isPaid = Boolean(stats?.isPaid);
      const members = sharedGroups.membersByPrimaryId.get(p.person_id) || [p];
      const extraLabels = members
        .filter((m) => m.person_id !== p.person_id)
        .map((m) =>
          (
            m.person_label ||
            cleanPersonName(m.person_name) ||
            m.person_name
          ).trim(),
        )
        .filter(Boolean);
      return {
        id: p.person_id,
        entityId: p.person_id,
        name: cleaned,
        kind: "person" as const,
        subtitle:
          extraLabels.length > 0
            ? `Gộp Sheet • +${extraLabels.join(", ")}`
            : "Công nợ",
        amount: netDebt,
        isPaid,
        imageUrl: p.image_url ?? null,
        sheetUrl: p.sheet_url ?? null,
      };
    })
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  return { cards, banks, people };
}

function mapServices(
  rows?: RawService[],
  balances?: RawBalance[],
): ServiceItem[] {
  const balanceById = new Map<string, RawBalance>();
  const balanceByName = new Map<string, RawBalance>();
  for (const b of balances || []) {
    if (b.account_id) balanceById.set(b.account_id, b);
    if (b.account_name)
      balanceByName.set(b.account_name.trim().toLowerCase(), b);
  }

  return (rows || []).map((s) => {
    const matchedBalance =
      (s.account_id ? balanceById.get(s.account_id) : undefined) ||
      (s.account_name
        ? balanceByName.get(s.account_name.trim().toLowerCase())
        : undefined);
    const item: ServiceItem & { accountImageUrl?: string | null } = {
      id: s.id,
      name: s.name || "Dịch vụ",
      code: s.code || "",
      pricePerCycle: Number(s.price_per_cycle ?? 0),
      totalSlots: Number(s.total_slots ?? 0),
      isActive:
        s.is_active !== undefined && s.is_active !== null
          ? Boolean(s.is_active)
          : String(
              (s as { status?: string }).status ?? "active",
            ).toLowerCase() !== "inactive",
      accountId: s.account_id ?? matchedBalance?.account_id ?? null,
      accountName: s.account_name ?? matchedBalance?.account_name ?? null,
      accountImageUrl: matchedBalance?.image_url ?? null,
    };
    return item;
  });
}

function mapSubscriptions(
  rows?: RawSubscription[],
  people?: RawPerson[],
): SubscriptionItem[] {
  const personById = new Map<string, RawPerson>();
  const personByName = new Map<string, RawPerson>();
  for (const p of people || []) {
    if (p.person_id) personById.set(p.person_id, p);
    const cleaned = cleanPersonName(p.person_name).toLowerCase();
    if (cleaned) personByName.set(cleaned, p);
  }

  return (rows || []).map((sub) => {
    const cleanedSubName = cleanPersonName(sub.person_name);
    const matchedPerson =
      (sub.person_id ? personById.get(sub.person_id) : undefined) ||
      (cleanedSubName
        ? personByName.get(cleanedSubName.toLowerCase())
        : undefined);
    const resolvedPersonId = sub.person_id ?? matchedPerson?.person_id ?? null;
    const resolvedPersonName =
      cleanedSubName || cleanPersonName(matchedPerson?.person_name) || null;
    const item: SubscriptionItem & {
      memberImageUrl?: string | null;
      memberPersonId?: string | null;
    } = {
      id: sub.id,
      serviceId: sub.service_id,
      serviceName: sub.service_name || "Dịch vụ",
      serviceCode: sub.service_code ?? null,
      servicePrice: Number(sub.service_price ?? 0),
      totalSlots: Number(sub.total_slots ?? 0),
      slotNumber: Number(sub.slot_number ?? 0),
      personId: resolvedPersonId,
      personName: resolvedPersonName,
      personLabel: sub.person_label ?? null,
      accountId: sub.account_id ?? null,
      accountName: sub.account_name ?? null,
      isActive: Boolean(sub.is_active),
      isSynced: Boolean(sub.is_synced),
      nextDue: sub.next_due ?? null,
      prepaidUntil: sub.prepaid_until ?? null,
      lastSyncedAt: sub.last_synced_at ?? null,
      memberImageUrl: matchedPerson?.image_url ?? null,
      memberPersonId: resolvedPersonId,
    };
    return item;
  });
}

function mapBatches(rows?: RawBatchRow[]): BatchItem[] {
  return (rows || []).map((b) => ({
    batchItemId: b.batch_item_id,
    batchId: b.batch_id,
    batchName: b.batch_name || `Batch ${b.month_year || ""}`.trim(),
    monthYear: b.month_year || "—",
    phaseName: b.phase_name ?? null,
    sourceAccountName: b.source_account_name ?? null,
    amount: Number(b.amount ?? 0),
    itemStatus: b.item_status || "pending",
    targetCardName: b.target_card_name ?? null,
    clearedLinkedBankName: b.cleared_linked_bank_name ?? null,
    note: b.note ?? null,
    createdAt: b.created_at ?? null,
  }));
}

function mapAutopayCycles(rows?: RawAutopayCycleRow[]): AutopayCycleItem[] {
  return (rows || []).map((c) => ({
    cycleId: c.cycle_id,
    cycleMonth: c.cycle_month || "—",
    clusterKey: c.cluster_key || "",
    clusterName: c.cluster_name || c.cluster_key || "Cụm thẻ",
    sourceBankId: c.source_bank_id ?? null,
    sourceAccountName: c.source_account_name ?? null,
    paymentDueDay: c.payment_due_day ?? null,
    dueDate: c.due_date ?? null,
    status: c.status || "pending",
    totalAmount: Number(c.total_amount ?? 0),
    fundedConfirmedAt: c.funded_confirmed_at ?? null,
    completedAt: c.completed_at ?? null,
    lastNotifiedStage: c.last_notified_stage ?? null,
    notes: c.notes ?? null,
    itemId: c.item_id ?? null,
    cardAccountId: c.card_account_id ?? null,
    cardAccountName: c.card_account_name ?? null,
    statementAmount: Number(c.statement_amount ?? 0),
    itemStatus: c.item_status ?? null,
    sheetSyncStatus: c.sheet_sync_status ?? null,
    sheetSyncedAt: c.sheet_synced_at ?? null,
    sheetSyncBank: c.sheet_sync_bank ?? null,
    bankOutTxnId: c.bank_out_txn_id ?? null,
    cardInTxnId: c.card_in_txn_id ?? null,
    exportBank: c.export_bank ?? null,
    settledAmount: c.settled_amount != null ? Number(c.settled_amount) : null,
  }));
}

const EXCLUDED_CASHBACK_CATEGORIES = new Set([
  "bank fee",
  "foreign currency fee",
  "credit pay",
  "internal transfer",
  "balance adjustment",
  "repayment",
  "cashback income",
  "create initial",
  "withdraw",
  "saving",
  "phí ngân hàng",
  "phí ngoại tệ",
  "trả thẻ",
  "trả thẻ / batch",
  "chuyển khoản nội bộ",
  "chuyển khoản",
  "điều chỉnh số dư",
  "hoàn nợ",
  "tiền hoàn",
  "rút tiền",
  "tiết kiệm",
]);

interface TxnCashbackReplay {
  uncappedEstBack: number;
  realEstCardBack: number;
  sharedBack: number;
  profitAmount: number;
  cardRuleRateLabel: string;
  isExcludedFromCashback: boolean;
}

const EXCLUDED_DEBT_PEOPLE = new Set([
  "test user",
  "rei",
  "thắm",
  "tham",
  "aeec512a-9478-4c17-9154-b4fc80f8e02b",
]);

function isExcludedDebtPerson(
  name?: string | null,
  personId?: string | null,
): boolean {
  const cleaned = cleanPersonName(name).toLowerCase();
  const idNorm = (personId || "").trim().toLowerCase();
  return (
    EXCLUDED_DEBT_PEOPLE.has(cleaned) ||
    (Boolean(idNorm) && EXCLUDED_DEBT_PEOPLE.has(idNorm))
  );
}

interface AggregatedPersonDebt {
  personId: string;
  personName: string;
  personImageUrl: string | null;
  latestCycle: string;
  totalOriginal: number;
  totalCashback: number;
  totalFinalPrice: number;
  totalRepaid: number;
  rawNetDebt: number;
  netDebt: number;
  isPaid: boolean;
}

interface SharedSheetPersonGroups {
  canonicalByName: Map<string, RawPerson>;
  canonicalById: Map<string, RawPerson>;
  membersByPrimaryId: Map<string, RawPerson[]>;
  labelByName: Map<string, string>;
  secondaryIds: Set<string>;
}

function buildSharedSheetPersonGroups(
  people?: RawPerson[],
): SharedSheetPersonGroups {
  const bySheetUrl = new Map<string, RawPerson[]>();
  const labelByName = new Map<string, string>();
  for (const p of people || []) {
    const cleaned = cleanPersonName(p.person_name) || p.person_name || "";
    const displayLabel = (p.person_label || cleaned).trim();
    if (cleaned) labelByName.set(cleaned.toLowerCase(), displayLabel);
    if (displayLabel) labelByName.set(displayLabel.toLowerCase(), displayLabel);

    const url = (p.sheet_url || "").trim().toLowerCase();
    if (!url) continue;
    const list = bySheetUrl.get(url) || [];
    list.push(p);
    bySheetUrl.set(url, list);
  }

  const canonicalByName = new Map<string, RawPerson>();
  const canonicalById = new Map<string, RawPerson>();
  const membersByPrimaryId = new Map<string, RawPerson[]>();
  const secondaryIds = new Set<string>();

  for (const group of bySheetUrl.values()) {
    if (group.length <= 1) continue;
    // Choose primary person: prefer non-slug name without hyphen (e.g. "My" over "nhu-le"), then shorter name
    const sorted = [...group].sort((a, b) => {
      const aName = cleanPersonName(a.person_name);
      const bName = cleanPersonName(b.person_name);
      const aHyphen = aName.includes("-") ? 1 : 0;
      const bHyphen = bName.includes("-") ? 1 : 0;
      if (aHyphen !== bHyphen) return aHyphen - bHyphen;
      return aName.length - bName.length;
    });
    const primary = sorted[0];
    if (!primary) continue;
    membersByPrimaryId.set(primary.person_id, sorted);
    for (const member of sorted) {
      canonicalById.set(member.person_id, primary);
      const cleaned = cleanPersonName(member.person_name).toLowerCase();
      const labelLower = (member.person_label || "").trim().toLowerCase();
      if (cleaned) canonicalByName.set(cleaned, primary);
      if (labelLower) canonicalByName.set(labelLower, primary);
      if (member.person_id !== primary.person_id) {
        secondaryIds.add(member.person_id);
      }
    }
  }

  return {
    canonicalByName,
    canonicalById,
    membersByPrimaryId,
    labelByName,
    secondaryIds,
  };
}

function aggregateDebtsByPerson(
  debts?: RawDebt[],
  people?: RawPerson[],
): Map<string, AggregatedPersonDebt> {
  const sharedGroups = buildSharedSheetPersonGroups(people);
  const map = new Map<string, AggregatedPersonDebt>();
  for (const d of debts || []) {
    const rawCleaned = cleanPersonName(d.person_name) || d.person_name || "";
    const canonical =
      (d.person_id ? sharedGroups.canonicalById.get(d.person_id) : undefined) ||
      sharedGroups.canonicalByName.get(rawCleaned.toLowerCase());
    const cleanedName = canonical
      ? cleanPersonName(canonical.person_name) || canonical.person_name
      : rawCleaned;
    const key = cleanedName.toLowerCase();
    if (!key) continue;

    const totalOriginal = Number(d.total_original ?? 0);
    const totalCashback = Number(d.total_cashback ?? 0);
    const totalFinalPrice = Number(d.total_final_price ?? 0);
    const totalRepaid = Number(d.total_repaid ?? 0);
    const rowSignedNet =
      totalFinalPrice !== 0 || totalRepaid !== 0
        ? totalFinalPrice - totalRepaid
        : Number(d.net_debt ?? 0);

    const prev = map.get(key);
    if (prev) {
      prev.totalOriginal += totalOriginal;
      prev.totalCashback += totalCashback;
      prev.totalFinalPrice += totalFinalPrice;
      prev.totalRepaid += totalRepaid;
      prev.rawNetDebt += rowSignedNet;
      if (
        d.debt_cycle_tag &&
        (!prev.latestCycle || d.debt_cycle_tag > prev.latestCycle)
      ) {
        prev.latestCycle = d.debt_cycle_tag;
      }
      if (!prev.personImageUrl && (canonical?.image_url || d.image_url)) {
        prev.personImageUrl = canonical?.image_url ?? d.image_url ?? null;
      }
    } else {
      map.set(key, {
        personId: canonical?.person_id || d.person_id,
        personName: cleanedName,
        personImageUrl: canonical?.image_url ?? d.image_url ?? null,
        latestCycle: d.debt_cycle_tag || "",
        totalOriginal,
        totalCashback,
        totalFinalPrice,
        totalRepaid,
        rawNetDebt: rowSignedNet,
        netDebt: 0,
        isPaid: false,
      });
    }
  }

  for (const agg of map.values()) {
    const isPaid =
      agg.totalFinalPrice > 0 && agg.totalRepaid >= agg.totalFinalPrice;
    agg.isPaid = isPaid;
    agg.netDebt = isPaid ? 0 : Math.max(0, Math.round(agg.rawNetDebt));
  }

  return map;
}

function inferShopNameFromNotes(notes?: string | null): string | null {
  const n = (notes || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!n) return null;

  if (
    n.includes("shopee food") ||
    n.includes("shopeefood") ||
    n.includes("nowfood")
  ) {
    return "ShopeeFood";
  }
  if (n.includes("shopee")) return "Shopee";
  if (n.includes("tiktok") || n.includes("tik tok")) return "TikTok";
  if (n.includes("lazada")) return "Lazada";
  if (/\btiki\b/.test(n) || n.includes("tiki.vn")) return "Tiki";
  if (n.includes("grab")) return "Grab";
  if (n.includes("youtube")) return "YouTube";
  if (n.includes("icloud")) return "iCloud";
  if (n.includes("google one")) return "Google One";
  if (n.includes("vnpay")) return "VNPAY";
  if (n.includes("highlands")) return "Highlands Coffee";
  if (n.includes("generali")) return "Generali";
  if (/\bpvi\b/.test(n) || n.includes("bao hiem pvi")) return "PVI";
  if (n.includes("momo")) return "MoMo";
  if (n.includes("netflix")) return "Netflix";
  if (n.includes("spotify")) return "Spotify";

  return null;
}

function buildShopImageByNameMap(txns?: RawTxn[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const t of txns || []) {
    const name = (t.shop_name || "").trim().toLowerCase();
    const img = (t.shop_image_url || "").trim();
    if (name && img && !map.has(name)) {
      map.set(name, img);
    }
  }
  return map;
}

function isExcludedTxnFromCashback(
  raw: RawTxn,
  isCreditCardTxn: boolean,
): boolean {
  if (isZeroCashbackTxn(raw)) return true;
  if (!isCreditCardTxn) return true;
  if (raw.type !== "expense") return true;
  if (
    raw.subtype === "repayment" ||
    raw.subtype === "refund" ||
    raw.subtype === "waiting_refund" ||
    raw.subtype === "refunded" ||
    raw.subtype === "batch_clear"
  ) {
    return true;
  }
  const catLower = (raw.category_name || "").trim().toLowerCase();
  if (catLower && EXCLUDED_CASHBACK_CATEGORIES.has(catLower)) {
    return true;
  }
  return false;
}

function computeSharedBack(
  raw: RawTxn,
  amt: number,
  isPositive: boolean,
  isTransfer: boolean,
): number {
  const hasPerson = Boolean(raw.person_id || cleanPersonName(raw.person_name));
  // Personal transactions (no person) NEVER have shared cashback — 100% of card cashback is Profit!
  if (!hasPerson || isPositive || isTransfer) return 0;

  const explicitShared = Math.abs(Number(raw.shared_cashback ?? 0));
  if (explicitShared > 0) return Math.round(explicitShared);

  const fixed = Math.abs(Number(raw.cashback_share_fixed ?? 0));
  if (fixed > 0) return Math.round(fixed);

  const pct = Math.abs(Number(raw.cashback_share_percent ?? 0));
  if (pct > 0 && amt > 0) return Math.round((amt * pct) / 100);
  if (hasPerson && !isPositive && !isTransfer && raw.final_price != null) {
    const fp = Math.abs(Number(raw.final_price));
    if (fp > 0 && fp < amt) {
      return Math.max(0, Math.round(amt - fp));
    }
  }
  return 0;
}

function resolveCardCashbackRule(
  acct: RawBalance | undefined,
  accountName: string | undefined,
  amt: number,
  realCb: number,
): { rate: number; label: string; defaultCap: number } {
  const cashbackType = (acct?.cashback_type || "").toLowerCase();
  const nameLower = (acct?.account_name || accountName || "").toLowerCase();

  let rate = 0;
  let defaultCap = 0;

  if (cashbackType === "vib_max_elite" || nameLower.includes("vib max")) {
    rate = 0.1;
    defaultCap = 1500000;
  } else if (
    cashbackType === "vib_online_2in1" ||
    nameLower.includes("online 2in1")
  ) {
    rate = 0.06;
    defaultCap = 600000;
  } else if (
    cashbackType === "vib_super_card" ||
    nameLower.includes("super card")
  ) {
    rate = 0.15;
    defaultCap = 1000000;
  } else if (
    cashbackType === "vpbank_lady" ||
    nameLower.includes("vpbank lady")
  ) {
    rate = 0.15;
    defaultCap = 600000;
  } else if (realCb > 0 && amt > 0) {
    rate = realCb / amt;
  }

  const pctLabel =
    rate > 0 ? `${Math.round(rate * 1000) / 10}%` : realCb > 0 ? "Real" : "0%";
  return { rate, label: pctLabel, defaultCap };
}

function getTxnReplayKey(raw: RawTxn, idx: number): string {
  return raw.id ? raw.id : `__idx_${idx}`;
}

function runChronologicalCashbackReplay(
  snap: FullSnapshotPayload,
  balanceById: Map<string, RawBalance>,
  balanceByName: Map<string, RawBalance>,
): Map<string, TxnCashbackReplay> {
  const replayMap = new Map<string, TxnCashbackReplay>();

  // Build max_cashback_cap lookup by (accountId, cycleTag) and fallback by accountId
  const capByAcctCycle = new Map<string, number>();
  const capByAcct = new Map<string, number>();
  for (const c of snap.cashback || []) {
    const cap = Number(c.max_cashback_cap ?? 0);
    if (cap <= 0) continue;
    const acctKey = c.account_id || (c.account_name || "").trim().toLowerCase();
    if (!acctKey) continue;
    if (c.cycle_tag) {
      capByAcctCycle.set(`${acctKey}::${c.cycle_tag}`, cap);
    }
    if (!capByAcct.has(acctKey)) {
      capByAcct.set(acctKey, cap);
    }
  }

  interface PendingGroupItem {
    key: string;
    raw: RawTxn;
    acct: RawBalance | undefined;
    amt: number;
    sharedBack: number;
    timestamp: number;
  }

  const groups = new Map<
    string,
    { acctKey: string; cycleTag: string; items: PendingGroupItem[] }
  >();

  (snap.recent_txns || []).forEach((raw, idx) => {
    const key = getTxnReplayKey(raw, idx);
    const amt = Math.abs(Number(raw.amount ?? 0));
    const isPositive =
      raw.type === "income" ||
      raw.subtype === "repayment" ||
      raw.subtype === "refund";
    const isTransfer = raw.type === "transfer";

    const fromAcct =
      (raw.account_id ? balanceById.get(raw.account_id) : undefined) ||
      (raw.account_name
        ? balanceByName.get(raw.account_name.trim().toLowerCase())
        : undefined);
    const isCreditCardTxn = fromAcct?.type === "credit_card";

    const sharedBack = computeSharedBack(raw, amt, isPositive, isTransfer);
    const excluded = isExcludedTxnFromCashback(raw, isCreditCardTxn);

    // Default entry (for excluded / non-card / non-expense txns)
    replayMap.set(key, {
      uncappedEstBack: 0,
      realEstCardBack: 0,
      sharedBack,
      profitAmount: 0 - sharedBack,
      cardRuleRateLabel: "0%",
      isExcludedFromCashback: excluded,
    });

    if (!excluded && amt > 0) {
      const acctKey =
        fromAcct?.account_id ||
        raw.account_id ||
        (raw.account_name || "").trim().toLowerCase();
      const cycleTag = raw.persisted_cycle_tag || raw.debt_cycle_tag || "";
      const groupKey = `${acctKey}::${cycleTag}`;
      const parsedTs = raw.ngay ? new Date(raw.ngay).getTime() : 0;
      const timestamp = Number.isNaN(parsedTs) ? 0 : parsedTs;

      let group = groups.get(groupKey);
      if (!group) {
        group = { acctKey, cycleTag, items: [] };
        groups.set(groupKey, group);
      }
      group.items.push({
        key,
        raw,
        acct: fromAcct,
        amt,
        sharedBack,
        timestamp,
      });
    }
  });

  // Replay each (account, cycle) group chronologically oldest -> newest
  for (const group of groups.values()) {
    group.items.sort((a, b) => {
      if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
      return a.key.localeCompare(b.key);
    });

    const sampleItem = group.items[0];
    if (!sampleItem) continue;
    const sampleRule = resolveCardCashbackRule(
      sampleItem.acct,
      sampleItem.raw.account_name,
      sampleItem.amt,
      Math.abs(Number(sampleItem.raw.real_cashback_earned ?? 0)),
    );

    const maxCap =
      capByAcctCycle.get(`${group.acctKey}::${group.cycleTag}`) ??
      capByAcct.get(group.acctKey) ??
      sampleRule.defaultCap;

    let remainingCap = maxCap;

    for (const item of group.items) {
      const realCb = Math.abs(Number(item.raw.real_cashback_earned ?? 0));
      const sqlRuleBack = Math.abs(Number(item.raw.total_back ?? 0));
      const rule = resolveCardCashbackRule(
        item.acct,
        item.raw.account_name,
        item.amt,
        realCb,
      );
      const uncappedEstBack = Math.max(
        rule.rate > 0 ? Math.round(item.amt * rule.rate) : 0,
        Math.round(realCb),
        Math.round(sqlRuleBack),
      );
      const realEstCardBack =
        maxCap > 0 ? Math.min(uncappedEstBack, remainingCap) : uncappedEstBack;
      remainingCap = Math.max(0, remainingCap - realEstCardBack);
      const profitAmount = realEstCardBack - item.sharedBack;
      const effectiveRateLabel =
        rule.rate > 0
          ? rule.label
          : uncappedEstBack > 0 && item.amt > 0
            ? `${Math.round((uncappedEstBack / item.amt) * 1000) / 10}%`
            : rule.label;

      replayMap.set(item.key, {
        uncappedEstBack,
        realEstCardBack,
        sharedBack: item.sharedBack,
        profitAmount,
        cardRuleRateLabel: effectiveRateLabel,
        isExcludedFromCashback: false,
      });
    }
  }

  return replayMap;
}

function mapRawTxn(
  raw: RawTxn,
  idx: number,
  fallbackCycle: string,
  personImageByName: Map<string, string | null>,
  balanceById: Map<string, RawBalance>,
  balanceByName: Map<string, RawBalance>,
  replayMap: Map<string, TxnCashbackReplay>,
  shopImageByName: Map<string, string>,
  entityKind: EntityKind = "card",
): TransactionItem {
  const mapped = mapLiveStatus(raw, entityKind);
  const amt = Math.abs(Number(raw.amount ?? 0));
  const isPositive =
    raw.type === "income" ||
    raw.subtype === "repayment" ||
    raw.subtype === "refund";
  const signedAmt = isPositive ? amt : -amt;
  const isTransfer = raw.type === "transfer";

  const fromAcct =
    (raw.account_id ? balanceById.get(raw.account_id) : undefined) ||
    (raw.account_name
      ? balanceByName.get(raw.account_name.trim().toLowerCase())
      : undefined);
  const targetAcct = raw.target_account_name
    ? balanceByName.get(raw.target_account_name.trim().toLowerCase())
    : undefined;

  const zeroCb = isZeroCashbackTxn(raw);
  const realCashbackEarned = zeroCb
    ? 0
    : Math.abs(Number(raw.real_cashback_earned ?? 0));
  const replay = replayMap.get(getTxnReplayKey(raw, idx));
  const sharedCb = zeroCb
    ? 0
    : replay
      ? replay.sharedBack
      : computeSharedBack(raw, amt, isPositive, isTransfer);
  const uncappedEstBack = zeroCb ? 0 : replay ? replay.uncappedEstBack : 0;
  const realEstCardBack = zeroCb ? 0 : replay ? replay.realEstCardBack : 0;
  const isExcludedFromCashback =
    zeroCb || (replay ? replay.isExcludedFromCashback : true);
  const cardRuleRateLabel = zeroCb
    ? "0%"
    : replay
      ? replay.cardRuleRateLabel
      : "0%";
  const profit = zeroCb
    ? 0
    : replay
      ? replay.profitAmount
      : realEstCardBack - sharedCb;
  const isReconLocked = raw.recon_status === "locked";

  const finalPrice = zeroCb
    ? amt
    : Math.abs(Number(raw.final_price ?? Math.max(0, amt - sharedCb)));

  const dt = formatDateParts(raw.ngay);
  const pct = zeroCb ? 0 : Number(raw.cashback_share_percent ?? 0);
  const fixed = zeroCb ? 0 : Number(raw.cashback_share_fixed ?? 0);
  const backRate = zeroCb
    ? "0%"
    : pct > 0
      ? `${pct}%`
      : fixed > 0
        ? `+${Math.round(fixed / 1000)}k`
        : sharedCb > 0 && amt > 0
          ? `${Math.round((sharedCb / amt) * 100)}%`
          : "0%";
  const cleanedPerson = cleanPersonName(raw.person_name);
  const personImageUrl = cleanedPerson
    ? (personImageByName.get(cleanedPerson.toLowerCase()) ?? null)
    : null;
  const fromAccountImageUrl =
    fromAcct?.image_url ?? raw.account_image_url ?? null;
  const targetAccountImageUrl = targetAcct?.image_url ?? null;

  const explicitShopName = (raw.shop_name || "").trim();
  const inferredShopName = explicitShopName
    ? null
    : inferShopNameFromNotes(raw.notes);
  const resolvedShopName = explicitShopName || inferredShopName || "";
  const resolvedShopImageUrl =
    raw.shop_image_url ??
    (resolvedShopName
      ? (shopImageByName.get(resolvedShopName.toLowerCase()) ?? null)
      : null);
  // If we inferred a known brand from notes and have no DB shop_image_url, avoid letting a
  // generic category_image_url shadow the brand vector badge in EntityAvatar/brandIcons.tsx.
  const resolvedCategoryImageUrl =
    !resolvedShopImageUrl && inferredShopName
      ? null
      : (raw.category_image_url ?? null);

  return {
    id: raw.id || `live-txn-${idx}`,
    title: raw.notes || resolvedShopName || raw.category_name || "Giao dịch",
    category: raw.category_name || (isTransfer ? "Chuyển khoản" : "Chi tiêu"),
    shop: resolvedShopName || raw.account_name || "—",
    debtor: cleanedPerson || "Cá nhân",
    cycle: raw.persisted_cycle_tag || raw.debt_cycle_tag || fallbackCycle,
    backRate,
    amount: signedAmt,
    originalAmount: amt,
    cashbackAmount: sharedCb ? -sharedCb : 0,
    estCardBack: realEstCardBack,
    uncappedEstBack,
    realEstCardBack,
    isExcludedFromCashback,
    isReconLocked,
    cardRuleRateLabel,
    realCashbackEarned,
    profitAmount: profit,
    finalPrice,
    dateShort: dt.short,
    dateFull: dt.full,
    statusKey: mapped.statusKey,
    statusLabel: mapped.statusLabel,
    icon: isPositive ? "arrow-down-left" : "shopping-bag",
    tabGroup: mapped.tabGroup,
    note: raw.notes || "Không có ghi chú",
    shopImageUrl: resolvedShopImageUrl,
    categoryImageUrl: resolvedCategoryImageUrl,
    accountImageUrl: raw.account_image_url ?? fromAccountImageUrl,
    fromAccountImageUrl,
    targetAccountImageUrl,
    personImageUrl,
    fromAccountName: raw.account_name ?? null,
    targetAccountName: raw.target_account_name ?? null,
    accountName: raw.account_name ?? null,
    isTransfer,
    transferTarget: raw.target_account_name
      ? {
          label: raw.target_account_name,
          source: raw.account_name || "Tài khoản nguồn",
          dest: raw.target_account_name,
          ref: raw.id.slice(0, 8),
          amount: amt,
        }
      : undefined,
    timeline: [
      {
        id: `${raw.id}-t1`,
        date: dt.short,
        title: "Đã ghi nhận vào VPS sqld",
        subtitle:
          `${raw.account_name || ""} • ${raw.category_name || raw.type || ""}`.trim(),
        tone: "success",
        icon: "check",
      },
      ...(cleanedPerson
        ? [
            {
              id: `${raw.id}-t2`,
              date: dt.short,
              title: `Ghi nợ ${cleanedPerson} (${backRate})`,
              subtitle: `Final Price: ${finalPrice.toLocaleString("vi-VN")} ₫`,
              tone: "info" as const,
              icon: "user-check" as const,
            },
          ]
        : []),
      ...(raw.recon_status === "locked"
        ? [
            {
              id: `${raw.id}-t3`,
              date: dt.short,
              title: "Đã đối soát & khóa sổ",
              subtitle: "reconciled_locked",
              tone: "locked" as const,
              icon: "lock" as const,
            },
          ]
        : []),
    ],
  };
}

const DONE_BATCH_STATUSES = new Set([
  "completed",
  "cleared",
  "done",
  "cancelled",
  "paid",
  "manual_paid",
  "confirmed_paid",
  "skipped",
  "skipped_zero",
  "archived",
]);

function computePendingBatchStats(
  acct: RawBalance | undefined,
  acctNameLower: string,
  batches: BatchItem[],
  autopayCycles: AutopayCycleItem[],
): { pendingBatchAmount: number; pendingBatchCount: number } {
  let amount = 0;
  let count = 0;

  for (const b of batches) {
    const st = (b.itemStatus || "").trim().toLowerCase();
    if (DONE_BATCH_STATUSES.has(st)) continue;
    const matchesTarget =
      (b.targetCardName || "").trim().toLowerCase() === acctNameLower;
    const matchesSource =
      (b.sourceAccountName || "").trim().toLowerCase() === acctNameLower;
    if (matchesTarget || matchesSource) {
      count += 1;
      amount += Math.abs(Number(b.amount ?? 0));
    }
  }

  for (const c of autopayCycles) {
    const cycleSt = (c.status || "").trim().toLowerCase();
    const itemSt = (c.itemStatus || "").trim().toLowerCase();
    if (
      DONE_BATCH_STATUSES.has(cycleSt) ||
      (itemSt && DONE_BATCH_STATUSES.has(itemSt))
    )
      continue;

    const matchesCard =
      (acct?.account_id && c.cardAccountId === acct.account_id) ||
      (c.cardAccountName || "").trim().toLowerCase() === acctNameLower;
    const matchesSource =
      (acct?.account_id && c.sourceBankId === acct.account_id) ||
      (c.sourceAccountName || "").trim().toLowerCase() === acctNameLower;

    if (matchesCard || matchesSource) {
      count += 1;
      amount += Math.abs(Number(c.statementAmount || c.totalAmount || 0));
    }
  }

  return { pendingBatchAmount: amount, pendingBatchCount: count };
}

export function projectLiveSnapshot(
  snap: FullSnapshotPayload,
  entity: EntitySelection,
  cycle: string,
): CardDashboardData {
  const baseMock = getMockVibMaxData(cycle);
  const navCatalog = buildNavCatalog(snap);
  const lastSyncedAt =
    snap.generated_at || snap.updated_at || new Date().toISOString();
  const services = mapServices(snap.services, snap.balances);
  const subscriptions = mapSubscriptions(snap.subscriptions, snap.people);
  const batches = mapBatches(snap.batches);
  const autopayCycles = mapAutopayCycles(snap.autopay_cycles);

  const balanceById = new Map<string, RawBalance>();
  const balanceByName = new Map<string, RawBalance>();
  for (const b of snap.balances || []) {
    if (b.account_id) balanceById.set(b.account_id, b);
    if (b.account_name)
      balanceByName.set(b.account_name.trim().toLowerCase(), b);
  }

  const personImageByName = new Map<string, string | null>();
  for (const p of snap.people || []) {
    const cleaned = cleanPersonName(p.person_name);
    if (cleaned) {
      personImageByName.set(cleaned.toLowerCase(), p.image_url ?? null);
    }
  }

  // Run chronological cap-aware cashback replay across ALL recent_txns FIRST
  const replayMap = runChronologicalCashbackReplay(
    snap,
    balanceById,
    balanceByName,
  );
  const shopImageByName = buildShopImageByNameMap(snap.recent_txns);

  // Build allTransactions across every account/person for Overview Dashboard
  const allTransactions: TransactionItem[] = (snap.recent_txns || []).map(
    (t, idx) => {
      const acct =
        (t.account_id ? balanceById.get(t.account_id) : undefined) ||
        (t.account_name
          ? balanceByName.get(t.account_name.trim().toLowerCase())
          : undefined);
      const kind: EntityKind = acct?.type === "credit_card" ? "card" : "bank";
      return mapRawTxn(
        t,
        idx,
        cycle,
        personImageByName,
        balanceById,
        balanceByName,
        replayMap,
        shopImageByName,
        kind,
      );
    },
  );

  // Aggregate cross-cycle debts per person FIRST (merging shared-sheet people like My + Như Lê)
  const sharedGroups = buildSharedSheetPersonGroups(snap.people);
  const aggregatedDebts = aggregateDebtsByPerson(snap.debts, snap.people);

  const allDebts: NonNullable<CardDashboardData["allDebts"]> = Array.from(
    aggregatedDebts.values(),
  )
    .filter((agg) => !isExcludedDebtPerson(agg.personName, agg.personId))
    .map((agg) => ({
      personId: agg.personId,
      personName: agg.personName,
      personImageUrl:
        agg.personImageUrl ??
        personImageByName.get(agg.personName.toLowerCase()) ??
        null,
      cycle: agg.latestCycle || cycle,
      totalOriginal: agg.totalOriginal,
      totalCashback: agg.totalCashback,
      totalFinalPrice: agg.totalFinalPrice,
      totalRepaid: agg.totalRepaid,
      netDebt: agg.netDebt,
      isPaid: agg.isPaid,
    }));

  // Build people dictionary for modals (accessible by both clean name and @name)
  const peopleDict: Record<string, PersonDebtSummary> = {};
  for (const p of snap.people || []) {
    const cleaned = cleanPersonName(p.person_name);
    if (!cleaned) continue;
    const agg = aggregatedDebts.get(cleaned.toLowerCase());
    const totalLent = agg?.totalOriginal ?? 0;
    const cbShared = agg?.totalCashback ?? 0;
    const netDebt = agg?.netDebt ?? 0;
    const summaryObj: PersonDebtSummary = {
      key: cleaned,
      name: cleaned,
      initials: cleaned.slice(0, 2).toUpperCase(),
      role: "Thành viên công nợ",
      totalLent,
      cashbackShared: cbShared,
      netReceivable: netDebt,
    };
    peopleDict[cleaned] = summaryObj;
    peopleDict[`@${cleaned}`] = summaryObj;
  }

  // Extract distinct cycles from cashback & debts
  const cycleSet = new Set<string>(["2026-12", "2026-11", "2026-10"]);
  for (const c of snap.cashback || [])
    if (c.cycle_tag) cycleSet.add(c.cycle_tag);
  for (const d of snap.debts || [])
    if (d.debt_cycle_tag) cycleSet.add(d.debt_cycle_tag);
  const availableCycles = Array.from(cycleSet)
    .sort()
    .reverse()
    .slice(0, 8)
    .map((id) => ({ id, label: `Kỳ ${id}`, range: id }));

  // --- CASE 1: PERSON ---
  if (entity.kind === "person") {
    const targetLower = cleanPersonName(entity.name).toLowerCase();
    const rawPersonRecord =
      (snap.people || []).find((p) => p.person_id === entity.id) ||
      (snap.people || []).find(
        (p) => cleanPersonName(p.person_name).toLowerCase() === targetLower,
      );
    // Resolve to primary person if part of a shared Google Sheet group (e.g. My + Như Lê)
    const personRecord =
      (rawPersonRecord?.person_id
        ? sharedGroups.canonicalById.get(rawPersonRecord.person_id)
        : undefined) ||
      sharedGroups.canonicalByName.get(targetLower) ||
      rawPersonRecord;

    const primaryName =
      cleanPersonName(personRecord?.person_name) ||
      cleanPersonName(entity.name);
    const primaryLower = primaryName.toLowerCase();
    const groupMembers =
      (personRecord?.person_id
        ? sharedGroups.membersByPrimaryId.get(personRecord.person_id)
        : undefined) || (personRecord ? [personRecord] : []);
    const memberNameSet = new Set<string>([primaryLower, targetLower]);
    for (const m of groupMembers) {
      const mClean = cleanPersonName(m.person_name).toLowerCase();
      if (mClean) memberNameSet.add(mClean);
      if (m.person_label)
        memberNameSet.add(m.person_label.trim().toLowerCase());
    }
    const isSharedGroup = groupMembers.length > 1;
    const secondaryMemberLabels = groupMembers
      .filter((m) => m.person_id !== personRecord?.person_id)
      .map((m) =>
        (
          m.person_label ||
          cleanPersonName(m.person_name) ||
          m.person_name
        ).trim(),
      )
      .filter(Boolean);

    const pDebts = (snap.debts || []).filter((d) =>
      memberNameSet.has(cleanPersonName(d.person_name).toLowerCase()),
    );
    const personCycleTags = Array.from(
      new Set(
        pDebts
          .map((d) => String(d.debt_cycle_tag || "").trim())
          .filter((tag) => /^\d{4}-\d{2}$/.test(tag)),
      ),
    ).sort((a, b) => b.localeCompare(a));

    // People with yearly/cumulative mode (no per-month cycle split, e.g. My, Thảo)
    const isYearlyPerson =
      isSharedGroup || ["my", "thảo", "thao"].includes(primaryLower);

    // Simple YYYY-MM cycle dropdown for People with paid (✅) / unpaid (!) indicator
    const personAvailableCycles = isYearlyPerson
      ? [
          {
            id: "year",
            label: `Cả năm ${(personCycleTags[0] || cycle).slice(0, 4)}`,
            range: "Cả năm",
          },
        ]
      : personCycleTags.map((tag) => {
          const rows = pDebts.filter((d) => d.debt_cycle_tag === tag);
          const fp = rows.reduce(
            (s, d) => s + Number(d.total_final_price ?? 0),
            0,
          );
          const rep = rows.reduce((s, d) => s + Number(d.total_repaid ?? 0), 0);
          const paid = fp > 0 && rep >= fp;
          const badge = paid ? "✅" : fp > rep ? "!" : "";
          return {
            id: tag,
            label: badge ? `Kỳ ${tag} ${badge}` : `Kỳ ${tag}`,
            range: tag,
          };
        });

    const activeCycleTag = isYearlyPerson
      ? "year"
      : personCycleTags.includes(cycle)
        ? cycle
        : personCycleTags[0] || cycle;

    const cycleDebtRows = isYearlyPerson
      ? pDebts
      : pDebts.filter((d) => d.debt_cycle_tag === activeCycleTag);
    const cycleDebt = cycleDebtRows[0] || pDebts[0];

    const allPersonTxns: TransactionItem[] = [];
    (snap.recent_txns || []).forEach((t, idx) => {
      const rowPersonLower = cleanPersonName(t.person_name).toLowerCase();
      if (memberNameSet.has(rowPersonLower)) {
        const mapped = mapRawTxn(
          t,
          idx,
          activeCycleTag,
          personImageByName,
          balanceById,
          balanceByName,
          replayMap,
          shopImageByName,
          "person",
        );
        // Always scope People transactions by debt_cycle_tag (matches v_person_cycle_debt & Google Sheet)
        if (t.debt_cycle_tag) {
          mapped.cycle = String(t.debt_cycle_tag).trim();
        }
        if (isSharedGroup) {
          const memberLabel =
            sharedGroups.labelByName.get(rowPersonLower) ||
            cleanPersonName(t.person_name) ||
            primaryName;
          mapped.debtor = memberLabel;
        }
        allPersonTxns.push(mapped);
      }
    });

    // Dynamic KPI totals scoped to the selected cycle (summing shared-sheet members for that cycle)
    const hasCycleRows = cycleDebtRows.length > 0;
    const aggPersonDebt = aggregatedDebts.get(primaryLower);
    const totalOriginal = hasCycleRows
      ? cycleDebtRows.reduce((s, d) => s + Number(d.total_original ?? 0), 0)
      : aggPersonDebt
        ? aggPersonDebt.totalOriginal
        : 0;
    const totalCashback = hasCycleRows
      ? cycleDebtRows.reduce((s, d) => s + Number(d.total_cashback ?? 0), 0)
      : aggPersonDebt
        ? aggPersonDebt.totalCashback
        : 0;
    const totalFinalPrice = hasCycleRows
      ? cycleDebtRows.reduce((s, d) => s + Number(d.total_final_price ?? 0), 0)
      : aggPersonDebt
        ? aggPersonDebt.totalFinalPrice
        : 0;
    const totalRepaid = hasCycleRows
      ? cycleDebtRows.reduce((s, d) => s + Number(d.total_repaid ?? 0), 0)
      : aggPersonDebt
        ? aggPersonDebt.totalRepaid
        : 0;
    // Remaining debt MUST always be calculated from Final Price − Repaid (never Original Amount)
    const netDebt =
      totalFinalPrice > 0 && totalRepaid >= totalFinalPrice
        ? 0
        : Math.max(0, Math.round(totalFinalPrice - totalRepaid));

    const txns = allPersonTxns.filter((t) => {
      if (isYearlyPerson || !activeCycleTag || personCycleTags.length === 0)
        return true;
      return t.cycle === activeCycleTag;
    });

    const uniqueCycleCount = personCycleTags.length;
    const sharedPrefix = isSharedGroup
      ? `Gộp Sheet: ${primaryName} (Chính) + ${secondaryMemberLabels.join(", ")}`
      : uniqueCycleCount > 1
        ? `Công nợ theo kỳ (${uniqueCycleCount} kỳ)`
        : "Công nợ";

    return {
      ...baseMock,
      source: "live",
      lastSyncedAt,
      availableCycles:
        personAvailableCycles.length > 0
          ? personAvailableCycles
          : availableCycles,
      navCatalog,
      services,
      subscriptions,
      batches,
      autopayCycles,
      allTransactions,
      allDebts,
      people: peopleDict,
      linkedCards: [],
      transactions: txns,
      summary: {
        ...baseMock.summary,
        entityKind: "person",
        entityId: personRecord?.person_id || entity.id,
        imageUrl: personRecord?.image_url ?? cycleDebt?.image_url ?? null,
        sheetUrl: personRecord?.sheet_url ?? cycleDebt?.sheet_url ?? null,
        cardName: primaryName,
        tierBadge: `${sharedPrefix} • Kỳ ${activeCycleTag}`,
        cycle: activeCycleTag,
        cycleRange: activeCycleTag,
        availableBalance: totalOriginal,
        currentDebt: totalCashback,
        creditLimit: totalFinalPrice,
        cashbackEarned: totalFinalPrice,
        cashbackCap: totalOriginal,
        lentTotal: netDebt,
        collectedTotal: totalRepaid,
        totalTransactionCount: txns.length,
        personStats: {
          totalOriginal,
          totalCashback,
          totalFinalPrice,
          totalRepaid,
          netDebt,
        },
      },
    };
  }

  // --- CASE 2: BANK OR CREDIT CARD ---
  const targetLower = entity.name.toLowerCase();
  const acct =
    (snap.balances || []).find((b) => b.account_id === entity.id) ||
    (snap.balances || []).find(
      (b) => (b.account_name || "").toLowerCase() === targetLower,
    ) ||
    (snap.balances || []).find((b) =>
      (b.account_name || "").toLowerCase().includes("vib max"),
    ) ||
    (snap.balances || [])[0];

  const isBank =
    acct?.type === "bank" ||
    acct?.type === "investment" ||
    entity.kind === "bank";
  const isYield = Boolean(acct?.is_yield_pocket);
  const acctName = acct?.account_name || entity.name;
  const acctNameLower = acctName.toLowerCase();

  const resolvedKind: EntityKind = isBank ? "bank" : "card";

  const txns: TransactionItem[] = [];
  (snap.recent_txns || []).forEach((t, idx) => {
    if (
      t.account_id === acct?.account_id ||
      (t.account_name || "").toLowerCase() === acctNameLower ||
      (t.target_account_name || "").toLowerCase() === acctNameLower
    ) {
      txns.push(
        mapRawTxn(
          t,
          idx,
          cycle,
          personImageByName,
          balanceById,
          balanceByName,
          replayMap,
          shopImageByName,
          resolvedKind,
        ),
      );
    }
  });

  // Linked accounts/cards in same family
  const linkedCards: LinkedCardItem[] = (snap.balances || [])
    .filter(
      (b) =>
        b.account_id !== acct?.account_id &&
        ((acct?.family_root_name &&
          b.family_root_name === acct.family_root_name) ||
          (acct?.payment_bank_name &&
            b.account_name === acct.payment_bank_name) ||
          (acct?.child_yield_pockets || []).includes(b.account_name)),
    )
    .map((b) => ({
      id: b.account_id,
      name: b.account_name,
      last4: (b.account_number || "").slice(-4) || "—",
      available: Number(
        b.is_yield_pocket ? (b.own_balance ?? 0) : (b.available_balance ?? 0),
      ),
      debt: Number(b.utilized_debt ?? 0),
      limit: Number(b.effective_credit_limit ?? 0),
      tag: b.is_yield_pocket
        ? "Hũ sinh lời"
        : b.type === "bank"
          ? "Payment Bank"
          : "Cùng gia đình",
      imageUrl: b.image_url ?? null,
    }));

  const cbRow =
    (snap.cashback || []).find(
      (c) =>
        (c.account_id === acct?.account_id ||
          (c.account_name || "").toLowerCase() === acctNameLower) &&
        c.cycle_tag === cycle,
    ) ||
    (snap.cashback || []).find(
      (c) =>
        c.account_id === acct?.account_id ||
        (c.account_name || "").toLowerCase() === acctNameLower,
    );

  const activeCycle = cbRow?.cycle_tag || cycle;
  const billingDay = acct?.billing_day ?? cbRow?.billing_day ?? null;
  const activeCycleRange = computeCycleDateRange(activeCycle, billingDay);
  const entityAvailableCycles = availableCycles.map((c) => {
    const range = computeCycleDateRange(c.id, billingDay);
    return {
      id: c.id,
      range,
      label: billingDay && range !== c.id ? `${range} (${c.id})` : c.id,
    };
  });
  const ownBal = Number(acct?.own_balance ?? 0);
  const availBal = Number(acct?.available_balance ?? ownBal);
  const yieldDiff = isYield
    ? Math.max(0, availBal - ownBal)
    : Math.max(0, availBal - ownBal);

  const rawEstCb = Number(cbRow?.est_cashback ?? 0);
  const rawSharedCb = Number(cbRow?.shared_cashback ?? 0);
  const cashbackType = (acct?.cashback_type || "").toLowerCase();
  const isVibMax =
    cashbackType === "vib_max_elite" || acctNameLower.includes("vib max");
  const cbCap =
    Number(cbRow?.max_cashback_cap ?? 0) || (isVibMax ? 1500000 : 0);
  const cbSpent = Number(cbRow?.spent_amount ?? 0);

  // Aggregate chronological replay totals for the active cycle
  const activeCycleTxns = txns.filter((t) => t.cycle === activeCycle);
  const replayedUncapped = activeCycleTxns.reduce(
    (s, t) => s + (t.uncappedEstBack ?? 0),
    0,
  );
  const replayedRealEst = activeCycleTxns.reduce(
    (s, t) => s + (t.realEstCardBack ?? 0),
    0,
  );
  const replayedShared = activeCycleTxns.reduce(
    (s, t) => s + Math.abs(t.cashbackAmount ?? 0),
    0,
  );

  let cbEarned = rawEstCb;
  if (cbEarned === 0 && isVibMax && cbSpent > 0) {
    const computed = Math.round(cbSpent * 0.1);
    cbEarned = cbCap > 0 ? Math.min(computed, cbCap) : computed;
  }
  if (replayedRealEst > cbEarned) {
    cbEarned = cbCap > 0 ? Math.min(replayedRealEst, cbCap) : replayedRealEst;
  } else if (cbEarned === 0 && rawSharedCb > 0) {
    cbEarned = rawSharedCb;
  }

  const cashbackShared = Math.max(rawSharedCb, replayedShared);
  const cashbackProfit = cbEarned - cashbackShared;
  const cbPercent =
    cbCap > 0 ? Math.min(100, Math.round((cbEarned / cbCap) * 100)) : 0;
  const cbRemaining = Math.max(0, cbCap - cbEarned);
  const netProfitDisplay = Math.max(0, cashbackProfit);

  const liveCategories: CashbackCategoryTier[] = [];
  if (cbEarned > 0 || cbCap > 0) {
    liveCategories.push({
      id: "live-total-est",
      name: "Tổng hoàn tiền dự kiến",
      mcc: isVibMax
        ? "10% (trần theo hạng Elite)"
        : acct?.cashback_type || "Theo kỳ sao kê",
      rateLabel:
        cbSpent > 0
          ? `${Math.min(100, Math.round((cbEarned / cbSpent) * 1000) / 10)}%`
          : "0%",
      earned: cbEarned,
      cap: cbCap || cbEarned,
      percent: cbPercent,
      tone: "batch",
      icon: "shopping-bag",
    });
  }
  if (cashbackShared > 0) {
    liveCategories.push({
      id: "live-shared-cb",
      name: "Cashback chia sẻ (CB Share)",
      mcc: "Tổng hoàn chia cho thành viên quẹt hộ",
      rateLabel:
        cbEarned > 0
          ? `${Math.round((cashbackShared / cbEarned) * 100)}%`
          : "—",
      earned: cashbackShared,
      cap: cbCap || cbEarned || cashbackShared,
      percent:
        cbCap > 0
          ? Math.min(100, Math.round((cashbackShared / cbCap) * 100))
          : 100,
      tone: "info",
      icon: "layers",
    });
    liveCategories.push({
      id: "live-net-profit",
      name: "Hoàn tiền giữ lại (Net Profit)",
      mcc: "Chênh lệch hoàn thẻ trừ CB Share",
      rateLabel:
        cbEarned > 0
          ? `${Math.round((netProfitDisplay / cbEarned) * 100)}%`
          : "0%",
      earned: netProfitDisplay,
      cap: cbCap || cbEarned,
      percent:
        cbCap > 0
          ? Math.min(100, Math.round((netProfitDisplay / cbCap) * 100))
          : 0,
      tone: "success",
      icon: "layers",
    });
  }

  const cycleTxns = txns.filter((t) => !cycle || t.cycle === cycle);
  const lentTotal = cycleTxns
    .filter((t) => t.tabGroup === "lent")
    .reduce((s, t) => s + t.amount, 0);
  const collectedTotal = cycleTxns
    .filter((t) => t.amount > 0 && t.debtor !== "Cá nhân")
    .reduce((s, t) => s + t.amount, 0);

  // Reconciliation checkpoint from acct.last_reconciliation
  const rawRec = acct?.last_reconciliation;
  const liveBalanceForRecon = isYield ? ownBal : availBal;
  const reconciliation =
    rawRec &&
    (rawRec.checkpoint_at ||
      rawRec.verified_available_balance != null ||
      rawRec.verified_own_balance != null)
      ? {
          checkpointAt: String(rawRec.checkpoint_at || ""),
          verifiedBalance: Number(
            rawRec.verified_available_balance ??
              rawRec.verified_own_balance ??
              0,
          ),
          liveDiff:
            liveBalanceForRecon -
            Number(
              rawRec.verified_available_balance ??
                rawRec.verified_own_balance ??
                0,
            ),
          reconciledBy: rawRec.reconciled_by || undefined,
          isLocked: rawRec.is_locked != null ? Boolean(rawRec.is_locked) : true,
        }
      : null;

  // Pending batch & autopay stats
  const { pendingBatchAmount, pendingBatchCount } = computePendingBatchStats(
    acct,
    acctNameLower,
    batches,
    autopayCycles,
  );

  const acctRules = (snap.cashback_rules || []).filter(
    (r) => acct?.account_id && r.account_id === acct.account_id,
  );
  const dynamicMccRules = acctRules.map((r, idx) => {
    const pct = Number(r.rate ?? 0) * 100;
    const pctStr = Number.isInteger(pct)
      ? `${pct}%`
      : `${pct.toFixed(2).replace(/\.?0+$/, "")}%`;
    const isExcl = Boolean(r.is_excluded);
    const capStr = r.max_budget
      ? `Trần ${Math.round(Number(r.max_budget)).toLocaleString("vi-VN")} ₫ / kỳ`
      : "Không giới hạn";
    const minSpendStr = r.min_cycle_spend
      ? ` • Min spend ${Math.round(Number(r.min_cycle_spend)).toLocaleString("vi-VN")} ₫`
      : "";
    return {
      id: r.id || `rule-${idx}`,
      title: r.category_name || "Giao dịch khác (Mặc định)",
      description: isExcl
        ? `Loại trừ hoàn tiền${r.merchant_match ? ` (${r.merchant_match})` : ""}`
        : `Hoàn ${pctStr} • ${capStr}${minSpendStr}`,
      mccCodes: r.exclude_mcc
        ? String(r.exclude_mcc)
            .split(/[,;\s]+/)
            .filter(Boolean)
        : r.merchant_match
          ? [String(r.merchant_match)]
          : [],
      badge: isExcl ? "Loại trừ" : pctStr,
      tone: (isExcl ? "locked" : "success") as "success" | "warning" | "locked",
      icon: (isExcl ? "lock" : "user-check") as
        | "user-check"
        | "rotate-ccw"
        | "lock",
    };
  });

  return {
    ...baseMock,
    source: "live",
    lastSyncedAt,
    availableCycles: entityAvailableCycles,
    navCatalog,
    services,
    subscriptions,
    batches,
    autopayCycles,
    allTransactions,
    allDebts,
    people: peopleDict,
    linkedCards,
    transactions: txns,
    summary: {
      ...baseMock.summary,
      entityKind: isBank ? "bank" : "card",
      entityId: acct?.account_id || entity.id,
      imageUrl: acct?.image_url ?? null,
      sheetUrl: null,
      cardName: acctName,
      tierBadge: isBank
        ? isYield
          ? `Hũ sinh lời • Thuộc ${acct?.parent_account_name || acct?.family_root_name || "Bank"}`
          : `Ngân hàng${acct?.account_number ? ` • ${acct.account_number}` : ""}`
        : `${acct?.cashback_type || "Credit Card"} • SK ${acct?.billing_day ?? "—"} • Hạn ${acct?.payment_due_day ?? "—"}`,
      statementDay: Number(acct?.billing_day ?? 27),
      dueDay: Number(acct?.payment_due_day ?? 22),
      cycle: activeCycle,
      cycleRange: activeCycleRange,
      availableBalance: isYield ? ownBal : availBal,
      ownBalance: ownBal,
      yieldBalance: yieldDiff,
      isYieldPocket: isYield,
      currentDebt: Number(acct?.utilized_debt ?? 0),
      creditLimit: Number(
        acct?.effective_credit_limit ?? acct?.own_credit_limit ?? 0,
      ),
      cashbackEarned: cbEarned,
      cashbackCap: cbCap,
      cashbackShared,
      cashbackProfit,
      pendingBatchAmount,
      pendingBatchCount,
      reconciliation,
      lentTotal,
      collectedTotal,
      totalTransactionCount: txns.length,
    },
    cashback: {
      ...baseMock.cashback,
      cycle: activeCycle,
      cycleRange: activeCycleRange,
      tierLabel: isVibMax
        ? `${acctName} • Hạng Elite`
        : `${acctName}${acct?.cashback_type ? ` • ${acct.cashback_type}` : ""}`,
      earned: cbEarned,
      cap: cbCap,
      remaining: cbRemaining,
      percent: cbPercent,
      currentSpend: cbSpent,
      eliteThreshold:
        Number(cbRow?.min_spend_required ?? 0) || (isVibMax ? 150000000 : 0),
      categories:
        liveCategories.length > 0
          ? liveCategories
          : isVibMax
            ? baseMock.cashback.categories
            : [],
      tiersTable: isVibMax ? baseMock.cashback.tiersTable : [],
      mccRules:
        dynamicMccRules.length > 0
          ? dynamicMccRules
          : isVibMax
            ? baseMock.cashback.mccRules
            : [],
      sharedCashback: cashbackShared,
      uncappedEarned: replayedUncapped > 0 ? replayedUncapped : cbEarned,
      profitEarned: cashbackProfit,
    },
  };
}

export async function fetchDashboardForEntity(
  entity: EntitySelection,
  cycle: string,
  overrideConfig?: BridgeConfig,
  forceRefresh = false,
): Promise<CardDashboardData> {
  if (isForceMockMode()) {
    return getMockVibMaxData(cycle);
  }

  const base = overrideConfig?.bridgeUrl ?? DEFAULT_API_BASE_URL;
  const cacheKey = `${base || "same-origin"}::bootstrap`;
  if (!cachedSnapshot || cachedTokenKey !== cacheKey || forceRefresh) {
    const bootstrap = await fetchViewsBootstrap(200, base);
    cachedSnapshot = mapBootstrapToSnapshot(bootstrap);
    cachedTokenKey = cacheKey;
  }

  return projectLiveSnapshot(cachedSnapshot, entity, cycle);
}

/** Backward-compatible wrapper */
export async function fetchVibMaxDashboard(
  cycle: string,
  overrideConfig?: BridgeConfig,
): Promise<CardDashboardData> {
  return fetchDashboardForEntity(
    {
      kind: "card",
      id: "17df3cd5-a04d-4a38-8337-1ec72775cd4e",
      name: "Vib Max",
    },
    cycle,
    overrideConfig,
  );
}

export function searchGlobalSnapshot(
  query: string,
  fallback?: {
    navCatalog?: NavCatalog;
    transactions?: TransactionItem[];
    currentEntity?: EntitySelection;
  },
): GlobalSearchResult {
  const q = query.trim().toLowerCase();

  if (cachedSnapshot) {
    const snap = cachedSnapshot;
    const activeBalances = (snap.balances || []).filter(
      (b) => b.is_active !== false && b.is_active !== 0,
    );
    const balanceById = new Map<string, RawBalance>();
    const balanceByName = new Map<string, RawBalance>();
    for (const b of snap.balances || []) {
      if (b.account_id) balanceById.set(b.account_id, b);
      if (b.account_name)
        balanceByName.set(b.account_name.trim().toLowerCase(), b);
    }

    const aggregatedDebts = aggregateDebtsByPerson(snap.debts, snap.people);
    const shopImageByName = buildShopImageByNameMap(snap.recent_txns);

    const accounts: GlobalSearchAccountHit[] = activeBalances
      .filter((b) => {
        if (!q) return true;
        return (
          (b.account_name || "").toLowerCase().includes(q) ||
          (b.account_id || "").toLowerCase().includes(q) ||
          (b.account_number || "").toLowerCase().includes(q) ||
          (b.family_root_name || "").toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 8 : 6)
      .map((b) => {
        const kind: "card" | "bank" =
          b.type === "credit_card" ? "card" : "bank";
        const isYield = Boolean(b.is_yield_pocket);
        return {
          id: b.account_id,
          name: b.account_name,
          kind,
          subtitle:
            kind === "card"
              ? b.billing_day
                ? `Thẻ tín dụng • SK ${b.billing_day}`
                : "Thẻ tín dụng"
              : isYield
                ? "Hũ sinh lời"
                : "Ngân hàng",
          amount: Number(
            isYield
              ? (b.own_balance ?? 0)
              : (b.available_balance ?? b.own_balance ?? 0),
          ),
          imageUrl: b.image_url ?? null,
        };
      });

    const people: GlobalSearchPersonHit[] = (snap.people || [])
      .filter((p) => {
        if (!q) return true;
        const clean = cleanPersonName(p.person_name).toLowerCase();
        return (
          clean.includes(q) ||
          (p.person_label || "").toLowerCase().includes(q) ||
          (p.person_id || "").toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 8 : 5)
      .map((p) => {
        const clean = cleanPersonName(p.person_name) || p.person_name;
        return {
          id: p.person_id,
          name: clean,
          subtitle: "Công nợ thành viên",
          amount: aggregatedDebts.get(clean.toLowerCase())?.netDebt || 0,
          imageUrl: p.image_url ?? null,
        };
      });

    const matchedTxns: Array<{ score: number; hit: GlobalSearchTxnHit }> = [];
    for (const raw of snap.recent_txns || []) {
      const idLower = (raw.id || "").toLowerCase();
      const notesLower = (raw.notes || "").toLowerCase();
      const shopLower = (raw.shop_name || "").toLowerCase();
      const catLower = (raw.category_name || "").toLowerCase();
      const acctLower = (raw.account_name || "").toLowerCase();
      const targetLower = (raw.target_account_name || "").toLowerCase();
      const personLower = cleanPersonName(raw.person_name).toLowerCase();
      const amtStr = String(Math.round(Math.abs(Number(raw.amount ?? 0))));

      let score = 0;
      if (!q) {
        score = 1;
      } else if (idLower === q) {
        score = 100;
      } else if (idLower.startsWith(q)) {
        score = 90;
      } else if (idLower.includes(q)) {
        score = 80;
      } else if (notesLower.includes(q) || shopLower.includes(q)) {
        score = 50;
      } else if (
        catLower.includes(q) ||
        acctLower.includes(q) ||
        targetLower.includes(q) ||
        personLower.includes(q) ||
        amtStr.includes(q)
      ) {
        score = 30;
      }

      if (score === 0) continue;

      const acct =
        (raw.account_id ? balanceById.get(raw.account_id) : undefined) ||
        (raw.account_name
          ? balanceByName.get(raw.account_name.trim().toLowerCase())
          : undefined);
      const isPositive =
        raw.type === "income" ||
        raw.subtype === "repayment" ||
        raw.subtype === "refund";
      const amt = Math.abs(Number(raw.amount ?? 0));
      const dt = formatDateParts(raw.ngay);

      const explicitShop = (raw.shop_name || "").trim();
      const inferredShop = explicitShop
        ? null
        : inferShopNameFromNotes(raw.notes);
      const resolvedShop = explicitShop || inferredShop || "";
      const resolvedShopImg =
        raw.shop_image_url ??
        (resolvedShop
          ? (shopImageByName.get(resolvedShop.toLowerCase()) ?? null)
          : null);

      matchedTxns.push({
        score,
        hit: {
          id: raw.id,
          title: raw.notes || resolvedShop || raw.category_name || "Giao dịch",
          dateShort: dt.short,
          dateFull: dt.full,
          amount: isPositive ? amt : -amt,
          accountId: acct?.account_id ?? raw.account_id,
          accountName: acct?.account_name || raw.account_name || "Tài khoản",
          accountKind: acct?.type === "credit_card" ? "card" : "bank",
          accountImageUrl: acct?.image_url ?? raw.account_image_url ?? null,
          shopImageUrl:
            resolvedShopImg ??
            (inferredShop ? null : (raw.category_image_url ?? null)),
          personName: cleanPersonName(raw.person_name) || null,
          cycle: raw.persisted_cycle_tag || raw.debt_cycle_tag || null,
        },
      });
    }

    matchedTxns.sort((a, b) => b.score - a.score);
    const transactions = matchedTxns
      .slice(0, q ? 20 : 8)
      .map((item) => item.hit);

    return { accounts, people, transactions };
  }

  // Fallback for Mock Mode when cachedSnapshot is null
  const nav = fallback?.navCatalog;
  const fallbackAccounts: GlobalSearchAccountHit[] = [
    ...(nav?.cards || []),
    ...(nav?.banks || []),
  ]
    .filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q),
    )
    .slice(0, q ? 8 : 6)
    .map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind === "card" ? "card" : "bank",
      subtitle: a.subtitle,
      amount: a.amount,
      imageUrl: a.imageUrl ?? null,
    }));

  const fallbackPeople: GlobalSearchPersonHit[] = (nav?.people || [])
    .filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q),
    )
    .slice(0, q ? 8 : 5)
    .map((p) => ({
      id: p.id,
      name: cleanPersonName(p.name) || p.name,
      subtitle: p.subtitle,
      amount: p.amount,
      imageUrl: p.imageUrl ?? null,
    }));

  const fallbackTxns: GlobalSearchTxnHit[] = (fallback?.transactions || [])
    .filter((tx) => {
      if (!q) return true;
      return (
        tx.id.toLowerCase().includes(q) ||
        tx.title.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        tx.shop.toLowerCase().includes(q) ||
        tx.debtor.toLowerCase().includes(q) ||
        (tx.accountName || "").toLowerCase().includes(q)
      );
    })
    .slice(0, q ? 20 : 8)
    .map((tx) => ({
      id: tx.id,
      title: tx.title,
      dateShort: tx.dateShort,
      dateFull: tx.dateFull,
      amount: tx.amount,
      accountId:
        fallback?.currentEntity?.kind !== "person"
          ? fallback?.currentEntity?.id
          : undefined,
      accountName:
        tx.accountName ||
        (fallback?.currentEntity?.kind !== "person"
          ? fallback?.currentEntity?.name
          : "Vib Max") ||
        "Vib Max",
      accountKind: fallback?.currentEntity?.kind === "bank" ? "bank" : "card",
      accountImageUrl: tx.accountImageUrl ?? null,
      shopImageUrl: tx.shopImageUrl ?? tx.categoryImageUrl ?? null,
      personName: tx.debtor !== "Cá nhân" ? tx.debtor : null,
      cycle: tx.cycle,
    }));

  return {
    accounts: fallbackAccounts,
    people: fallbackPeople,
    transactions: fallbackTxns,
  };
}
