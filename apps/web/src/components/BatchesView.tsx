import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Copy,
  CreditCard,
  Layers,
  Package,
  Search,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { AutopayCycleItem, BatchItem } from "../types/finance";
import { formatVnd } from "../utils/format";
import { EntityAvatar } from "./ui/EntityAvatar";
import { SelectDropdown } from "./ui/SelectDropdown";

export interface BatchFocusTarget {
  accountName?: string;
  cycleMonth?: string;
}

export interface BatchesViewProps {
  batches: BatchItem[];
  autopayCycles: AutopayCycleItem[];
  initialFocus?: BatchFocusTarget | null;
  onSelectAccount?: (accountName: string) => void;
  accountImageMap?: Record<string, string | null>;
}

const DONE_STATUSES = new Set([
  "completed",
  "done",
  "cleared",
  "paid",
  "funded",
  "manual_paid",
  "confirmed_paid",
  "skipped",
  "skipped_zero",
  "archived",
]);
const EXCLUDED_CYCLE_STATUSES = new Set(["archived", "missing_batch"]);
const ZERO_STATUSES = new Set(["skipped", "skipped_zero"]);
const NON_OWNER_REGEX = /\bmom\b|#mom/i;

interface GroupedBatch {
  batchId: string;
  batchName: string;
  monthYear: string;
  sourceAccountName: string;
  totalAmount: number;
  pendingCount: number;
  completedCount: number;
  items: BatchItem[];
}

interface GroupedAutopayCycle {
  cycleId: string;
  cycleMonth: string;
  clusterKey: string;
  clusterName: string;
  sourceAccountName: string;
  dueDate: string;
  status: string;
  totalAmount: number;
  notes?: string | null;
  exportBank?: string | null;
  settledAmount?: number | null;
  items: AutopayCycleItem[];
}

interface AutopayWaveGroup {
  dueDate: string;
  label: string;
  cycles: GroupedAutopayCycle[];
  totalAmount: number;
  pendingAmount: number;
  pendingCount: number;
  hasPending: boolean;
}

function isNonOwnerText(text?: string | null): boolean {
  if (!text) return false;
  return NON_OWNER_REGEX.test(text);
}

function isNonOwnerCycle(cycle: GroupedAutopayCycle): boolean {
  if (isNonOwnerText(cycle.clusterName)) return true;
  return cycle.items.some((item) => isNonOwnerText(item.cardAccountName));
}

function isNonOwnerBatch(batch: GroupedBatch): boolean {
  if (isNonOwnerText(batch.batchName)) return true;
  return batch.items.some(
    (item) => isNonOwnerText(item.targetCardName) || isNonOwnerText(item.note),
  );
}

function resolveAccountImage(
  name?: string | null,
  imageMap?: Record<string, string | null>,
): string | null {
  if (!name || !imageMap) return null;
  const trimmed = name.trim();
  if (!trimmed || trimmed === "—") return null;
  if (trimmed in imageMap) return imageMap[trimmed] ?? null;
  const lower = trimmed.toLowerCase();
  for (const [k, v] of Object.entries(imageMap)) {
    if (k.toLowerCase() === lower) return v ?? null;
  }
  return null;
}

function todayISOInVN(): string {
  const now = new Date();
  const vnParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = vnParts.find((p) => p.type === "year")?.value || "";
  const m = vnParts.find((p) => p.type === "month")?.value || "";
  const d = vnParts.find((p) => p.type === "day")?.value || "";
  return `${y}-${m}-${d}`;
}

function isOverdue(dueDate?: string | null): boolean {
  if (!dueDate) return false;
  const today = todayISOInVN();
  return dueDate < today;
}

function statusTone(status?: string | null): string {
  const s = String(status || "").toLowerCase();
  if (
    s === "completed" ||
    s === "done" ||
    s === "cleared" ||
    s === "funded" ||
    s === "paid" ||
    s === "manual_paid" ||
    s === "confirmed_paid"
  ) {
    return "bg-success-container text-on-success-container";
  }
  if (ZERO_STATUSES.has(s)) {
    return "bg-light-surface-container text-light-on-surface-variant";
  }
  if (
    s === "pending" ||
    s === "draft" ||
    s === "waiting" ||
    s === "batch_ready" ||
    s === "disbursed_pending_paid" ||
    s === "disbursed_pending"
  ) {
    return "bg-warning-container text-on-warning-container";
  }
  if (s === "cancelled" || s === "failed") {
    return "bg-light-error-container text-light-on-error-container";
  }
  if (s === "archived") {
    return "bg-light-surface-container text-light-on-surface-variant";
  }
  return "bg-light-surface-container text-light-on-surface-variant";
}

function statusLabel(status?: string | null): string {
  const s = String(status || "")
    .trim()
    .toLowerCase();
  if (s === "completed" || s === "done" || s === "cleared" || s === "paid")
    return "Đã thanh toán";
  if (s === "manual_paid") return "Đã thanh toán";
  if (s === "confirmed_paid") return "Đã thanh toán";
  if (s === "funded") return "Đã nạp tiền";
  if (s === "batch_ready") return "Chờ thanh toán";
  if (s === "disbursed_pending_paid" || s === "disbursed_pending")
    return "Chờ xác nhận";
  if (s === "pending" || s === "waiting") return "Chờ xử lý";
  if (s === "skipped" || s === "skipped_zero") return "Không nợ (0đ)";
  if (s === "missing_batch") return "Chưa tạo batch";
  if (s === "archived") return "Đã lưu trữ";
  if (s === "cancelled") return "Đã hủy";
  return status || "—";
}

