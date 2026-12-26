import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Layers,
  Lock,
  Repeat,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  CardDashboardData,
  EntityNavItem,
  EntitySelection,
  TransactionItem,
} from "../types/finance";
import { formatVnd } from "../utils/format";
import { EntityAvatar } from "./ui/EntityAvatar";

type ExtendedTransaction = TransactionItem & {
  uncappedEstBack?: number;
  realEstCardBack?: number;
  isExcludedFromCashback?: boolean;
  isReconLocked?: boolean;
};

type ExtendedNavItem = EntityNavItem & {
  isPaid?: boolean;
  debt?: number;
};

interface AllDebtRow {
  personId: string;
  personName: string;
  personImageUrl?: string | null;
  cycle: string;
  totalOriginal: number;
  totalCashback: number;
  totalFinalPrice: number;
  totalRepaid: number;
  netDebt: number;
  isPaid: boolean;
}

type ExtendedDashboardData = CardDashboardData & {
  allTransactions?: ExtendedTransaction[];
  allDebts?: AllDebtRow[];
};

export interface OverviewDashboardViewProps {
  data: CardDashboardData;
  onSelectEntity: (ent: EntitySelection) => void;
  onSelectPage: (page: "services" | "batches") => void;
  onSelectTxn: (tx: TransactionItem) => void;
}

const EXCLUDED_SPEND_CATEGORIES = new Set([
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
]);

const CATEGORY_BAR_COLORS = [
  "bg-light-primary",
  "bg-info",
  "bg-light-tertiary",
  "bg-success",
  "bg-warning",
  "bg-light-outline",
];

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
  const norm = (name || "").replace(/^@+/, "").trim().toLowerCase();
  const idNorm = (personId || "").trim().toLowerCase();
  return (
    !norm ||
    EXCLUDED_DEBT_PEOPLE.has(norm) ||
    (Boolean(idNorm) && EXCLUDED_DEBT_PEOPLE.has(idNorm))
  );
}

function isPersonalDebtor(debtor?: string | null): boolean {
  const d = (debtor || "").trim().toLowerCase();
  return (
    !d ||
    d === "cá nhân" ||
    d === "ca nhan" ||
    d === "tôi" ||
    d === "toi" ||
    d === "self"
  );
}

function isBatchPending(status?: string | null): boolean {
  const s = (status || "").trim().toLowerCase();
  return !["completed", "done", "cleared", "cancelled"].includes(s);
}