function renderSheetSyncBadge(
  syncStatus?: string | null,
  syncBank?: string | null,
  syncedAt?: string | null,
) {
  const s = String(syncStatus || "not_synced")
    .trim()
    .toLowerCase();
  const banks = Array.from(
    new Set(
      String(syncBank || "")
        .toUpperCase()
        .split(/[\s,;]+/)
        .map((b) => b.trim())
        .filter(Boolean),
    ),
  ).sort();
  const isAllThree = ["MBB", "VIB", "VPB"].every((b) => banks.includes(b));
  const bankLabel = isAllThree ? "All" : banks.join(" + ");
  const titleText = syncedAt
    ? `Cập nhật Sheet (${banks.join(", ") || "—"}) lúc ${syncedAt}`
    : banks.length > 0
      ? `Bank: ${banks.join(", ")}`
      : undefined;

  if (s === "synced") {
    return (
      <span
        title={titleText}
        data-testid="sheet-sync-badge-synced"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80"
      >
        <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
        {bankLabel ? `Sync ${bankLabel}` : "Đã sync Sheet"}
      </span>
    );
  }
  if (s === "removed") {
    return (
      <span
        title={titleText}
        data-testid="sheet-sync-badge-removed"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200/80"
      >
        {bankLabel ? `Đã xóa · ${bankLabel}` : "Đã xóa khỏi Sheet"}
      </span>
    );
  }
  return (
    <span
      data-testid="sheet-sync-badge-pending"
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border border-dashed border-light-outline-variant text-light-on-surface-variant"
    >
      Chưa sync Sheet
    </span>
  );
}

function isPendingStatus(status?: string | null): boolean {
  const s = String(status || "")
    .trim()
    .toLowerCase();
  if (
    DONE_STATUSES.has(s) ||
    ZERO_STATUSES.has(s) ||
    EXCLUDED_CYCLE_STATUSES.has(s)
  )
    return false;
  return true;
}