export function OverviewDashboardView({
  data,
  onSelectEntity,
  onSelectPage,
  onSelectTxn,
}: OverviewDashboardViewProps) {
  const extData = data as ExtendedDashboardData;

  const [txnSearch, setTxnSearch] = useState("");
  const [txnTypeFilter, setTxnTypeFilter] = useState<
    "all" | "expense" | "lent" | "transfer" | "locked"
  >("all");
  const [txnAccountFilter, setTxnAccountFilter] = useState<string>("all");
  const [pageSize, setPageSize] = useState<25 | 50 | 100>(25);
  const [currentPage, setCurrentPage] = useState(1);

  const allTransactions = useMemo<ExtendedTransaction[]>(() => {
    if (
      Array.isArray(extData.allTransactions) &&
      extData.allTransactions.length > 0
    ) {
      return extData.allTransactions;
    }
    return (data.transactions || []) as ExtendedTransaction[];
  }, [extData.allTransactions, data.transactions]);

  // Unified person debt list (aggregated per person)
  const personDebtList = useMemo(() => {
    if (Array.isArray(extData.allDebts) && extData.allDebts.length > 0) {
      const byPerson = new Map<
        string,
        {
          personId: string;
          personName: string;
          personImageUrl?: string | null;
          cycles: Set<string>;
          totalOriginal: number;
          totalCashback: number;
          totalFinalPrice: number;
          totalRepaid: number;
          netDebt: number;
          isPaid: boolean;
        }
      >();

      for (const row of extData.allDebts) {
        if (isExcludedDebtPerson(row.personName)) continue;
        const key = row.personId || row.personName.toLowerCase();
        const existing = byPerson.get(key);
        if (existing) {
          if (row.cycle) existing.cycles.add(row.cycle);
          existing.totalOriginal += Number(row.totalOriginal ?? 0);
          existing.totalCashback += Number(row.totalCashback ?? 0);
          existing.totalFinalPrice += Number(row.totalFinalPrice ?? 0);
          existing.totalRepaid += Number(row.totalRepaid ?? 0);
          existing.netDebt += Math.max(0, Number(row.netDebt ?? 0));
          existing.isPaid =
            existing.netDebt <= 0 && existing.totalFinalPrice > 0;
        } else {
          const net = Math.max(0, Number(row.netDebt ?? 0));
          byPerson.set(key, {
            personId: row.personId,
            personName: row.personName,
            personImageUrl: row.personImageUrl ?? null,
            cycles: new Set(row.cycle ? [row.cycle] : []),
            totalOriginal: Number(row.totalOriginal ?? 0),
            totalCashback: Number(row.totalCashback ?? 0),
            totalFinalPrice: Number(row.totalFinalPrice ?? 0),
            totalRepaid: Number(row.totalRepaid ?? 0),
            netDebt: net,
            isPaid:
              row.isPaid || (net <= 0 && Number(row.totalFinalPrice ?? 0) > 0),
          });
        }
      }

      return Array.from(byPerson.values()).sort((a, b) => {
        if (a.netDebt > 0 && b.netDebt <= 0) return -1;
        if (a.netDebt <= 0 && b.netDebt > 0) return 1;
        return b.netDebt - a.netDebt || b.totalOriginal - a.totalOriginal;
      });
    }

    const navPeople = (data.navCatalog?.people || []) as ExtendedNavItem[];
    if (navPeople.length > 0) {
      return navPeople
        .filter((p) => !isExcludedDebtPerson(p.name))
        .map((p) => {
          const net = Math.max(0, Number(p.amount ?? 0));
          return {
            personId: p.id,
            personName: p.name,
            personImageUrl: p.imageUrl ?? null,
            cycles: new Set<string>(),
            totalOriginal: net,
            totalCashback: 0,
            totalFinalPrice: net,
            totalRepaid: 0,
            netDebt: net,
            isPaid: Boolean(p.isPaid) || net <= 0,
          };
        })
        .sort((a, b) => b.netDebt - a.netDebt);
    }

    return Object.values(data.people || {})
      .filter((p) => !isExcludedDebtPerson(p.name))
      .map((p) => {
        const net = Math.max(0, Number(p.netReceivable ?? 0));
        return {
          personId: p.key,
          personName: p.name,
          personImageUrl: null,
          cycles: new Set<string>(),
          totalOriginal: p.totalLent,
          totalCashback: p.cashbackShared,
          totalFinalPrice: Math.max(0, p.totalLent - p.cashbackShared),
          totalRepaid: 0,
          netDebt: net,
          isPaid: net <= 0,
        };
      })
      .sort((a, b) => b.netDebt - a.netDebt);
  }, [extData.allDebts, data.navCatalog?.people, data.people]);

  // Row 1 — Executive KPI calculations
  const kpiMetrics = useMemo(() => {
    const banks = (data.navCatalog?.banks || []) as ExtendedNavItem[];
    const cards = (data.navCatalog?.cards || []) as ExtendedNavItem[];

    // Parent banks already include child yield pockets in available_balance; avoid double-counting yield pockets
    const nonYieldBanks = banks.filter((b) => !b.isYieldPocket);
    const yieldPockets = banks.filter((b) => b.isYieldPocket);
    const totalLiquidity =
      nonYieldBanks.length > 0
        ? nonYieldBanks.reduce((sum, b) => sum + Number(b.amount ?? 0), 0)
        : banks.length > 0
          ? banks.reduce((sum, b) => sum + Number(b.amount ?? 0), 0)
          : data.summary.entityKind === "bank"
            ? Number(data.summary.availableBalance ?? 0)
            : 0;

    // Total Credit Card Debt (deduplicated across linkedCards + summary + navCatalog cards)
    const debtByCard = new Map<string, number>();
    if (
      data.summary.entityKind !== "bank" &&
      data.summary.entityKind !== "person"
    ) {
      debtByCard.set(
        data.summary.cardName.toLowerCase(),
        Math.max(0, Number(data.summary.currentDebt ?? 0)),
      );
    }
    for (const lc of data.linkedCards || []) {
      if (lc.limit > 0 || lc.debt > 0) {
        debtByCard.set(
          lc.name.toLowerCase(),
          Math.max(0, Number(lc.debt ?? 0)),
        );
      }
    }
    for (const c of cards) {
      const key = c.name.toLowerCase();
      if (!debtByCard.has(key) && typeof c.debt === "number") {
        debtByCard.set(key, Math.max(0, c.debt));
      }
    }
    const totalCardDebt = Array.from(debtByCard.values()).reduce(
      (s, v) => s + v,
      0,
    );

    // Total People Receivable
    const totalReceivable = personDebtList.reduce(
      (s, p) => s + Math.max(0, p.netDebt),
      0,
    );
    const unpaidPeopleCount = personDebtList.filter(
      (p) => p.netDebt > 0,
    ).length;
    const paidPeopleCount = personDebtList.filter((p) => p.netDebt <= 0).length;

    // Estimated Cashback This Cycle
    const activeCycle = data.summary.cycle;
    let cycleRealEst = 0;
    let cycleShared = 0;
    for (const tx of allTransactions) {
      if (tx.isTransfer || tx.amount > 0 || tx.isExcludedFromCashback) continue;
      const cat = (tx.category || "").trim().toLowerCase();
      if (EXCLUDED_SPEND_CATEGORIES.has(cat)) continue;
      if (activeCycle && tx.cycle && tx.cycle !== activeCycle) continue;
      cycleRealEst += Number(tx.realEstCardBack ?? tx.estCardBack ?? 0);
      cycleShared += Math.abs(Number(tx.cashbackAmount ?? 0));
    }
    const estCashback =
      cycleRealEst > 0 ? cycleRealEst : Number(data.cashback.earned ?? 0);
    const cashbackProfit = estCashback - cycleShared;

    return {
      totalLiquidity,
      bankCount: nonYieldBanks.length || banks.length,
      yieldCount: yieldPockets.length,
      totalCardDebt,
      cardCount: cards.length || Math.max(1, debtByCard.size),
      totalReceivable,
      unpaidPeopleCount,
      paidPeopleCount,
      estCashback,
      cycleShared,
      cashbackProfit,
    };
  }, [data, personDebtList, allTransactions]);

  // Pending batches & active services
  const pendingBatches = useMemo(() => {
    const items = (data.batches || []).filter((b) =>
      isBatchPending(b.itemStatus),
    );
    const grouped = new Map<
      string,
      {
        id: string;
        name: string;
        monthYear: string;
        source: string;
        amount: number;
        count: number;
        status: string;
      }
    >();
    for (const b of items) {
      const existing = grouped.get(b.batchId);
      if (existing) {
        existing.amount += Number(b.amount ?? 0);
        existing.count += 1;
      } else {
        grouped.set(b.batchId, {
          id: b.batchId,
          name: b.batchName,
          monthYear: b.monthYear,
          source: b.sourceAccountName || "—",
          amount: Number(b.amount ?? 0),
          count: 1,
          status: b.itemStatus,
        });
      }
    }
    return Array.from(grouped.values()).sort((a, b) => b.amount - a.amount);
  }, [data.batches]);

  const upcomingAutopay = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        clusterName: string;
        dueDate: string;
        amount: number;
        status: string;
      }
    >();
    for (const c of data.autopayCycles || []) {
      if (!isBatchPending(c.status)) continue;
      if (!map.has(c.cycleId)) {
        map.set(c.cycleId, {
          id: c.cycleId,
          clusterName: c.clusterName,
          dueDate: c.dueDate || c.cycleMonth,
          amount: Number(c.totalAmount ?? c.statementAmount ?? 0),
          status: c.status,
        });
      }
    }
    return Array.from(map.values());
  }, [data.autopayCycles]);

  const activeServices = useMemo(() => {
    const subsByService = new Map<string, number>();
    for (const s of data.subscriptions || []) {
      if (s.isActive) {
        subsByService.set(
          s.serviceId,
          (subsByService.get(s.serviceId) || 0) + 1,
        );
      }
    }
    return (data.services || [])
      .filter((s) => s.isActive)
      .map((s) => ({
        ...s,
        activeSlots: subsByService.get(s.id) || 0,
      }))
      .sort((a, b) => b.pricePerCycle - a.pricePerCycle);
  }, [data.services, data.subscriptions]);

  // Row 2 Right — Top Spending Categories + Personal vs People Lent Split
  const spendingAnalytics = useMemo(() => {
    const catTotals = new Map<string, number>();
    let personalSpend = 0;
    let peopleSpend = 0;

    for (const tx of allTransactions) {
      if (tx.isTransfer || tx.amount > 0) continue;
      const catRaw = (tx.category || "Khác").trim();
      if (EXCLUDED_SPEND_CATEGORIES.has(catRaw.toLowerCase())) continue;

      const amt = Math.abs(Number(tx.originalAmount || tx.amount || 0));
      catTotals.set(catRaw, (catTotals.get(catRaw) || 0) + amt);

      if (isPersonalDebtor(tx.debtor)) {
        personalSpend += amt;
      } else {
        peopleSpend += amt;
      }
    }

    const totalSpend = personalSpend + peopleSpend;
    const topCategories = Array.from(catTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, amount]) => ({
        name,
        amount,
        pct: totalSpend > 0 ? Math.round((amount / totalSpend) * 1000) / 10 : 0,
      }));

    const maxCatAmount = topCategories[0]?.amount || 1;
    const personalPct =
      totalSpend > 0 ? Math.round((personalSpend / totalSpend) * 1000) / 10 : 0;
    const peoplePct =
      totalSpend > 0 ? Math.round((100 - personalPct) * 10) / 10 : 0;

    return {
      totalSpend,
      topCategories,
      maxCatAmount,
      personalSpend,
      peopleSpend,
      personalPct,
      peoplePct,
    };
  }, [allTransactions]);

  // Row 2 Left — Deterministic AI Insights
  const aiInsights = useMemo(() => {
    const insights: Array<{
      id: string;
      tone: "warning" | "info" | "batch" | "success";
      title: string;
      description: string;
      actionLabel?: string;
      onAction?: () => void;
    }> = [];

    // 1. Cashback Cap alert
    if (data.cashback.cap > 0) {
      const pct = Math.min(100, Math.round(data.cashback.percent));
      const isNearCap = pct >= 75;
      insights.push({
        id: "insight-cap",
        tone: isNearCap ? "warning" : "batch",
        title: isNearCap
          ? `${data.summary.cardName} đã đạt ${pct}% trần Cashback`
          : `Tiến độ trần Cashback ${data.summary.cardName}: ${pct}%`,
        description:
          data.cashback.remaining > 0
            ? `Còn lại ${formatVnd(data.cashback.remaining, { suffix: true })} hạn mức hoàn tiền trong kỳ ${data.cashback.cycle}.`
            : `Đã chạm trần ${formatVnd(data.cashback.cap, { suffix: true })} kỳ ${data.cashback.cycle} — cân nhắc chuyển chi tiêu sang thẻ khác.`,
        actionLabel: "Xem thẻ",
        onAction: () => {
          const cardNav = data.navCatalog?.cards.find(
            (c) => c.name.toLowerCase() === data.summary.cardName.toLowerCase(),
          );
          if (cardNav) {
            onSelectEntity({
              kind: "card",
              id: cardNav.id,
              name: cardNav.name,
            });
          }
        },
      });
    }

    // 2. Highest pending debt
    const topDebtor = personDebtList.find((p) => p.netDebt > 0);
    if (topDebtor) {
      insights.push({
        id: "insight-debt",
        tone: "info",
        title: `Công nợ cao nhất: ${topDebtor.personName} (${formatVnd(topDebtor.netDebt, { suffix: true })})`,
        description: `Hiện có ${kpiMetrics.unpaidPeopleCount} người chưa tất toán với tổng phải thu ${formatVnd(kpiMetrics.totalReceivable, { suffix: true })}.`,
        actionLabel: "Mở công nợ",
        onAction: () =>
          onSelectEntity({
            kind: "person",
            id: topDebtor.personId,
            name: topDebtor.personName,
          }),
      });
    }

    // 3. Pending batches / autopay
    const totalPendingBatchAmt =
      pendingBatches.reduce((s, b) => s + b.amount, 0) +
      upcomingAutopay.reduce((s, c) => s + c.amount, 0);
    const totalPendingItems = pendingBatches.length + upcomingAutopay.length;
    if (totalPendingItems > 0) {
      insights.push({
        id: "insight-batch",
        tone: "warning",
        title: `${totalPendingItems} Batch / Auto-Pay đang chờ xử lý`,
        description: `Tổng giá trị cần chuyển khoản ${formatVnd(totalPendingBatchAmt, { suffix: true })}. Kiểm tra số dư ngân hàng nguồn trước hạn.`,
        actionLabel: "Quản lý Batch",
        onAction: () => onSelectPage("batches"),
      });
    }

    // 4. Active recurring services
    if (activeServices.length > 0) {
      const monthlyServicesTotal = activeServices.reduce(
        (s, svc) => s + svc.pricePerCycle,
        0,
      );
      const topNames = activeServices
        .slice(0, 3)
        .map((s) => s.name)
        .join(", ");
      insights.push({
        id: "insight-services",
        tone: "success",
        title: `${activeServices.length} dịch vụ Cron đang hoạt động`,
        description: `${topNames}${activeServices.length > 3 ? ` và ${activeServices.length - 3} dịch vụ khác` : ""} • Tổng ${formatVnd(monthlyServicesTotal, { suffix: true })}/chu kỳ.`,
        actionLabel: "Quản lý Services",
        onAction: () => onSelectPage("services"),
      });
    }

    return insights;
  }, [
    data.cashback,
    data.summary.cardName,
    data.navCatalog?.cards,
    personDebtList,
    kpiMetrics.unpaidPeopleCount,
    kpiMetrics.totalReceivable,
    pendingBatches,
    upcomingAutopay,
    activeServices,
    onSelectEntity,
    onSelectPage,
  ]);

  // Row 4 — All Transactions Explorer filtering
  const distinctAccounts = useMemo(() => {
    const set = new Set<string>();
    for (const tx of allTransactions) {
      const name = (tx.accountName || tx.fromAccountName || "").trim();
      if (name) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allTransactions]);

  const filteredAllTxns = useMemo(() => {
    const q = txnSearch.trim().toLowerCase();
    return allTransactions.filter((tx) => {
      if (txnTypeFilter === "expense" && (tx.isTransfer || tx.amount > 0))
        return false;
      if (txnTypeFilter === "lent" && isPersonalDebtor(tx.debtor)) return false;
      if (txnTypeFilter === "transfer" && !tx.isTransfer) return false;
      if (
        txnTypeFilter === "locked" &&
        !tx.isReconLocked &&
        tx.statusKey !== "locked"
      )
        return false;

      if (txnAccountFilter !== "all") {
        const acctName = (tx.accountName || tx.fromAccountName || "").trim();
        if (acctName !== txnAccountFilter) return false;
      }

      if (q) {
        const haystack = [
          tx.title,
          tx.shop,
          tx.note,
          tx.category,
          tx.accountName,
          tx.fromAccountName,
          tx.debtor,
          tx.id,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [allTransactions, txnSearch, txnTypeFilter, txnAccountFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [txnSearch, txnTypeFilter, txnAccountFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredAllTxns.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedTxns = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAllTxns.slice(start, start + pageSize);
  }, [filteredAllTxns, safePage, pageSize]);

  const startRowIdx =
    filteredAllTxns.length > 0 ? (safePage - 1) * pageSize + 1 : 0;
  const endRowIdx = Math.min(safePage * pageSize, filteredAllTxns.length);

  const insightToneMap: Record<
    "warning" | "info" | "batch" | "success",
    string
  > = {
    warning: "bg-warning-container text-on-warning-container border-warning/30",
    info: "bg-info-container text-on-info-container border-info/30",
    batch:
      "bg-batch-container text-on-batch-container border-light-tertiary/30",
    success: "bg-success-container text-on-success-container border-success/30",
  };

  return (
    <section
      data-testid="overview-dashboard-page"
      className="flex flex-col gap-gutter-lg min-w-0"
    >
      {/* Top Command Center Header */}
      <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <div className="flex items-center gap-gutter-sm">
            <h1 className="font-title text-title-lg text-light-on-surface">
              Tổng quan Tài chính (Command Center)
            </h1>
            <span
              className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                data.source === "live"
                  ? "bg-success-container text-on-success-container"
                  : "bg-warning-container text-on-warning-container"
              }`}
            >
              {data.source === "live" ? "Live DB" : "Mock Mode"}
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
            Kỳ sao kê {data.summary.cycle} • {allTransactions.length} giao dịch
            gần nhất trên toàn hệ thống
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => onSelectPage("batches")}
            className="inline-flex items-center gap-1.5 h-8 px-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm text-light-on-surface transition-colors"
          >
            <Layers
              className="w-3.5 h-3.5 text-on-batch-container"
              aria-hidden="true"
            />
            <span>Quản lý Batch</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectPage("services")}
            className="inline-flex items-center gap-1.5 h-8 px-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm text-light-on-surface transition-colors"
          >
            <Repeat
              className="w-3.5 h-3.5 text-on-info-container"
              aria-hidden="true"
            />
            <span>Quản lý Services</span>
          </button>
        </div>
      </div>

      {/* Row 1 — 4 Executive KPI Cards */}
      <div
        data-testid="overview-kpi-grid"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md"
      >
        {/* KPI 1: Total Liquidity */}
        <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Tổng Thanh Khoản (Banks + Yield)
            </span>
            <span className="w-8 h-8 rounded bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="font-title text-title-lg text-light-on-surface tabular-nums">
            {formatVnd(kpiMetrics.totalLiquidity, { suffix: true })}
          </p>
          <p className="font-label text-label-sm text-light-on-surface-variant">
            {kpiMetrics.bankCount} ngân hàng
            {kpiMetrics.yieldCount > 0
              ? ` • ${kpiMetrics.yieldCount} hũ sinh lời`
              : ""}
          </p>
        </div>

        {/* KPI 2: Total Credit Card Debt */}
        <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Tổng Dư Nợ Thẻ Tín Dụng
            </span>
            <span className="w-8 h-8 rounded bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="font-title text-title-lg text-on-warning-container tabular-nums">
            {formatVnd(kpiMetrics.totalCardDebt, { suffix: true })}
          </p>
          <p className="font-label text-label-sm text-light-on-surface-variant">
            {kpiMetrics.cardCount} thẻ tín dụng hoạt động
          </p>
        </div>

        {/* KPI 3: Total People Receivable */}
        <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Tổng Công Nợ Phải Thu (People)
            </span>
            <span className="w-8 h-8 rounded bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="font-title text-title-lg text-on-success-container tabular-nums">
            {formatVnd(kpiMetrics.totalReceivable, { suffix: true })}
          </p>
          <p className="font-label text-label-sm text-light-on-surface-variant">
            {kpiMetrics.unpaidPeopleCount} đang nợ •{" "}
            {kpiMetrics.paidPeopleCount} đã tất toán
          </p>
        </div>

        {/* KPI 4: Estimated Cashback This Cycle */}
        <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Cashback Ước Tính Kỳ Này
            </span>
            <span className="w-8 h-8 rounded bg-batch-container text-on-batch-container flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="font-title text-title-lg text-on-batch-container tabular-nums">
            {formatVnd(kpiMetrics.estCashback, { signed: true, suffix: true })}
          </p>
          <p className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
            Share: {formatVnd(kpiMetrics.cycleShared)} • Profit:{" "}
            {formatVnd(kpiMetrics.cashbackProfit, { signed: true })}
          </p>
        </div>
      </div>

      {/* Row 2 — AI Insights & Visual Analytics (2-column grid) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg">
        {/* Left: AI Insights */}
        <div
          data-testid="overview-ai-insights"
          className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-8 h-8 rounded bg-batch-container text-on-batch-container flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-title text-title-md text-light-on-surface">
                  Phân tích Thông minh (AI Insights)
                </h2>
                <p className="font-label text-label-sm text-light-on-surface-variant">
                  Cảnh báo trần Cashback, công nợ nổi bật, batch sắp tới &amp;
                  dịch vụ định kỳ
                </p>
              </div>
            </div>
            <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
              {aiInsights.length} gợi ý
            </span>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {aiInsights.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-gutter-md">
                Mọi chỉ số tài chính hiện đang ổn định.
              </p>
            ) : (
              aiInsights.map((ins) => (
                <div
                  key={ins.id}
                  className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-low flex items-start justify-between gap-gutter-md"
                >
                  <div className="flex items-start gap-gutter-sm min-w-0">
                    <span
                      className={`mt-0.5 px-2 py-0.5 rounded text-[11px] font-label shrink-0 border ${insightToneMap[ins.tone]}`}
                    >
                      {ins.tone === "warning"
                        ? "Cảnh báo"
                        : ins.tone === "info"
                          ? "Công nợ"
                          : ins.tone === "batch"
                            ? "Cashback"
                            : "Cron"}
                    </span>
                    <div className="min-w-0">
                      <p className="font-title text-title-sm text-light-on-surface">
                        {ins.title}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                        {ins.description}
                      </p>
                    </div>
                  </div>
                  {ins.actionLabel && ins.onAction && (
                    <button
                      type="button"
                      onClick={ins.onAction}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container font-label text-label-sm text-light-primary shrink-0 transition-colors"
                    >
                      <span>{ins.actionLabel}</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Biểu đồ Chi tiêu */}
        <div
          data-testid="overview-spending-chart"
          className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-8 h-8 rounded bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-title text-title-md text-light-on-surface">
                  Biểu đồ Chi tiêu
                </h2>
                <p className="font-label text-label-sm text-light-on-surface-variant">
                  Top hạng mục chi tiêu &amp; Tỷ trọng Cá nhân vs Quẹt hộ
                </p>
              </div>
            </div>
            <span className="font-title text-title-sm text-light-on-surface tabular-nums">
              {formatVnd(spendingAnalytics.totalSpend, { suffix: true })}
            </span>
          </div>

          {/* Personal vs People Lent Split */}
          <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
            <div className="flex items-center justify-between text-label-sm font-label">
              <span className="text-light-on-surface">
                Cá nhân (Tôi): {spendingAnalytics.personalPct}%
              </span>
              <span className="text-on-info-container">
                Quẹt hộ (People): {spendingAnalytics.peoplePct}%
              </span>
            </div>
            <div className="w-full h-4 rounded-full bg-light-surface-container overflow-hidden flex">
              {spendingAnalytics.personalPct > 0 && (
                <div
                  className="h-full bg-light-primary transition-all duration-surface-enter"
                  style={{ width: `${spendingAnalytics.personalPct}%` }}
                  title={`Cá nhân: ${formatVnd(spendingAnalytics.personalSpend, { suffix: true })}`}
                />
              )}
              {spendingAnalytics.peoplePct > 0 && (
                <div
                  className="h-full bg-info transition-all duration-surface-enter"
                  style={{ width: `${spendingAnalytics.peoplePct}%` }}
                  title={`Quẹt hộ: ${formatVnd(spendingAnalytics.peopleSpend, { suffix: true })}`}
                />
              )}
            </div>
            <div className="flex items-center justify-between text-[11px] font-label text-light-on-surface-variant tabular-nums">
              <span>
                {formatVnd(spendingAnalytics.personalSpend, { suffix: true })}
              </span>
              <span>
                {formatVnd(spendingAnalytics.peopleSpend, { suffix: true })}
              </span>
            </div>
          </div>

          {/* Top Spending Categories Horizontal Bar Chart */}
          <div className="flex flex-col gap-2.5">
            {spendingAnalytics.topCategories.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Chưa có dữ liệu chi tiêu để hiển thị biểu đồ.
              </p>
            ) : (
              spendingAnalytics.topCategories.map((cat, idx) => {
                const widthPct = Math.max(
                  4,
                  Math.round(
                    (cat.amount / spendingAnalytics.maxCatAmount) * 100,
                  ),
                );
                const colorCls =
                  CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length];
                return (
                  <div key={cat.name} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-label-sm font-label">
                      <span className="text-light-on-surface truncate">
                        {cat.name}
                      </span>
                      <span className="text-light-on-surface-variant tabular-nums shrink-0">
                        <strong className="text-light-on-surface">
                          {formatVnd(cat.amount)}
                        </strong>{" "}
                        ({cat.pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden">
                      <div
                        className={`h-full rounded-full ${colorCls} transition-all duration-surface-enter`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Row 3 — Quick Debt & Upcoming Batch/Cron (2-column grid) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg">
        {/* Left: Quản lý Công nợ nhanh */}
        <div
          data-testid="overview-quick-debts"
          className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-title-md text-light-on-surface">
                Quản lý Công nợ nhanh
              </h2>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                Nhấp vào từng người để mở chi tiết sao kê &amp; hoàn tiền
              </p>
            </div>
            <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
              {personDebtList.length} người
            </span>
          </div>

          <div className="divide-y divide-light-outline-variant max-h-[340px] overflow-y-auto pr-1">
            {personDebtList.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-gutter-md">
                Chưa có dữ liệu công nợ cá nhân.
              </p>
            ) : (
              personDebtList.map((person) => {
                const isUnpaid = person.netDebt > 0;
                return (
                  <button
                    key={person.personId || person.personName}
                    type="button"
                    onClick={() =>
                      onSelectEntity({
                        kind: "person",
                        id: person.personId,
                        name: person.personName,
                      })
                    }
                    className="w-full py-gutter-sm px-2 -mx-2 rounded hover:bg-light-surface-container-low flex items-center justify-between gap-gutter-sm text-left transition-colors"
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <EntityAvatar
                        src={person.personImageUrl}
                        alt={person.personName}
                        fallbackText={person.personName}
                        kind="person"
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-title text-title-sm text-light-on-surface truncate">
                          {person.personName}
                        </p>
                        <p className="font-label text-[11px] text-light-on-surface-variant tabular-nums truncate">
                          Gốc: {formatVnd(person.totalOriginal)}
                          {person.totalCashback > 0
                            ? ` • CB Share: ${formatVnd(person.totalCashback)}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p
                          className={`font-title text-title-sm tabular-nums ${
                            isUnpaid
                              ? "text-on-warning-container"
                              : "text-on-success-container"
                          }`}
                        >
                          {isUnpaid
                            ? formatVnd(person.netDebt, { suffix: true })
                            : "0 ₫"}
                        </p>
                        <p className="font-label text-[11px] text-light-on-surface-variant">
                          {isUnpaid ? "Còn nợ" : "Đã tất toán"}
                        </p>
                      </div>
                      {isUnpaid ? (
                        <AlertCircle
                          className="w-4 h-4 text-on-warning-container shrink-0"
                          aria-label="Còn nợ"
                        />
                      ) : (
                        <CheckCircle2
                          className="w-4 h-4 text-on-success-container shrink-0"
                          aria-label="Đã tất toán"
                        />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Batch sắp tới & Cron Services */}
        <div
          data-testid="overview-batch-cron"
          className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md"
        >
          {/* Batches subsection */}
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock
                  className="w-4 h-4 text-on-batch-container"
                  aria-hidden="true"
                />
                <h2 className="font-title text-title-md text-light-on-surface">
                  Batch &amp; Auto-Pay sắp tới
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectPage("batches")}
                className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary hover:underline"
              >
                <span>Quản lý Batch</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {pendingBatches.length === 0 && upcomingAutopay.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-1">
                Không có batch hoặc auto-pay nào đang chờ xử lý.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {pendingBatches.slice(0, 3).map((b) => (
                  <div
                    key={b.id}
                    className="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-title text-title-sm text-light-on-surface truncate">
                        {b.name}
                      </p>
                      <p className="font-label text-[11px] text-light-on-surface-variant truncate">
                        Nguồn: {b.source} • {b.count} mục • {b.monthYear}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-title text-title-sm text-light-on-surface tabular-nums">
                        {formatVnd(b.amount, { suffix: true })}
                      </p>
                      <span className="inline-block px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-[10px]">
                        {b.status}
                      </span>
                    </div>
                  </div>
                ))}
                {upcomingAutopay.slice(0, 2).map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-title text-title-sm text-light-on-surface truncate">
                        Auto-Pay: {c.clusterName}
                      </p>
                      <p className="font-label text-[11px] text-light-on-surface-variant">
                        Hạn: {c.dueDate}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-title text-title-sm text-light-on-surface tabular-nums">
                        {formatVnd(c.amount, { suffix: true })}
                      </p>
                      <span className="inline-block px-1.5 py-0.5 rounded bg-batch-container text-on-batch-container font-label text-[10px]">
                        {c.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <hr className="border-light-outline-variant" />

          {/* Cron Services subsection */}
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Repeat
                  className="w-4 h-4 text-on-info-container"
                  aria-hidden="true"
                />
                <h2 className="font-title text-title-md text-light-on-surface">
                  Cron Services đang hoạt động
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectPage("services")}
                className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary hover:underline"
              >
                <span>Quản lý Services</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {activeServices.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant py-1">
                Chưa có dịch vụ định kỳ nào đang hoạt động.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeServices.slice(0, 4).map((svc) => (
                  <div
                    key={svc.id}
                    className="p-2.5 rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-title text-title-sm text-light-on-surface truncate">
                        {svc.name}
                      </p>
                      <p className="font-label text-[11px] text-light-on-surface-variant truncate">
                        {svc.activeSlots}/{svc.totalSlots || "?"} slots
                        {svc.accountName ? ` • ${svc.accountName}` : ""}
                      </p>
                    </div>
                    <span className="font-label text-label-sm text-light-on-surface tabular-nums shrink-0">
                      {formatVnd(svc.pricePerCycle)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 4 — All Transactions Explorer */}
      <div
        data-testid="overview-all-transactions"
        className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-title text-title-md text-light-on-surface">
              Tất cả Giao dịch Toàn hệ thống (All Transactions Explorer)
            </h2>
            <p className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
              Hiển thị{" "}
              {filteredAllTxns.length > 0 ? `${startRowIdx}–${endRowIdx}` : "0"}{" "}
              / {filteredAllTxns.length} giao dịch • Nhấp vào dòng để mở chi
              tiết
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {/* Search input */}
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-light-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                data-testid="overview-txn-search"
                value={txnSearch}
                onChange={(e) => {
                  setTxnSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm shop, ghi chú, tài khoản, người..."
                className="h-8 pl-8 pr-7 w-56 sm:w-64 rounded border border-light-outline-variant bg-light-surface-container-low font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary/30"
              />
              {txnSearch && (
                <button
                  type="button"
                  onClick={() => setTxnSearch("")}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-light-on-surface-variant hover:text-light-on-surface"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Account filter */}
            {distinctAccounts.length > 0 && (
              <select
                data-testid="overview-account-filter"
                value={txnAccountFilter}
                onChange={(e) => {
                  setTxnAccountFilter(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Lọc theo tài khoản"
                className="h-8 px-2.5 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/30"
              >
                <option value="all">
                  Tất cả tài khoản ({distinctAccounts.length})
                </option>
                {distinctAccounts.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Quick type filter pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: "Tất cả" },
              { id: "expense", label: "Chi tiêu" },
              { id: "lent", label: "Quẹt hộ" },
              { id: "transfer", label: "Chuyển khoản" },
              { id: "locked", label: "Đã khóa sổ" },
            ] as const
          ).map((pill) => {
            const active = txnTypeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setTxnTypeFilter(pill.id);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-full font-label text-label-sm transition-colors border ${
                  active
                    ? "bg-light-primary text-light-on-primary border-light-primary"
                    : "bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* Table */}
        <div className="overflow-x-auto border border-light-outline-variant rounded">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                <th className="py-gutter-sm px-gutter-md font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
                  Ngày
                </th>
                <th className="py-gutter-sm px-gutter-md font-label text-label-sm text-light-on-surface-variant">
                  Shop / Ghi chú
                </th>
                <th className="py-gutter-sm px-gutter-md font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
                  Tài khoản
                </th>
                <th className="py-gutter-sm px-gutter-md font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
                  Người
                </th>
                <th className="py-gutter-sm px-gutter-md font-label text-label-sm text-light-on-surface-variant text-right whitespace-nowrap">
                  Số tiền
                </th>
                <th className="py-gutter-sm px-gutter-md font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
                  Trạng thái
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {paginatedTxns.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-gutter-xl px-gutter-md text-center font-body text-body-sm text-light-on-surface-variant"
                  >
                    Không tìm thấy giao dịch phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                paginatedTxns.map((tx) => {
                  const isLocked = Boolean(
                    tx.isReconLocked || tx.statusKey === "locked",
                  );
                  const acctLabel = tx.accountName || tx.fromAccountName || "—";
                  const isPersonLent = !isPersonalDebtor(tx.debtor);
                  return (
                    <tr
                      key={tx.id}
                      onClick={() => onSelectTxn(tx)}
                      className="bg-light-surface hover:bg-light-surface-container-low cursor-pointer transition-colors"
                    >
                      <td className="py-gutter-sm px-gutter-md font-label text-label-sm text-light-on-surface-variant whitespace-nowrap tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          {isLocked && (
                            <Lock
                              className="w-3 h-3 text-on-locked-container shrink-0"
                              aria-label="Đã khóa sổ"
                            />
                          )}
                          <span>{tx.dateShort}</span>
                        </span>
                      </td>
                      <td className="py-gutter-sm px-gutter-md min-w-[220px]">
                        <div className="flex items-center gap-gutter-sm">
                          <EntityAvatar
                            src={tx.shopImageUrl || tx.categoryImageUrl}
                            alt={
                              tx.shop && tx.shop !== "—" ? tx.shop : tx.title
                            }
                            fallbackText={
                              tx.shop && tx.shop !== "—" ? tx.shop : tx.title
                            }
                            category={tx.category}
                            kind="shop"
                            size="xs"
                          />
                          <div className="min-w-0">
                            <p className="font-title text-title-sm text-light-on-surface truncate max-w-[280px]">
                              {tx.title}
                            </p>
                            <p className="font-label text-[11px] text-light-on-surface-variant truncate max-w-[280px]">
                              {tx.category}
                              {tx.note && tx.note !== tx.title
                                ? ` • ${tx.note}`
                                : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-gutter-sm px-gutter-md whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <EntityAvatar
                            src={tx.accountImageUrl || tx.fromAccountImageUrl}
                            alt={acctLabel}
                            kind="card"
                            size="xs"
                          />
                          <span className="font-label text-label-sm text-light-on-surface">
                            {acctLabel}
                          </span>
                        </div>
                      </td>
                      <td className="py-gutter-sm px-gutter-md whitespace-nowrap">
                        {isPersonLent ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-[11px]">
                            {tx.debtor}
                          </span>
                        ) : (
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            Cá nhân
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-gutter-sm px-gutter-md font-title text-title-sm text-right tabular-nums whitespace-nowrap ${
                          tx.amount > 0
                            ? "text-on-success-container"
                            : "text-light-on-surface"
                        }`}
                      >
                        {formatVnd(tx.amount, { signed: true })}
                      </td>
                      <td className="py-gutter-sm px-gutter-md whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-[11px] ${
                            isLocked
                              ? "bg-locked-container text-on-locked-container"
                              : tx.statusKey === "pending_batch" ||
                                  tx.statusKey === "waiting_refund"
                                ? "bg-warning-container text-on-warning-container"
                                : tx.statusKey === "lent"
                                  ? "bg-info-container text-on-info-container"
                                  : "bg-success-container text-on-success-container"
                          }`}
                        >
                          {isLocked && (
                            <Lock className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{tx.statusLabel}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div
          data-testid="overview-pagination-controls"
          className="flex flex-wrap items-center justify-between gap-gutter-sm pt-1"
        >
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            Hiển thị{" "}
            {filteredAllTxns.length > 0 ? `${startRowIdx}–${endRowIdx}` : "0"} /{" "}
            {filteredAllTxns.length} giao dịch
          </p>

          <div className="flex items-center gap-gutter-sm">
            <select
              data-testid="overview-page-size-select"
              aria-label="Số dòng mỗi trang"
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value) as 25 | 50 | 100);
                setCurrentPage(1);
              }}
              className="h-8 px-2.5 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/30"
            >
              <option value="25">25 dòng / trang</option>
              <option value="50">50 dòng / trang</option>
              <option value="100">100 dòng / trang</option>
            </select>

            {filteredAllTxns.length > pageSize && (
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="button"
                  data-testid="overview-pagination-prev"
                  aria-label="Trang trước"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="w-8 h-8 rounded border border-light-outline-variant bg-light-surface flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <span
                  data-testid="overview-pagination-indicator"
                  className="px-2.5 h-8 rounded border border-light-outline-variant bg-light-surface-container-low inline-flex items-center font-label text-label-sm text-light-on-surface tabular-nums"
                >
                  Trang {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  data-testid="overview-pagination-next"
                  aria-label="Trang sau"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="w-8 h-8 rounded border border-light-outline-variant bg-light-surface flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