export function BatchesView({
  batches,
  autopayCycles,
  initialFocus,
  onSelectAccount,
  accountImageMap,
}: BatchesViewProps) {
  const [section, setSection] = useState<"all" | "batches" | "autopay">("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedCycleMonth, setSelectedCycleMonth] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [waveExpandedOverrides, setWaveExpandedOverrides] = useState<
    Record<string, boolean>
  >({});
  const [expandedCycleIds, setExpandedCycleIds] = useState<
    Record<string, boolean>
  >({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const groupedBatches = useMemo<GroupedBatch[]>(() => {
    const map = new Map<string, GroupedBatch>();
    for (const item of batches) {
      const existing = map.get(item.batchId);
      const isDone = DONE_STATUSES.has((item.itemStatus || "").toLowerCase());
      if (existing) {
        existing.totalAmount += item.amount;
        if (isDone) existing.completedCount += 1;
        else existing.pendingCount += 1;
        existing.items.push(item);
      } else {
        map.set(item.batchId, {
          batchId: item.batchId,
          batchName: item.batchName,
          monthYear: item.monthYear,
          sourceAccountName: item.sourceAccountName || "—",
          totalAmount: item.amount,
          pendingCount: isDone ? 0 : 1,
          completedCount: isDone ? 1 : 0,
          items: [item],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.monthYear || "").localeCompare(String(a.monthYear || "")),
    );
  }, [batches]);

  const groupedAutopay = useMemo<GroupedAutopayCycle[]>(() => {
    const map = new Map<string, GroupedAutopayCycle>();
    for (const row of autopayCycles) {
      const existing = map.get(row.cycleId);
      if (existing) {
        if (row.itemId) existing.items.push(row);
      } else {
        map.set(row.cycleId, {
          cycleId: row.cycleId,
          cycleMonth: row.cycleMonth,
          clusterKey: row.clusterKey,
          clusterName: row.clusterName,
          sourceAccountName: row.sourceAccountName || "—",
          dueDate: row.dueDate || row.cycleMonth,
          status: row.status,
          totalAmount: row.totalAmount,
          notes: row.notes,
          exportBank: row.exportBank ?? null,
          settledAmount: row.settledAmount ?? null,
          items: row.itemId ? [row] : [],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const monthCmp = String(b.cycleMonth || "").localeCompare(
        String(a.cycleMonth || ""),
      );
      if (monthCmp !== 0) return monthCmp;
      return String(a.dueDate || "").localeCompare(String(b.dueDate || ""));
    });
  }, [autopayCycles]);

  const availableCycleMonths = useMemo(() => {
    const months = new Set<string>();
    for (const c of groupedAutopay) {
      if (c.cycleMonth && /^\d{4}-\d{2}$/.test(c.cycleMonth))
        months.add(c.cycleMonth);
    }
    for (const b of groupedBatches) {
      if (b.monthYear && /^\d{4}-\d{2}$/.test(b.monthYear))
        months.add(b.monthYear);
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [groupedAutopay, groupedBatches]);

  const activeCycleMonth = useMemo(() => {
    if (selectedCycleMonth) return selectedCycleMonth;
    const latestWithActivity = availableCycleMonths.find(
      (m) =>
        groupedAutopay.some(
          (c) =>
            c.cycleMonth === m && (c.totalAmount > 0 || c.items.length > 0),
        ) ||
        groupedBatches.some((b) => b.monthYear === m && b.items.length > 0),
    );
    return latestWithActivity || availableCycleMonths[0] || "all";
  }, [
    selectedCycleMonth,
    availableCycleMonths,
    groupedAutopay,
    groupedBatches,
  ]);

  const availableYears = useMemo(() => {
    const yrs = Array.from(
      new Set(
        availableCycleMonths
          .map((m) => m.slice(0, 4))
          .filter((y) => /^\d{4}$/.test(y)),
      ),
    ).sort((a, b) => b.localeCompare(a));
    return yrs;
  }, [availableCycleMonths]);

  const activeYear = useMemo(() => {
    if (activeCycleMonth !== "all" && /^\d{4}-\d{2}$/.test(activeCycleMonth)) {
      return activeCycleMonth.slice(0, 4);
    }
    return availableYears[0] || "2026";
  }, [activeCycleMonth, availableYears]);

  const yearOptions = useMemo(
    () => availableYears.map((y) => ({ value: y, label: `Năm ${y}` })),
    [availableYears],
  );

  const cycleMonthOptions = useMemo(() => {
    const inYear = availableCycleMonths.filter((m) => m.startsWith(activeYear));
    const list = inYear.length > 0 ? inYear : availableCycleMonths;
    return [
      ...list.map((m) => ({
        value: m,
        label: `Kỳ ${parseInt(m.slice(5, 7), 10)} (${m})`,
      })),
      { value: "all", label: "Tất cả kỳ" },
    ];
  }, [availableCycleMonths, activeYear]);

  useEffect(() => {
    if (!initialFocus) return;
    const acctLower = (initialFocus.accountName || "").trim().toLowerCase();
    const targetMonth = (initialFocus.cycleMonth || "").trim();
    if (targetMonth && availableCycleMonths.includes(targetMonth)) {
      setSelectedCycleMonth(targetMonth);
    }

    const matchedCycle =
      groupedAutopay.find((c) => {
        const matchesMonth = !targetMonth || c.cycleMonth === targetMonth;
        const matchesAcct =
          !acctLower ||
          c.sourceAccountName.toLowerCase() === acctLower ||
          c.clusterName.toLowerCase().includes(acctLower) ||
          c.items.some(
            (it) => (it.cardAccountName || "").toLowerCase() === acctLower,
          );
        return matchesMonth && matchesAcct && isPendingStatus(c.status);
      }) ||
      groupedAutopay.find((c) => {
        const matchesAcct =
          !acctLower ||
          c.sourceAccountName.toLowerCase() === acctLower ||
          c.clusterName.toLowerCase().includes(acctLower) ||
          c.items.some(
            (it) => (it.cardAccountName || "").toLowerCase() === acctLower,
          );
        return matchesAcct && isPendingStatus(c.status);
      });

    if (matchedCycle) {
      if (matchedCycle.cycleMonth)
        setSelectedCycleMonth(matchedCycle.cycleMonth);
      setWaveExpandedOverrides((prev) => ({
        ...prev,
        [matchedCycle.dueDate]: true,
      }));
      setExpandedCycleIds((prev) => ({
        ...prev,
        [matchedCycle.cycleId]: true,
      }));
      setSelectedBatchId(null);
      return;
    }

    const matchedBatch = groupedBatches.find((b) => {
      const matchesAcct =
        !acctLower ||
        b.sourceAccountName.toLowerCase() === acctLower ||
        b.items.some(
          (it) => (it.targetCardName || "").toLowerCase() === acctLower,
        );
      return matchesAcct && b.pendingCount > 0;
    });
    if (matchedBatch) {
      if (matchedBatch.monthYear) setSelectedCycleMonth(matchedBatch.monthYear);
      setSelectedBatchId(matchedBatch.batchId);
    }
  }, [initialFocus, groupedAutopay, groupedBatches, availableCycleMonths]);

  const cycleBatches = useMemo(() => {
    if (activeCycleMonth === "all") return groupedBatches;
    return groupedBatches.filter((b) => b.monthYear === activeCycleMonth);
  }, [groupedBatches, activeCycleMonth]);

  const cycleAutopay = useMemo(() => {
    if (activeCycleMonth === "all") return groupedAutopay;
    return groupedAutopay.filter((c) => c.cycleMonth === activeCycleMonth);
  }, [groupedAutopay, activeCycleMonth]);

  const validCycleAutopay = useMemo(
    () =>
      cycleAutopay.filter(
        (c) =>
          !EXCLUDED_CYCLE_STATUSES.has(String(c.status || "").toLowerCase()),
      ),
    [cycleAutopay],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredBatches = useMemo(() => {
    let base = cycleBatches;
    if (statusFilter === "pending")
      base = base.filter((b) => b.pendingCount > 0);
    else if (statusFilter === "completed")
      base = base.filter((b) => b.pendingCount === 0);

    if (!normalizedQuery) return base;
    return base.filter((b) => {
      if (b.batchName.toLowerCase().includes(normalizedQuery)) return true;
      if (b.sourceAccountName.toLowerCase().includes(normalizedQuery))
        return true;
      return b.items.some(
        (it) =>
          (it.targetCardName || "").toLowerCase().includes(normalizedQuery) ||
          (it.clearedLinkedBankName || "")
            .toLowerCase()
            .includes(normalizedQuery) ||
          (it.note || "").toLowerCase().includes(normalizedQuery) ||
          (it.phaseName || "").toLowerCase().includes(normalizedQuery),
      );
    });
  }, [cycleBatches, statusFilter, normalizedQuery]);

  const filteredAutopay = useMemo(() => {
    let base = validCycleAutopay;
    if (statusFilter === "pending") {
      base = base.filter((c) => isPendingStatus(c.status));
    } else if (statusFilter === "completed") {
      base = base.filter((c) => !isPendingStatus(c.status));
    }

    if (!normalizedQuery) return base;
    return base.filter((c) => {
      if (c.clusterName.toLowerCase().includes(normalizedQuery)) return true;
      if (c.sourceAccountName.toLowerCase().includes(normalizedQuery))
        return true;
      if ((c.exportBank || "").toLowerCase().includes(normalizedQuery))
        return true;
      if ((c.notes || "").toLowerCase().includes(normalizedQuery)) return true;
      return c.items.some((it) =>
        (it.cardAccountName || "").toLowerCase().includes(normalizedQuery),
      );
    });
  }, [validCycleAutopay, statusFilter, normalizedQuery]);

  // Smart 2-Wave grouping: Before 15 (Hạn 01–15) & After 15 (Hạn 16–31) for clean overview
  const autopayWaves = useMemo<AutopayWaveGroup[]>(() => {
    const before15: GroupedAutopayCycle[] = [];
    const after15: GroupedAutopayCycle[] = [];
    for (const c of filteredAutopay) {
      const m = /^\d{4}-\d{2}-(\d{2})$/.exec(String(c.dueDate || "").trim());
      const day = m?.[1] ? parseInt(m[1], 10) : 20;
      if (day <= 15) before15.push(c);
      else after15.push(c);
    }

    const buildWave = (
      key: string,
      label: string,
      cycles: GroupedAutopayCycle[],
    ): AutopayWaveGroup | null => {
      if (cycles.length === 0) return null;
      const sortedCycles = cycles.slice().sort((a, b) => {
        const dueCmp = String(a.dueDate || "").localeCompare(
          String(b.dueDate || ""),
        );
        if (dueCmp !== 0) return dueCmp;
        return Number(b.totalAmount || 0) - Number(a.totalAmount || 0);
      });
      const totalAmount = sortedCycles.reduce(
        (s, c) => s + Number(c.totalAmount || 0),
        0,
      );
      const pendingCycles = sortedCycles.filter((c) =>
        isPendingStatus(c.status),
      );
      const pendingAmount = pendingCycles.reduce(
        (s, c) => s + Number(c.totalAmount || 0),
        0,
      );
      return {
        dueDate: key,
        label,
        cycles: sortedCycles,
        totalAmount,
        pendingAmount,
        pendingCount: pendingCycles.length,
        hasPending: pendingCycles.length > 0,
      };
    };

    return [
      buildWave("before15", "Đợt 1 — Trước ngày 15 (Hạn 01–15)", before15),
      buildWave("after15", "Đợt 2 — Sau ngày 15 (Hạn 16–31)", after15),
    ].filter((w): w is AutopayWaveGroup => w !== null);
  }, [filteredAutopay]);

  const isWaveExpanded = (wave: AutopayWaveGroup): boolean => {
    if (wave.dueDate in waveExpandedOverrides) {
      return waveExpandedOverrides[wave.dueDate] ?? true;
    }
    return true;
  };

  const allWavesExpanded =
    autopayWaves.length > 0 &&
    autopayWaves.every((wave) => isWaveExpanded(wave));

  const toggleAllWaves = () => {
    const nextState = !allWavesExpanded;
    const nextOverrides: Record<string, boolean> = {};
    for (const wave of autopayWaves) {
      nextOverrides[wave.dueDate] = nextState;
    }
    setWaveExpandedOverrides(nextOverrides);
  };

  const toggleWave = (dueDate: string, currentlyExpanded: boolean) => {
    setWaveExpandedOverrides((prev) => ({
      ...prev,
      [dueDate]: !currentlyExpanded,
    }));
  };

  const toggleCycleExpanded = (cycleId: string) => {
    setExpandedCycleIds((prev) => ({ ...prev, [cycleId]: !prev[cycleId] }));
  };

  const selectedBatch = useMemo(
    () => groupedBatches.find((b) => b.batchId === selectedBatchId) || null,
    [groupedBatches, selectedBatchId],
  );

  const totalPendingBatchAmount = useMemo(
    () =>
      cycleBatches.reduce(
        (sum, b) =>
          sum +
          b.items
            .filter((it) => isPendingStatus(it.itemStatus))
            .reduce((s, it) => s + Number(it.amount || 0), 0),
        0,
      ),
    [cycleBatches],
  );

  const overduePendingAmount = useMemo(
    () =>
      validCycleAutopay
        .filter((c) => isPendingStatus(c.status) && isOverdue(c.dueDate))
        .reduce((sum, c) => sum + Number(c.totalAmount || 0), 0),
    [validCycleAutopay],
  );

  const upcomingPendingAmount = useMemo(
    () =>
      validCycleAutopay
        .filter((c) => isPendingStatus(c.status) && !isOverdue(c.dueDate))
        .reduce((sum, c) => sum + Number(c.totalAmount || 0), 0),
    [validCycleAutopay],
  );

  const settledAutopayCount = useMemo(
    () =>
      validCycleAutopay.filter((c) => {
        const s = String(c.status || "").toLowerCase();
        return (
          s === "completed" || s === "manual_paid" || s === "confirmed_paid"
        );
      }).length,
    [validCycleAutopay],
  );

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const renderAccountLink = (
    name: string | null | undefined,
    kind: "bank" | "card",
    size: "xs" | "sm" = "xs",
    textClass = "font-medium text-light-on-surface",
  ) => {
    const label = (name || "").trim() || "—";
    const clickable = Boolean(onSelectAccount && label !== "—");
    const avatar = (
      <EntityAvatar
        src={resolveAccountImage(label, accountImageMap)}
        alt={label}
        kind={kind}
        size={size}
      />
    );

    if (!clickable) {
      return (
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {avatar}
          <span className={`truncate ${textClass}`}>{label}</span>
        </span>
      );
    }

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectAccount?.(label);
        }}
        className="inline-flex items-center gap-1.5 min-w-0 text-left hover:underline hover:text-light-primary transition-colors cursor-pointer"
      >
        {avatar}
        <span className={`truncate ${textClass}`}>{label}</span>
      </button>
    );
  };

  return (
    <section
      data-testid="batches-page"
      className="flex flex-col gap-gutter-lg min-w-0"
    >
      {/* Header & KPI Strip */}
      <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div>
            <h1 className="text-headline-md text-light-on-surface">
              Batch Clearing &amp; Auto-Pay
            </h1>
            <p className="text-body-sm text-light-on-surface-variant mt-0.5">
              Theo dõi các lô chuyển khoản MBB / VIB / VPB và lịch tự động thanh
              toán cụm thẻ tín dụng theo đợt.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {/* Inline Search */}
            <div className="relative flex items-center">
              <Search
                className="w-3.5 h-3.5 text-light-on-surface-variant absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                data-testid="batches-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm bank, thẻ, cụm, ghi chú..."
                aria-label="Tìm theo bank, thẻ, cụm hoặc ghi chú"
                className="h-9 w-52 sm:w-60 pl-8 pr-7 rounded-md border border-light-outline-variant bg-light-surface text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-tertiary/30"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Xóa tìm kiếm"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-1.5 w-6 h-6 rounded-sm flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {yearOptions.length > 0 && (
              <SelectDropdown
                testId="batches-year-filter"
                value={activeYear}
                onChange={(newYear) => {
                  const firstInYear = availableCycleMonths.find((m) =>
                    m.startsWith(newYear),
                  );
                  if (firstInYear) setSelectedCycleMonth(firstInYear);
                  setSelectedBatchId(null);
                  setWaveExpandedOverrides({});
                  setExpandedCycleIds({});
                }}
                options={yearOptions}
                align="left"
              />
            )}
            <SelectDropdown
              testId="batches-cycle-filter"
              value={activeCycleMonth}
              onChange={(val) => {
                setSelectedCycleMonth(val);
                setSelectedBatchId(null);
                setWaveExpandedOverrides({});
                setExpandedCycleIds({});
              }}
              icon={<Calendar className="w-3.5 h-3.5" aria-hidden="true" />}
              options={cycleMonthOptions}
              searchable={true}
              searchPlaceholder="Tìm kỳ (VD: 2026-12)..."
              align="left"
            />
            <SelectDropdown
              testId="batches-section-filter"
              value={section}
              onChange={(val) =>
                setSection(val as "all" | "batches" | "autopay")
              }
              options={[
                { value: "all", label: "Tất cả" },
                {
                  value: "autopay",
                  label: "Auto-Pay Cycles",
                  badge: String(validCycleAutopay.length),
                },
                {
                  value: "batches",
                  label: "Batch Clearing",
                  badge: String(cycleBatches.length),
                },
              ]}
            />
            <SelectDropdown
              testId="batches-status-filter"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "all", label: "Mọi trạng thái" },
                { value: "pending", label: "Chờ xử lý" },
                { value: "completed", label: "Đã thanh toán" },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          {cycleBatches.length > 0 ? (
            <>
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5" aria-hidden="true" />
                  Batch (
                  {activeCycleMonth === "all" ? "Tất cả" : activeCycleMonth})
                </div>
                <div className="text-headline-md text-light-on-surface mt-1 font-mono">
                  {cycleBatches.length}
                  <span className="text-body-sm font-sans text-light-on-surface-variant ml-1">
                    ({cycleBatches.reduce((s, b) => s + b.items.length, 0)} mục)
                  </span>
                </div>
              </div>

              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
                <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Batch chờ clearing
                </div>
                <div className="text-headline-md text-warning mt-1 font-mono">
                  {formatVnd(totalPendingBatchAmount)}
                </div>
              </div>
            </>
          ) : null}

          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
            <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
              Auto-Pay (
              {activeCycleMonth === "all" ? "Tất cả" : activeCycleMonth})
            </div>
            <div className="text-headline-md text-light-on-surface mt-1 font-mono">
              {validCycleAutopay.length}
              <span className="text-body-sm font-sans text-light-on-surface-variant ml-1">
                cụm thẻ
              </span>
            </div>
            <div className="text-[11px] text-light-on-surface-variant mt-0.5">
              Đã thanh toán: {settledAutopayCount}/{validCycleAutopay.length}
            </div>
          </div>

          {overduePendingAmount > 0 ? (
            <div className="rounded-md border border-light-error/30 bg-light-error-container/20 p-gutter-md">
              <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
                <AlertTriangle
                  className="w-3.5 h-3.5 text-light-error"
                  aria-hidden="true"
                />
                Quá hạn chưa confirm
              </div>
              <div className="text-headline-md text-light-error mt-1 font-mono">
                {formatVnd(overduePendingAmount)}
              </div>
              <div className="text-[11px] text-light-on-surface-variant mt-0.5">
                Cần xác nhận đã thanh toán
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
              <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                Sắp đến hạn
              </div>
              <div className="text-headline-md text-batch mt-1 font-mono">
                {formatVnd(upcomingPendingAmount)}
              </div>
              <div className="text-[11px] text-light-on-surface-variant mt-0.5">
                Chờ thanh toán / chờ confirm
              </div>
            </div>
          )}

          {overduePendingAmount > 0 ? (
            <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
              <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                Sắp đến hạn
              </div>
              <div className="text-headline-md text-batch mt-1 font-mono">
                {formatVnd(upcomingPendingAmount)}
              </div>
              <div className="text-[11px] text-light-on-surface-variant mt-0.5">
                Chờ thanh toán / chờ confirm
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Selected Batch Detail Inspector */}
      {selectedBatch ? (
        <div
          data-testid="batch-detail-inspector"
          className="bg-light-surface border-2 border-light-tertiary/40 rounded-md p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-batch-container text-on-batch-container">
                  Chi tiết Batch
                </span>
                <h2 className="text-title-md text-light-on-surface">
                  {selectedBatch.batchName}
                </h2>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  {selectedBatch.monthYear}
                </span>
              </div>
              <div className="text-body-sm text-light-on-surface-variant mt-1 flex items-center gap-2 flex-wrap">
                <span>Nguồn:</span>
                {renderAccountLink(
                  selectedBatch.sourceAccountName,
                  "bank",
                  "xs",
                )}
                <span>• Tổng:</span>
                <strong className="font-mono text-light-on-surface">
                  {formatVnd(selectedBatch.totalAmount)}
                </strong>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    `id-${selectedBatch.batchId}`,
                    selectedBatch.batchId,
                  )
                }
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-label-sm text-light-on-surface transition-colors"
              >
                {copiedKey === `id-${selectedBatch.batchId}` ? (
                  <>
                    <Check
                      className="w-3.5 h-3.5 text-success"
                      aria-hidden="true"
                    />
                    Đã copy ID
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy Batch ID
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const summaryText = [
                    `Batch: ${selectedBatch.batchName} (${selectedBatch.monthYear})`,
                    `ID: ${selectedBatch.batchId}`,
                    `Nguồn: ${selectedBatch.sourceAccountName}`,
                    `Tổng: ${formatVnd(selectedBatch.totalAmount)}`,
                    ...selectedBatch.items.map(
                      (it, idx) =>
                        `${idx + 1}. ${it.targetCardName || it.clearedLinkedBankName || "—"}: ${formatVnd(it.amount)} [${it.itemStatus}]${it.note ? ` — ${it.note}` : ""}`,
                    ),
                  ].join("\n");
                  handleCopy(`sum-${selectedBatch.batchId}`, summaryText);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-light-primary text-light-on-primary hover:opacity-90 text-label-sm transition-opacity"
              >
                {copiedKey === `sum-${selectedBatch.batchId}` ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Đã copy tóm tắt
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy tóm tắt
                  </>
                )}
              </button>

              <button
                type="button"
                aria-label="Đóng chi tiết batch"
                onClick={() => setSelectedBatchId(null)}
                className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-light-outline-variant hover:bg-light-surface-container text-light-on-surface-variant"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-light-outline-variant">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-label-sm text-light-on-surface-variant">
                  <th className="py-2 px-3">Thẻ / Đích nhận</th>
                  <th className="py-2 px-3">Phase / Bank clearing</th>
                  <th className="py-2 px-3">Trạng thái</th>
                  <th className="py-2 px-3 text-right">Số tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/70">
                {selectedBatch.items.map((item) => {
                  const isItemPending = isPendingStatus(item.itemStatus);
                  const nonOwnerItem =
                    isNonOwnerText(item.targetCardName) ||
                    isNonOwnerText(item.note);
                  return (
                    <tr
                      key={item.batchItemId}
                      className={
                        nonOwnerItem
                          ? "bg-sky-50/70 hover:bg-sky-100/60 border-l-2 border-l-sky-400"
                          : isItemPending
                            ? "bg-amber-50/80 hover:bg-amber-100/70 border-l-2 border-l-amber-400"
                            : "hover:bg-light-surface-container-low/60"
                      }
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          {renderAccountLink(item.targetCardName, "card", "xs")}
                          {nonOwnerItem ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-sky-100 text-sky-700">
                              <Users
                                className="w-2.5 h-2.5"
                                aria-hidden="true"
                              />
                              Người thân
                            </span>
                          ) : null}
                        </div>
                        {item.note ? (
                          <div className="text-[12px] text-light-on-surface-variant truncate max-w-xs mt-0.5">
                            {item.note}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2 px-3 text-light-on-surface-variant">
                        {[item.phaseName, item.clearedLinkedBankName]
                          .filter(Boolean)
                          .join(" • ") || "—"}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${statusTone(
                            item.itemStatus,
                          )}`}
                        >
                          {statusLabel(item.itemStatus)}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-medium text-light-on-surface">
                        {formatVnd(item.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Auto-Pay Cycles Grouped by Wave (dueDate) with Collapsible Waves & Inline Cluster Details */}
      {section === "all" || section === "autopay" ? (
        <div className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-info" aria-hidden="true" />
              <h2 className="text-title-sm text-light-on-surface">
                Auto-Pay theo đợt ({filteredAutopay.length} cụm •{" "}
                {autopayWaves.length} đợt)
              </h2>
            </div>

            {autopayWaves.length > 0 ? (
              <button
                type="button"
                data-testid="toggle-all-waves-btn"
                onClick={toggleAllWaves}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-label-sm text-light-on-surface transition-colors"
              >
                {allWavesExpanded ? (
                  <>
                    <ChevronsDownUp
                      className="w-3.5 h-3.5"
                      aria-hidden="true"
                    />
                    Thu gọn tất cả
                  </>
                ) : (
                  <>
                    <ChevronsUpDown
                      className="w-3.5 h-3.5"
                      aria-hidden="true"
                    />
                    Mở rộng tất cả
                  </>
                )}
              </button>
            ) : null}
          </div>

          {autopayWaves.length === 0 ? (
            <div className="p-8 text-center text-body-sm text-light-on-surface-variant">
              Không có chu kỳ Auto-Pay nào phù hợp bộ lọc.
            </div>
          ) : (
            <div className="divide-y divide-light-outline-variant">
              {autopayWaves.map((wave) => {
                const expanded = isWaveExpanded(wave);
                return (
                  <div
                    key={wave.dueDate}
                    data-testid={`autopay-wave-${wave.dueDate}`}
                  >
                    {/* Wave Header */}
                    <button
                      type="button"
                      onClick={() => toggleWave(wave.dueDate, expanded)}
                      aria-expanded={expanded}
                      className="w-full px-gutter-lg py-2.5 bg-light-surface-container-low hover:bg-light-surface-container flex flex-wrap items-center justify-between gap-2 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {expanded ? (
                          <ChevronDown
                            className="w-4 h-4 text-light-on-surface-variant shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronRight
                            className="w-4 h-4 text-light-on-surface-variant shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="text-label-md font-semibold text-light-on-surface">
                          {wave.label}
                        </span>
                        <span className="text-[11px] font-mono text-light-on-surface-variant">
                          ({wave.cycles.length} cụm)
                        </span>
                        {wave.hasPending ? (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-warning-container text-on-warning-container">
                            {wave.pendingCount} chờ xử lý
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-success-container text-on-success-container">
                            <CheckCircle2
                              className="w-2.5 h-2.5"
                              aria-hidden="true"
                            />
                            Hoàn tất
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[12px] font-mono text-light-on-surface-variant shrink-0">
                        <span>
                          Tổng:{" "}
                          <strong className="text-light-on-surface">
                            {formatVnd(wave.totalAmount)}
                          </strong>
                        </span>
                        {wave.pendingAmount > 0 ? (
                          <span className="text-warning">
                            • Chờ: {formatVnd(wave.pendingAmount)}
                          </span>
                        ) : null}
                      </div>
                    </button>

                    {/* Wave Clusters */}
                    {expanded ? (
                      <div className="divide-y divide-light-outline-variant/60">
                        {wave.cycles.map((cycle) => {
                          const isPending = isPendingStatus(cycle.status);
                          const overdue = isPending && isOverdue(cycle.dueDate);
                          const nonOwner = isNonOwnerCycle(cycle);
                          const isFamilyCluster = cycle.items.length > 1;
                          const clusterExpanded =
                            isFamilyCluster &&
                            Boolean(expandedCycleIds[cycle.cycleId]);
                          const cycleDone = [
                            "completed",
                            "done",
                            "paid",
                            "cleared",
                            "manual_paid",
                            "confirmed_paid",
                          ].includes(String(cycle.status || "").toLowerCase());

                          const rowTint = nonOwner
                            ? "bg-sky-50/70 hover:bg-sky-100/60 border-l-2 border-l-sky-400"
                            : overdue
                              ? "bg-red-50/70 hover:bg-red-100/60 border-l-2 border-l-red-400"
                              : isPending
                                ? "bg-amber-50/70 hover:bg-amber-100/60 border-l-2 border-l-amber-400"
                                : "hover:bg-light-surface-container-low";

                          return (
                            <div
                              key={cycle.cycleId}
                              data-testid={`autopay-row-${cycle.cycleId}`}
                            >
                              <div
                                role={isFamilyCluster ? "button" : undefined}
                                tabIndex={isFamilyCluster ? 0 : undefined}
                                aria-expanded={
                                  isFamilyCluster ? clusterExpanded : undefined
                                }
                                onClick={
                                  isFamilyCluster
                                    ? () => toggleCycleExpanded(cycle.cycleId)
                                    : undefined
                                }
                                onKeyDown={
                                  isFamilyCluster
                                    ? (e) => {
                                        if (
                                          e.key === "Enter" ||
                                          e.key === " "
                                        ) {
                                          e.preventDefault();
                                          toggleCycleExpanded(cycle.cycleId);
                                        }
                                      }
                                    : undefined
                                }
                                className={`w-full text-left px-gutter-lg py-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                                  isFamilyCluster ? "cursor-pointer" : ""
                                } ${rowTint}`}
                              >
                                <div className="min-w-0 flex-1 flex items-start gap-2.5">
                                  {isFamilyCluster ? (
                                    <span className="mt-0.5 text-light-on-surface-variant shrink-0">
                                      {clusterExpanded ? (
                                        <ChevronDown
                                          className="w-4 h-4"
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <ChevronRight
                                          className="w-4 h-4"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </span>
                                  ) : null}

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      {isFamilyCluster ? (
                                        <span className="text-title-sm text-light-on-surface truncate">
                                          {cycle.clusterName}
                                        </span>
                                      ) : (
                                        renderAccountLink(
                                          cycle.items[0]?.cardAccountName ||
                                            cycle.clusterName,
                                          "card",
                                          "xs",
                                          "text-title-sm text-light-on-surface",
                                        )
                                      )}
                                      {nonOwner ? (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-sky-100 text-sky-700">
                                          <Users
                                            className="w-2.5 h-2.5"
                                            aria-hidden="true"
                                          />
                                          Người thân
                                        </span>
                                      ) : null}
                                      {cycle.exportBank ? (
                                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-batch-container/60 text-on-batch-container font-medium">
                                          {cycle.exportBank}
                                        </span>
                                      ) : null}
                                      {overdue ? (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-light-error-container text-light-on-error-container">
                                          <AlertTriangle
                                            className="w-2.5 h-2.5"
                                            aria-hidden="true"
                                          />
                                          Quá hạn
                                        </span>
                                      ) : null}
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${statusTone(
                                          cycle.status,
                                        )}`}
                                      >
                                        {cycleDone ? (
                                          <CheckCircle2
                                            className="w-3 h-3"
                                            aria-hidden="true"
                                          />
                                        ) : null}
                                        {statusLabel(cycle.status)}
                                      </span>
                                      {!isFamilyCluster && cycle.items[0]
                                        ? renderSheetSyncBadge(
                                            cycle.items[0].sheetSyncStatus,
                                            cycle.items[0].sheetSyncBank ||
                                              cycle.exportBank,
                                            cycle.items[0].sheetSyncedAt,
                                          )
                                        : null}
                                    </div>

                                    <div className="text-body-sm text-light-on-surface-variant mt-1 flex items-center gap-2 flex-wrap">
                                      <span className="inline-flex items-center gap-1.5">
                                        <span>Nguồn:</span>
                                        {renderAccountLink(
                                          cycle.sourceAccountName,
                                          "bank",
                                          "xs",
                                          "text-body-sm font-medium text-light-on-surface",
                                        )}
                                      </span>
                                      <span>•</span>
                                      <span>{cycle.items.length} thẻ</span>
                                      {cycle.notes ? (
                                        <>
                                          <span>•</span>
                                          <span className="truncate max-w-xs text-[12px]">
                                            {cycle.notes}
                                          </span>
                                        </>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-3 shrink-0">
                                  <button
                                    type="button"
                                    title="Copy Cycle ID"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopy(
                                        `cycle-${cycle.cycleId}`,
                                        cycle.cycleId,
                                      );
                                    }}
                                    className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-light-outline-variant bg-light-surface hover:bg-light-surface-container text-[11px] text-light-on-surface-variant"
                                  >
                                    {copiedKey === `cycle-${cycle.cycleId}` ? (
                                      <Check
                                        className="w-3 h-3 text-success"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Copy
                                        className="w-3 h-3"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span className="font-mono">
                                      {String(cycle.cycleId || "").slice(0, 6)}
                                    </span>
                                  </button>

                                  <div className="text-right min-w-[100px]">
                                    <div className="text-title-sm font-mono text-light-on-surface">
                                      {formatVnd(cycle.totalAmount)}
                                    </div>
                                    <div className="text-[11px] font-mono text-light-on-surface-variant">
                                      {cycle.cycleMonth}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Inline Member Cards Details */}
                              {clusterExpanded ? (
                                <div className="bg-light-surface-container-low/50 border-t border-light-outline-variant/50 px-gutter-lg py-2.5 pl-12">
                                  {cycle.items.length === 0 ? (
                                    <div className="text-body-sm text-light-on-surface-variant py-1">
                                      Chưa có thẻ thành viên trong cụm này.
                                    </div>
                                  ) : (
                                    <div className="divide-y divide-light-outline-variant/40">
                                      {cycle.items.map((item) => {
                                        const effectiveSt =
                                          item.itemStatus || cycle.status;
                                        const itemPending =
                                          isPendingStatus(effectiveSt);
                                        const itemNonOwner = isNonOwnerText(
                                          item.cardAccountName,
                                        );
                                        return (
                                          <div
                                            key={
                                              item.itemId || item.cardAccountId
                                            }
                                            className={`py-2 px-2.5 flex flex-wrap items-center justify-between gap-2 rounded-sm ${
                                              itemNonOwner
                                                ? "bg-sky-50/70 border-l-2 border-l-sky-400"
                                                : itemPending
                                                  ? "bg-amber-50/60 border-l-2 border-l-amber-400"
                                                  : ""
                                            }`}
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              {renderAccountLink(
                                                item.cardAccountName ||
                                                  "Thẻ tín dụng",
                                                "card",
                                                "xs",
                                              )}
                                              {itemNonOwner ? (
                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-sky-100 text-sky-700">
                                                  Người thân
                                                </span>
                                              ) : null}
                                            </div>
                                            <div className="flex items-center gap-3 shrink-0">
                                              {renderSheetSyncBadge(
                                                item.sheetSyncStatus,
                                                item.sheetSyncBank ||
                                                  cycle.exportBank,
                                                item.sheetSyncedAt,
                                              )}
                                              <span
                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${statusTone(
                                                  effectiveSt,
                                                )}`}
                                              >
                                                {!itemPending ? (
                                                  <CheckCircle2
                                                    className="w-3 h-3"
                                                    aria-hidden="true"
                                                  />
                                                ) : null}
                                                {statusLabel(effectiveSt)}
                                              </span>
                                              <span className="font-mono text-body-sm font-medium text-light-on-surface min-w-[96px] text-right">
                                                {formatVnd(
                                                  item.statementAmount,
                                                )}
                                              </span>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Batch Clearing List */}
      {section === "all" || section === "batches" ? (
        <div className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-batch" aria-hidden="true" />
              <h2 className="text-title-sm text-light-on-surface">
                Danh sách Batch Clearing ({filteredBatches.length})
              </h2>
            </div>
            <span className="text-label-sm text-light-on-surface-variant">
              Nhấn vào dòng để xem chi tiết &amp; copy
            </span>
          </div>

          {filteredBatches.length === 0 ? (
            <div className="p-8 text-center text-body-sm text-light-on-surface-variant">
              Không có batch clearing nào phù hợp bộ lọc.
            </div>
          ) : (
            <div className="divide-y divide-light-outline-variant">
              {filteredBatches.map((batch) => {
                const isSelected = selectedBatchId === batch.batchId;
                const isPending = batch.pendingCount > 0;
                const nonOwner = isNonOwnerBatch(batch);
                return (
                  <div
                    key={batch.batchId}
                    role="button"
                    tabIndex={0}
                    data-testid={`batch-row-${batch.batchId}`}
                    onClick={() =>
                      setSelectedBatchId(isSelected ? null : batch.batchId)
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedBatchId(isSelected ? null : batch.batchId);
                      }
                    }}
                    className={`w-full text-left px-gutter-lg py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-batch-container/40 border-l-2 border-l-batch"
                        : nonOwner
                          ? "bg-sky-50/70 hover:bg-sky-100/60 border-l-2 border-l-sky-400"
                          : isPending
                            ? "bg-amber-50/80 hover:bg-amber-100/70 border-l-2 border-l-amber-400"
                            : "hover:bg-light-surface-container-low"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-title-sm text-light-on-surface truncate">
                          {batch.batchName}
                        </span>
                        {nonOwner ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-sky-100 text-sky-700">
                            <Users className="w-2.5 h-2.5" aria-hidden="true" />
                            Người thân
                          </span>
                        ) : null}
                        <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant">
                          {batch.monthYear}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            batch.pendingCount > 0
                              ? "bg-warning-container text-on-warning-container"
                              : "bg-success-container text-on-success-container"
                          }`}
                        >
                          {batch.pendingCount > 0
                            ? `${batch.pendingCount} chờ xử lý`
                            : "Hoàn tất"}
                        </span>
                      </div>
                      <div className="text-body-sm text-light-on-surface-variant mt-1 flex items-center gap-1.5 flex-wrap">
                        {renderAccountLink(
                          batch.sourceAccountName,
                          "bank",
                          "xs",
                          "text-body-sm font-medium text-light-on-surface",
                        )}
                        <ArrowRight
                          className="w-3 h-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{batch.items.length} giao dịch clearing</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-title-sm font-mono text-light-on-surface">
                        {formatVnd(batch.totalAmount)}
                      </div>
                      <div className="text-[11px] font-mono text-light-on-surface-variant">
                        ID: {String(batch.batchId || "").slice(0, 8)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
