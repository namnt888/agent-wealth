import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  Filter,
  Info,
  Layers,
  Lock,
  Plane,
  Refrigerator,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  CashbackCategoryTier,
  CashbackMccRule,
  CashbackOverview,
  TransactionItem,
  YearlyCashbackSummary,
} from "../types/finance";
import { formatVnd } from "../utils/format";
import { EntityAvatar } from "./ui/EntityAvatar";
import { SelectDropdown } from "./ui/SelectDropdown";

type ExtendedTransaction = TransactionItem & {
  uncappedEstBack?: number;
  realEstCardBack?: number;
  isExcludedFromCashback?: boolean;
  isReconLocked?: boolean;
};

type SectionKey = "yearly" | "cap" | "categories" | "tiers" | "mcc";

const EXCLUDED_CATEGORIES = new Set([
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

function isExcludedFromCashbackTxn(tx: ExtendedTransaction): boolean {
  if (tx.isExcludedFromCashback) return true;
  if (tx.isTransfer || tx.amount > 0) return true;
  const cat = (tx.category || "").trim().toLowerCase();
  return EXCLUDED_CATEGORIES.has(cat);
}

function getTxnCashbackMetrics(tx: ExtendedTransaction) {
  const excluded = isExcludedFromCashbackTxn(tx);
  if (excluded) {
    return {
      excluded: true,
      uncapped: 0,
      realEst: 0,
      realAwarded: 0,
      shared: 0,
      profit: 0,
    };
  }
  const uncapped = Number(tx.uncappedEstBack ?? tx.estCardBack ?? 0);
  const realEst = Number(tx.realEstCardBack ?? tx.estCardBack ?? 0);
  const realAwarded = Number(tx.realCashbackEarned ?? 0);
  const shared = Math.abs(Number(tx.cashbackAmount ?? 0));
  const profit = realEst - shared;
  return { excluded: false, uncapped, realEst, realAwarded, shared, profit };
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

export interface CashbackRulesViewProps {
  cashback: CashbackOverview & {
    sharedCashback?: number;
    realCashback?: number;
  };
  transactions?: TransactionItem[];
  yearlyCashback?: YearlyCashbackSummary;
  allCycles?: Array<{ id: string; label: string }>;
  selectedScope?: string;
  onChangeScope?: (s: string) => void;
  onSelectTransaction?: (tx: TransactionItem) => void;
}

function CategoryIcon({ icon }: { icon: CashbackCategoryTier["icon"] }) {
  switch (icon) {
    case "shopping-bag":
      return <ShoppingBag className="w-4 h-4" aria-hidden="true" />;
    case "refrigerator":
      return <Refrigerator className="w-4 h-4" aria-hidden="true" />;
    case "plane":
      return <Plane className="w-4 h-4" aria-hidden="true" />;
    case "layers":
      return <Layers className="w-4 h-4" aria-hidden="true" />;
  }
}

function RuleIcon({
  icon,
  tone,
}: {
  icon: CashbackMccRule["icon"];
  tone: CashbackMccRule["tone"];
}) {
  const colorMap: Record<CashbackMccRule["tone"], string> = {
    success: "text-on-info-container",
    warning: "text-on-warning-container",
    locked: "text-on-locked-container",
  };
  const cls = `w-4 h-4 shrink-0 ${colorMap[tone]}`;
  switch (icon) {
    case "user-check":
      return <UserCheck className={cls} aria-hidden="true" />;
    case "rotate-ccw":
      return <RotateCcw className={cls} aria-hidden="true" />;
    case "lock":
      return <Lock className={cls} aria-hidden="true" />;
  }
}

function SectionToggleButton({
  sectionKey,
  isOpen,
  onToggle,
  label,
}: {
  sectionKey: SectionKey;
  isOpen: boolean;
  onToggle: (key: SectionKey) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      data-testid={`toggle-section-${sectionKey}`}
      aria-expanded={isOpen}
      aria-label={`${isOpen ? "Thu gọn" : "Mở rộng"} ${label}`}
      onClick={() => onToggle(sectionKey)}
      className="w-7 h-7 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface-variant flex items-center justify-center shrink-0 transition-colors"
    >
      {isOpen ? (
        <ChevronDown className="w-4 h-4" aria-hidden="true" />
      ) : (
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
      )}
    </button>
  );
}

export function CashbackRulesView({
  cashback,
  transactions = [],
  yearlyCashback,
  allCycles = [],
  selectedScope,
  onChangeScope,
  onSelectTransaction,
}: CashbackRulesViewProps) {
  const [onlyRealCashback, setOnlyRealCashback] = useState(false);
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>(
    {
      yearly: true,
      cap: true,
      categories: true,
      tiers: true,
      mcc: true,
    },
  );

  const activeSectionKeys = useMemo<SectionKey[]>(() => {
    const keys: SectionKey[] = ["yearly", "cap"];
    if (cashback.categories.length > 0) keys.push("categories");
    if (cashback.tiersTable.length > 0) keys.push("tiers");
    if (cashback.mccRules.length > 0) keys.push("mcc");
    return keys;
  }, [
    cashback.categories.length,
    cashback.tiersTable.length,
    cashback.mccRules.length,
  ]);

  const allExpanded = activeSectionKeys.every((k) => openSections[k]);

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAllSections = () => {
    const nextState = !allExpanded;
    setOpenSections({
      yearly: nextState,
      cap: nextState,
      categories: nextState,
      tiers: nextState,
      mcc: nextState,
    });
  };

  const toneStyles: Record<
    CashbackCategoryTier["tone"],
    { badge: string; text: string; bar: string }
  > = {
    batch: {
      badge: "bg-batch-container text-on-batch-container",
      text: "text-on-batch-container",
      bar: "bg-light-tertiary",
    },
    warning: {
      badge: "bg-warning-container text-on-warning-container",
      text: "text-on-warning-container",
      bar: "bg-warning",
    },
    info: {
      badge: "bg-info-container text-on-info-container",
      text: "text-on-info-container",
      bar: "bg-info",
    },
    success: {
      badge: "bg-success-container text-on-success-container",
      text: "text-on-success-container",
      bar: "bg-success",
    },
  };

  const sharedCashback = Number(cashback.sharedCashback ?? 0);
  const clampedPercent = Math.min(100, Math.max(0, cashback.percent));
  const currentTierRow = cashback.tiersTable.find((r) => r.isCurrent);
  const hasTierMilestones =
    cashback.eliteThreshold > 0 && cashback.tiersTable.length > 0;
  const milestone1Met = cashback.currentSpend >= 50_000_000;
  const milestone2Met = cashback.currentSpend >= 100_000_000;
  const milestone3Met = cashback.currentSpend >= cashback.eliteThreshold;

  const extendedTxns = transactions as ExtendedTransaction[];

  // Scope-filtered transactions (eligible spend excluding fees/interest)
  const { scopedTransactions, excludedCount } = useMemo(() => {
    const scope = (selectedScope || "").trim();
    let excluded = 0;
    const eligible: ExtendedTransaction[] = [];

    for (const tx of extendedTxns) {
      if (tx.isTransfer || tx.amount > 0) continue;
      if (
        scope &&
        scope !== "year" &&
        scope !== "all" &&
        tx.cycle &&
        tx.cycle !== scope
      ) {
        continue;
      }
      if (isExcludedFromCashbackTxn(tx)) {
        excluded += 1;
        continue;
      }
      if (onlyRealCashback && Number(tx.realCashbackEarned ?? 0) <= 0) {
        continue;
      }
      eligible.push(tx);
    }

    return { scopedTransactions: eligible, excludedCount: excluded };
  }, [extendedTxns, selectedScope, onlyRealCashback]);

  // Personal vs People Lent spend split (eligible spend in active scope)
  const spendSplit = useMemo(() => {
    const scope = (selectedScope || "").trim();
    let personalSpend = 0;
    let personalCount = 0;
    let peopleSpend = 0;
    let peopleCount = 0;

    for (const tx of extendedTxns) {
      if (tx.isTransfer || tx.amount > 0) continue;
      if (
        scope &&
        scope !== "year" &&
        scope !== "all" &&
        tx.cycle &&
        tx.cycle !== scope
      ) {
        continue;
      }
      if (isExcludedFromCashbackTxn(tx)) continue;

      const amt = Math.abs(Number(tx.originalAmount || tx.amount || 0));
      if (isPersonalDebtor(tx.debtor)) {
        personalSpend += amt;
        personalCount += 1;
      } else {
        peopleSpend += amt;
        peopleCount += 1;
      }
    }

    const total = personalSpend + peopleSpend;
    const personalPct =
      total > 0 ? Math.round((personalSpend / total) * 1000) / 10 : 0;
    const peoplePct = total > 0 ? Math.round((100 - personalPct) * 10) / 10 : 0;

    return {
      personalSpend,
      personalCount,
      peopleSpend,
      peopleCount,
      total,
      personalPct,
      peoplePct,
    };
  }, [extendedTxns, selectedScope]);

  // Compute yearly summary with explicit Uncapped Est vs Real Est vs Real Awarded vs Share vs Profit Est
  const resolvedYearly = useMemo(() => {
    const targetYear =
      yearlyCashback?.year || (cashback.cycle || "2026").slice(0, 4) || "2026";
    const eligibleTxns = extendedTxns.filter(
      (tx) => !isExcludedFromCashbackTxn(tx),
    );

    let uncappedTotal = 0;
    let realEstTotal = 0;
    let realAwardedTotal = 0;
    let sharedTotal = 0;
    let profitTotal = 0;

    for (const tx of eligibleTxns) {
      const m = getTxnCashbackMetrics(tx);
      uncappedTotal += m.uncapped;
      realEstTotal += m.realEst;
      realAwardedTotal += m.realAwarded;
      sharedTotal += m.shared;
      profitTotal += m.profit;
    }

    const hasTxnTotals = eligibleTxns.length > 0;
    const finalRealEst = hasTxnTotals
      ? realEstTotal
      : Number(yearlyCashback?.estTotal ?? cashback.earned ?? 0);
    const finalUncapped = hasTxnTotals
      ? uncappedTotal
      : Math.max(
          finalRealEst,
          Number(yearlyCashback?.estTotal ?? cashback.earned ?? 0),
        );
    const finalRealAwarded = hasTxnTotals
      ? realAwardedTotal
      : Number(yearlyCashback?.realTotal ?? cashback.realCashback ?? 0);
    const finalShared = hasTxnTotals
      ? sharedTotal
      : Number(yearlyCashback?.sharedTotal ?? sharedCashback);
    const finalProfit = hasTxnTotals ? profitTotal : finalRealEst - finalShared;

    return {
      year: targetYear,
      uncappedTotal: finalUncapped,
      realEstTotal: finalRealEst,
      realTotal: finalRealAwarded,
      sharedTotal: finalShared,
      profitTotal: finalProfit,
    };
  }, [
    yearlyCashback,
    cashback.cycle,
    cashback.earned,
    cashback.realCashback,
    sharedCashback,
    extendedTxns,
  ]);

  const breakdownTotals = useMemo(() => {
    return scopedTransactions.reduce(
      (acc, tx) => {
        const m = getTxnCashbackMetrics(tx);
        return {
          original: acc.original + Math.abs(Number(tx.originalAmount ?? 0)),
          uncapped: acc.uncapped + m.uncapped,
          realEst: acc.realEst + m.realEst,
          realAwarded: acc.realAwarded + m.realAwarded,
          shared: acc.shared + m.shared,
          profit: acc.profit + m.profit,
        };
      },
      {
        original: 0,
        uncapped: 0,
        realEst: 0,
        realAwarded: 0,
        shared: 0,
        profit: 0,
      },
    );
  }, [scopedTransactions]);

  const realCount = useMemo(
    () =>
      extendedTxns.filter(
        (tx) =>
          !isExcludedFromCashbackTxn(tx) &&
          Number(tx.realCashbackEarned ?? 0) > 0,
      ).length,
    [extendedTxns],
  );

  const capExcess = Math.max(
    0,
    breakdownTotals.uncapped - breakdownTotals.realEst,
  );

  return (
    <section className="flex flex-col gap-gutter-lg min-w-0">
      {/* Top Expand / Collapse All Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Phân tích Cashback &amp; Quy tắc thẻ (
            {cashback.cycleRange && cashback.cycleRange !== cashback.cycle
              ? `${cashback.cycleRange} • ${cashback.cycle}`
              : cashback.cycle}
            )
          </span>
          {excludedCount > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-[11px]">
              Đã loại trừ {excludedCount} phí/lãi
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="cb-toggle-all-sections"
          onClick={toggleAllSections}
          className="inline-flex items-center gap-1.5 h-8 px-gutter-md rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-sm text-light-on-surface transition-colors"
        >
          {allExpanded ? (
            <>
              <ChevronsUp
                className="w-3.5 h-3.5 text-light-on-surface-variant"
                aria-hidden="true"
              />
              <span>Thu gọn tất cả</span>
            </>
          ) : (
            <>
              <ChevronsDown
                className="w-3.5 h-3.5 text-light-on-surface-variant"
                aria-hidden="true"
              />
              <span>Mở rộng tất cả</span>
            </>
          )}
        </button>
      </div>

      {/* 1. Unified Yearly Cashback Summary + Breakdown Transaction Table */}
      <div
        data-testid="yearly-cashback-summary"
        className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <SectionToggleButton
              sectionKey="yearly"
              isOpen={openSections.yearly}
              onToggle={toggleSection}
              label={`Tổng Cashback Cả Năm ${resolvedYearly.year} & Đối chiếu giao dịch`}
            />
            <span className="w-7 h-7 rounded bg-batch-container text-on-batch-container flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-title text-title-md text-light-on-surface">
                Tổng Cashback Cả Năm {resolvedYearly.year} &amp; Đối chiếu giao
                dịch
              </h2>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                {scopedTransactions.length} giao dịch đủ điều kiện
                {onlyRealCashback ? " (chỉ Real Awarded > 0)" : ""}
                {excludedCount > 0
                  ? ` • Đã loại trừ ${excludedCount} phí/lãi`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            {allCycles.length > 0 &&
              onChangeScope &&
              (() => {
                const years = Array.from(
                  new Set(
                    allCycles
                      .map((c) => c.id.slice(0, 4))
                      .filter((y) => /^\d{4}$/.test(y)),
                  ),
                ).sort((a, b) => b.localeCompare(a));
                const activeYear =
                  selectedScope && /^\d{4}-\d{2}$/.test(selectedScope)
                    ? selectedScope.slice(0, 4)
                    : resolvedYearly.year || years[0] || "2026";
                const yearCycles = allCycles.filter((c) =>
                  c.id.startsWith(activeYear),
                );
                return (
                  <>
                    {years.length > 0 && (
                      <SelectDropdown
                        testId="cashback-year-select"
                        value={activeYear}
                        onChange={(newYear) => {
                          const firstInYear = allCycles.find((c) =>
                            c.id.startsWith(newYear),
                          );
                          if (firstInYear) onChangeScope(firstInYear.id);
                        }}
                        options={years.map((y) => ({
                          value: y,
                          label: `Năm ${y}`,
                        }))}
                        align="left"
                      />
                    )}
                    <SelectDropdown
                      testId="cashback-scope-select"
                      value={selectedScope || "year"}
                      onChange={onChangeScope}
                      searchable={true}
                      align="left"
                      options={[
                        { value: "year", label: `Cả năm ${activeYear}` },
                        ...(yearCycles.length > 0 ? yearCycles : allCycles).map(
                          (c) => ({
                            value: c.id,
                            label: c.label,
                          }),
                        ),
                      ]}
                    />
                  </>
                );
              })()}

            <button
              type="button"
              data-testid="cb-real-only-toggle"
              aria-pressed={onlyRealCashback}
              onClick={() => setOnlyRealCashback((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 h-8 px-gutter-sm rounded border font-label text-label-sm transition-colors ${
                onlyRealCashback
                  ? "bg-success-container text-on-success-container border-success/40"
                  : "bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container"
              }`}
            >
              {onlyRealCashback ? (
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Filter className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Chỉ Cashback thực nhận</span>
              <span className="tabular-nums opacity-80">({realCount})</span>
            </button>
          </div>
        </div>

        {openSections.yearly && (
          <div className="flex flex-col gap-gutter-md">
            {/* Compact 5-column Yearly Summary KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-gutter-sm">
              <div className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-0.5">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Uncapped Est (Không trần)
                </span>
                <span className="font-title text-title-sm text-on-warning-container tabular-nums">
                  {formatVnd(resolvedYearly.uncappedTotal, { signed: true })}
                </span>
              </div>

              <div className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-0.5">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Real Est (Theo trần ngày)
                </span>
                <span className="font-title text-title-sm text-on-batch-container tabular-nums">
                  {formatVnd(resolvedYearly.realEstTotal, { signed: true })}
                </span>
              </div>

              <div className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-0.5">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Real Awarded (Thực nhận)
                </span>
                <span className="font-title text-title-sm text-on-success-container tabular-nums">
                  {formatVnd(resolvedYearly.realTotal, { signed: true })}
                </span>
              </div>

              <div className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-0.5">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Share Back (Đã chia)
                </span>
                <span className="font-title text-title-sm text-on-info-container tabular-nums">
                  {resolvedYearly.sharedTotal > 0
                    ? formatVnd(-resolvedYearly.sharedTotal, { signed: true })
                    : "0"}
                </span>
              </div>

              <div className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-0.5 col-span-2 sm:col-span-1">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Profit Est (Real Est − Share)
                </span>
                <span
                  className={`font-title text-title-sm tabular-nums ${
                    resolvedYearly.profitTotal > 0
                      ? "text-on-success-container"
                      : resolvedYearly.profitTotal < 0
                        ? "text-light-error"
                        : "text-light-on-surface"
                  }`}
                >
                  {formatVnd(resolvedYearly.profitTotal, { signed: true })}
                </span>
              </div>
            </div>

            {/* Unified Cashback Breakdown Transaction Table */}
            <div className="overflow-x-auto border border-light-outline-variant rounded">
              <table
                data-testid="cashback-breakdown-table"
                className="w-full text-left border-collapse"
              >
                <thead>
                  <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <th className="py-2 px-gutter-sm font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
                      Ngày
                    </th>
                    <th className="py-2 px-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                      Giao dịch
                    </th>
                    <th className="py-2 px-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right whitespace-nowrap">
                      Gốc
                    </th>
                    <th className="py-2 px-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right whitespace-nowrap">
                      Rule %
                    </th>
                    <th className="py-2 px-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right whitespace-nowrap">
                      <span
                        className="inline-flex items-center justify-end gap-1 cursor-help"
                        title="Hoàn tiền tối đa theo rule thẻ nếu bỏ qua giới hạn trần kỳ (đã loại trừ phí/lãi)"
                      >
                        <span>Uncapped Est</span>
                        <Info
                          className="w-3.5 h-3.5 text-light-on-surface-variant"
                          aria-hidden="true"
                        />
                      </span>
                    </th>
                    <th className="py-2 px-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right whitespace-nowrap">
                      <span
                        className="inline-flex items-center justify-end gap-1 cursor-help"
                        title="Hoàn tiền thực tế theo trần tích lũy từng ngày trong kỳ sao kê"
                      >
                        <span>Real Est</span>
                        <Info
                          className="w-3.5 h-3.5 text-light-on-surface-variant"
                          aria-hidden="true"
                        />
                      </span>
                    </th>
                    <th className="py-2 px-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right whitespace-nowrap">
                      Real Awarded
                    </th>
                    <th className="py-2 px-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right whitespace-nowrap">
                      Share Back
                    </th>
                    <th className="py-2 px-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right whitespace-nowrap">
                      Profit Est
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {scopedTransactions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-gutter-lg px-gutter-md text-center font-body text-body-sm text-light-on-surface-variant"
                      >
                        {onlyRealCashback
                          ? "Chưa có giao dịch nào ghi nhận Real Awarded (> 0) trong phạm vi này."
                          : "Chưa có giao dịch chi tiêu đủ điều kiện nào trong phạm vi này."}
                      </td>
                    </tr>
                  ) : (
                    scopedTransactions.map((tx) => {
                      const m = getTxnCashbackMetrics(tx);
                      const hitCap = m.uncapped > m.realEst;
                      return (
                        <tr
                          key={tx.id}
                          onClick={() => onSelectTransaction?.(tx)}
                          className={`bg-light-surface transition-colors ${
                            onSelectTransaction
                              ? "hover:bg-light-surface-container-low cursor-pointer"
                              : ""
                          }`}
                        >
                          <td className="py-1.5 px-gutter-sm font-label text-label-sm text-light-on-surface-variant whitespace-nowrap tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              {(tx.isReconLocked ||
                                tx.statusKey === "locked") && (
                                <Lock
                                  className="w-3 h-3 text-on-locked-container shrink-0"
                                  aria-label="Đã khóa sổ"
                                />
                              )}
                              <span>{tx.dateShort}</span>
                            </span>
                          </td>
                          <td className="py-1.5 px-gutter-sm min-w-[200px]">
                            <div className="flex items-center gap-gutter-sm">
                              <EntityAvatar
                                src={tx.shopImageUrl || tx.categoryImageUrl}
                                alt={
                                  tx.shop && tx.shop !== "—"
                                    ? tx.shop
                                    : tx.title
                                }
                                fallbackText={
                                  tx.shop && tx.shop !== "—"
                                    ? tx.shop
                                    : tx.title
                                }
                                category={tx.category}
                                kind="shop"
                                size="xs"
                              />
                              <div className="min-w-0">
                                <p className="font-title text-title-sm text-light-on-surface truncate max-w-[240px]">
                                  {tx.title}
                                </p>
                                <div className="flex items-center gap-1.5 text-[11px] text-light-on-surface-variant">
                                  <span className="font-mono">
                                    {tx.id.slice(0, 8)}
                                  </span>
                                  {!isPersonalDebtor(tx.debtor) && (
                                    <span className="px-1.5 py-0.5 rounded bg-info-container text-on-info-container font-label">
                                      {tx.debtor} ({tx.backRate})
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-1.5 px-gutter-sm font-label text-label-md text-right text-light-on-surface tabular-nums whitespace-nowrap">
                            {formatVnd(tx.originalAmount)}
                          </td>
                          <td className="py-1.5 px-gutter-sm font-label text-label-sm text-right text-light-on-surface-variant tabular-nums whitespace-nowrap">
                            {tx.cardRuleRateLabel || "0%"}
                          </td>
                          <td className="py-1.5 px-gutter-sm font-label text-label-md text-right text-on-warning-container tabular-nums whitespace-nowrap">
                            {m.uncapped > 0 ? (
                              <span
                                className={
                                  hitCap ? "line-through opacity-75" : ""
                                }
                              >
                                {formatVnd(m.uncapped, { signed: true })}
                              </span>
                            ) : (
                              "0"
                            )}
                          </td>
                          <td className="py-1.5 px-gutter-sm font-label text-label-md text-right text-on-batch-container tabular-nums whitespace-nowrap">
                            <div className="inline-flex flex-col items-end">
                              <span>
                                {m.realEst > 0
                                  ? formatVnd(m.realEst, { signed: true })
                                  : "0"}
                              </span>
                              {hitCap && (
                                <span className="text-[10px] px-1 py-0.2 rounded bg-warning-container text-on-warning-container">
                                  Chạm trần
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-1.5 px-gutter-sm font-label text-label-md text-right text-on-success-container tabular-nums whitespace-nowrap">
                            {m.realAwarded > 0
                              ? formatVnd(m.realAwarded, { signed: true })
                              : "—"}
                          </td>
                          <td className="py-1.5 px-gutter-sm font-label text-label-md text-right text-on-info-container tabular-nums whitespace-nowrap">
                            {m.shared > 0
                              ? formatVnd(-m.shared, { signed: true })
                              : "0"}
                          </td>
                          <td
                            className={`py-1.5 px-gutter-sm font-title text-title-sm text-right tabular-nums whitespace-nowrap ${
                              m.profit > 0
                                ? "text-on-success-container"
                                : m.profit < 0
                                  ? "text-light-error"
                                  : "text-light-on-surface-variant"
                            }`}
                          >
                            {formatVnd(m.profit, { signed: true })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {scopedTransactions.length > 0 && (
                  <tfoot>
                    <tr className="bg-light-surface-container-low border-t border-light-outline-variant font-title">
                      <td
                        colSpan={2}
                        className="py-2 px-gutter-sm text-label-md text-light-on-surface"
                      >
                        Tổng cộng ({scopedTransactions.length} giao dịch)
                      </td>
                      <td className="py-2 px-gutter-sm text-label-md text-right text-light-on-surface tabular-nums whitespace-nowrap">
                        {formatVnd(breakdownTotals.original)}
                      </td>
                      <td className="py-2 px-gutter-sm text-label-sm text-right text-light-on-surface-variant">
                        —
                      </td>
                      <td className="py-2 px-gutter-sm text-label-md text-right text-on-warning-container tabular-nums whitespace-nowrap">
                        {formatVnd(breakdownTotals.uncapped, { signed: true })}
                      </td>
                      <td className="py-2 px-gutter-sm text-label-md text-right text-on-batch-container tabular-nums whitespace-nowrap">
                        {formatVnd(breakdownTotals.realEst, { signed: true })}
                      </td>
                      <td className="py-2 px-gutter-sm text-label-md text-right text-on-success-container tabular-nums whitespace-nowrap">
                        {breakdownTotals.realAwarded > 0
                          ? formatVnd(breakdownTotals.realAwarded, {
                              signed: true,
                            })
                          : "—"}
                      </td>
                      <td className="py-2 px-gutter-sm text-label-md text-right text-on-info-container tabular-nums whitespace-nowrap">
                        {breakdownTotals.shared > 0
                          ? formatVnd(-breakdownTotals.shared, { signed: true })
                          : "0"}
                      </td>
                      <td
                        className={`py-2 px-gutter-sm text-title-sm text-right tabular-nums whitespace-nowrap ${
                          breakdownTotals.profit > 0
                            ? "text-on-success-container"
                            : breakdownTotals.profit < 0
                              ? "text-light-error"
                              : "text-light-on-surface"
                        }`}
                      >
                        {formatVnd(breakdownTotals.profit, { signed: true })}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 2. Monthly Cap & Spend Split Card */}
      <div
        data-testid="cashback-cap-progress"
        className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex items-start gap-gutter-sm">
            <SectionToggleButton
              sectionKey="cap"
              isOpen={openSections.cap}
              onToggle={toggleSection}
              label="Hạn mức Cashback và Tỷ lệ chi tiêu"
            />
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface">
                Hạn mức Cashback kỳ {cashback.cycle}
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {cashback.tierLabel} • Chu kỳ {cashback.cycleRange}
                {cashback.cap > 0
                  ? ` • Trần tối đa ${formatVnd(cashback.cap)}`
                  : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            {capExcess > 0 && (
              <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums">
                Vượt trần: +{formatVnd(capExcess)}
              </span>
            )}
            <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-batch-container text-on-batch-container">
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-label text-label-md tabular-nums">
                {cashback.cap > 0
                  ? `Đã đạt ${clampedPercent}% trần`
                  : "Theo kỳ sao kê"}
              </span>
            </span>
          </div>
        </div>

        {openSections.cap && (
          <>
            {/* Overall Cap Progress Bar */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-lg text-light-on-surface">
                  Tổng hoàn tiền đã ghi nhận (Real Est)
                </span>
                <span className="font-title text-title-sm text-light-on-surface tabular-nums">
                  {formatVnd(cashback.earned)}
                  {cashback.cap > 0 ? ` / ${formatVnd(cashback.cap)}` : ""}
                </span>
              </div>
              <div
                className="w-full h-3 rounded-full bg-light-surface-container overflow-hidden"
                role="progressbar"
                aria-valuenow={clampedPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Tiến độ trần Cashback"
              >
                <div
                  className="h-full rounded-full bg-light-tertiary transition-all duration-surface-enter"
                  style={{ width: `${clampedPercent}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                  Còn lại có thể nhận: {formatVnd(cashback.remaining)}
                </span>
                <span className="font-label text-label-sm text-on-success-container tabular-nums">
                  {sharedCashback > 0
                    ? `CB Share đã chia: ${formatVnd(sharedCashback)} • Giữ lại: ${formatVnd(cashback.earned - sharedCashback)}`
                    : cashback.eliteThreshold > 0 &&
                        cashback.currentSpend >= cashback.eliteThreshold
                      ? `Đã đạt mốc chi tiêu (${formatVnd(cashback.eliteThreshold)})`
                      : `Tổng chi tiêu kỳ này: ${formatVnd(cashback.currentSpend)}`}
                </span>
              </div>
            </div>

            {/* Horizontal Stacked Bar Chart: Personal (Tôi) vs People Lent */}
            <div
              data-testid="cashback-spend-split"
              className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                <div className="flex items-center gap-gutter-xs">
                  <Users
                    className="w-4 h-4 text-light-primary"
                    aria-hidden="true"
                  />
                  <span className="font-title text-title-sm text-light-on-surface">
                    Tỷ trọng Chi tiêu: Cá nhân (Tôi) vs Quẹt hộ (People)
                  </span>
                </div>
                <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                  Tổng chi đủ điều kiện:{" "}
                  {formatVnd(spendSplit.total, { suffix: true })}
                </span>
              </div>

              {spendSplit.total > 0 ? (
                <>
                  <div
                    className="w-full h-6 rounded-full bg-light-surface-container overflow-hidden flex"
                    role="img"
                    aria-label={`Cá nhân ${spendSplit.personalPct}%, Quẹt hộ ${spendSplit.peoplePct}%`}
                  >
                    {spendSplit.personalPct > 0 && (
                      <div
                        className="h-full bg-light-primary text-light-on-primary flex items-center justify-center text-[11px] font-label font-semibold transition-all duration-surface-enter overflow-hidden whitespace-nowrap px-1"
                        style={{ width: `${spendSplit.personalPct}%` }}
                        title={`Cá nhân (Tôi): ${formatVnd(spendSplit.personalSpend, { suffix: true })} (${spendSplit.personalPct}%)`}
                      >
                        {spendSplit.personalPct >= 14
                          ? `${spendSplit.personalPct}%`
                          : ""}
                      </div>
                    )}
                    {spendSplit.peoplePct > 0 && (
                      <div
                        className="h-full bg-info text-light-on-primary flex items-center justify-center text-[11px] font-label font-semibold transition-all duration-surface-enter overflow-hidden whitespace-nowrap px-1"
                        style={{ width: `${spendSplit.peoplePct}%` }}
                        title={`Quẹt hộ (People): ${formatVnd(spendSplit.peopleSpend, { suffix: true })} (${spendSplit.peoplePct}%)`}
                      >
                        {spendSplit.peoplePct >= 14
                          ? `${spendSplit.peoplePct}%`
                          : ""}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-1">
                    <div className="flex items-center justify-between gap-gutter-sm px-gutter-sm py-1.5 rounded bg-light-surface border border-light-outline-variant">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full bg-light-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="font-label text-label-md text-light-on-surface truncate">
                            Chi tiêu Cá nhân (Tôi)
                          </p>
                          <p className="font-label text-[11px] text-light-on-surface-variant tabular-nums">
                            {spendSplit.personalCount} giao dịch
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-title text-title-sm text-light-on-surface tabular-nums">
                          {formatVnd(spendSplit.personalSpend, {
                            suffix: true,
                          })}
                        </p>
                        <p className="font-label text-[11px] text-light-primary tabular-nums font-semibold">
                          {spendSplit.personalPct}%
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-gutter-sm px-gutter-sm py-1.5 rounded bg-light-surface border border-light-outline-variant">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full bg-info shrink-0" />
                        <div className="min-w-0">
                          <p className="font-label text-label-md text-light-on-surface truncate">
                            Chi tiêu Quẹt hộ (People)
                          </p>
                          <p className="font-label text-[11px] text-light-on-surface-variant tabular-nums">
                            {spendSplit.peopleCount} giao dịch
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-title text-title-sm text-light-on-surface tabular-nums">
                          {formatVnd(spendSplit.peopleSpend, { suffix: true })}
                        </p>
                        <p className="font-label text-[11px] text-on-info-container tabular-nums font-semibold">
                          {spendSplit.peoplePct}%
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Chưa có giao dịch chi tiêu đủ điều kiện trong phạm vi đã chọn.
                </p>
              )}
            </div>

            {/* Spend Tier Milestone / Dynamic Spend Summary */}
            {hasTierMilestones ? (
              <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-md text-light-on-surface">
                    Tiến độ chi tiêu theo hạng ({cashback.tierLabel})
                  </span>
                  <span className="font-label text-label-md text-light-on-surface tabular-nums">
                    {formatVnd(cashback.currentSpend)} /{" "}
                    {formatVnd(cashback.eliteThreshold)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-gutter-xs">
                  <div className="flex flex-col gap-gutter-xs">
                    <div
                      className={`h-2 rounded-full ${milestone1Met ? "bg-success" : "bg-light-surface-container"}`}
                    />
                    <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                      Mốc 1: 50M
                    </span>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <div
                      className={`h-2 rounded-full ${milestone2Met ? "bg-success" : "bg-light-surface-container"}`}
                    />
                    <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                      Mốc 2: 100M
                    </span>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <div
                      className={`h-2 rounded-full ${milestone3Met ? "bg-light-tertiary" : "bg-light-surface-container"}`}
                    />
                    <span className="font-label text-label-sm text-on-batch-container tabular-nums">
                      Mốc tối đa: {formatVnd(cashback.eliteThreshold)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant">
                <div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Chi tiêu kỳ
                  </p>
                  <p className="font-title text-title-sm text-light-on-surface tabular-nums">
                    {formatVnd(cashback.currentSpend)}
                  </p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Hoàn dự kiến
                  </p>
                  <p className="font-title text-title-sm text-on-success-container tabular-nums">
                    {formatVnd(cashback.earned, { signed: true })}
                  </p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Trần / kỳ
                  </p>
                  <p className="font-title text-title-sm text-light-on-surface tabular-nums">
                    {cashback.cap > 0 ? formatVnd(cashback.cap) : "—"}
                  </p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Còn lại
                  </p>
                  <p className="font-title text-title-sm text-light-on-surface tabular-nums">
                    {formatVnd(cashback.remaining)}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Category Tier Progress Cards */}
      {cashback.categories.length > 0 && (
        <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <SectionToggleButton
                sectionKey="categories"
                isOpen={openSections.categories}
                onToggle={toggleSection}
                label="Chi tiết hoàn tiền theo nhóm"
              />
              <h3 className="font-title text-title-md text-light-on-surface">
                Chi tiết hoàn tiền theo nhóm
              </h3>
            </div>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {cashback.categories.length} hạng mục
            </span>
          </div>

          {openSections.categories && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              {cashback.categories.map((cat) => {
                const styles = toneStyles[cat.tone];
                const pct = Math.min(100, Math.max(0, cat.percent));
                return (
                  <div
                    key={cat.id}
                    className="border border-light-outline-variant rounded p-gutter-lg bg-light-surface-container-low flex flex-col gap-gutter-sm"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm">
                        <span
                          className={`w-8 h-8 rounded flex items-center justify-center shrink-0 ${styles.badge}`}
                        >
                          <CategoryIcon icon={cat.icon} />
                        </span>
                        <div>
                          <p className="font-title text-title-sm text-light-on-surface">
                            {cat.name}
                          </p>
                          <p className="font-label text-label-sm text-light-on-surface-variant">
                            {cat.mcc}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-title text-title-md tabular-nums ${styles.text}`}
                      >
                        {cat.rateLabel}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                      <div
                        className={`h-full rounded-full ${styles.bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                        {formatVnd(cat.earned)} / {formatVnd(cat.cap)}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface tabular-nums">
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. 4-Tier Comparison Table */}
      {cashback.tiersTable.length > 0 && (
        <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <SectionToggleButton
                sectionKey="tiers"
                isOpen={openSections.tiers}
                onToggle={toggleSection}
                label="So sánh hạng mức hoàn tiền"
              />
              <h3 className="font-title text-title-md text-light-on-surface">
                So sánh hạng mức hoàn tiền ({cashback.tierLabel})
              </h3>
            </div>
            <span className="font-label text-label-sm text-on-batch-container bg-batch-container px-gutter-sm py-gutter-xs rounded-full">
              {currentTierRow
                ? `Đang ở ${currentTierRow.tierName}`
                : cashback.tierLabel}
            </span>
          </div>

          {openSections.tiers && (
            <div className="overflow-x-auto border border-light-outline-variant rounded">
              <table
                data-testid="cashback-tiers-table"
                className="w-full text-left border-collapse"
              >
                <thead>
                  <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <th className="py-gutter-sm px-gutter-md font-label text-label-md text-light-on-surface-variant">
                      Hạng thẻ
                    </th>
                    <th className="py-gutter-sm px-gutter-md font-label text-label-md text-light-on-surface-variant">
                      Chi tiêu tối thiểu
                    </th>
                    <th className="py-gutter-sm px-gutter-md font-label text-label-md text-light-on-surface-variant text-right">
                      Online
                    </th>
                    <th className="py-gutter-sm px-gutter-md font-label text-label-md text-light-on-surface-variant text-right">
                      Siêu thị
                    </th>
                    <th className="py-gutter-sm px-gutter-md font-label text-label-md text-light-on-surface-variant text-right">
                      Du lịch
                    </th>
                    <th className="py-gutter-sm px-gutter-md font-label text-label-md text-light-on-surface-variant text-right">
                      Trần / kỳ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {cashback.tiersTable.map((row) => (
                    <tr
                      key={row.tierName}
                      className={
                        row.isCurrent
                          ? "bg-batch-container/40"
                          : "bg-light-surface"
                      }
                    >
                      <td className="py-gutter-sm px-gutter-md font-title text-title-sm text-light-on-surface">
                        {row.tierName}
                      </td>
                      <td className="py-gutter-sm px-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {row.minSpendLabel}
                      </td>
                      <td className="py-gutter-sm px-gutter-md font-label text-label-md text-right text-light-on-surface tabular-nums">
                        {row.onlineRate}
                      </td>
                      <td className="py-gutter-sm px-gutter-md font-label text-label-md text-right text-light-on-surface tabular-nums">
                        {row.supermarketRate}
                      </td>
                      <td className="py-gutter-sm px-gutter-md font-label text-label-md text-right text-light-on-surface tabular-nums">
                        {row.travelRate}
                      </td>
                      <td className="py-gutter-sm px-gutter-md font-title text-title-sm text-right text-light-on-surface tabular-nums">
                        {formatVnd(row.monthlyCap)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 4. Active Cashback & MCC Rules */}
      {cashback.mccRules.length > 0 && (
        <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <SectionToggleButton
                sectionKey="mcc"
                isOpen={openSections.mcc}
                onToggle={toggleSection}
                label="Quy tắc tự động và Danh sách MCC loại trừ"
              />
              <h3 className="font-title text-title-md text-light-on-surface">
                Quy tắc tự động &amp; Danh sách MCC loại trừ
              </h3>
            </div>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {cashback.mccRules.length} quy tắc
            </span>
          </div>

          {openSections.mcc && (
            <div
              data-testid="cashback-mcc-list"
              className="divide-y divide-light-outline-variant"
            >
              {cashback.mccRules.map((rule) => (
                <div
                  key={rule.id}
                  className="py-gutter-md first:pt-0 last:pb-0 flex items-center justify-between gap-gutter-md"
                >
                  <div className="flex items-center gap-gutter-md">
                    <RuleIcon icon={rule.icon} tone={rule.tone} />
                    <div>
                      <p className="font-title text-title-sm text-light-on-surface">
                        {rule.title}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {rule.description}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {rule.mccCodes.map((code) => (
                          <code
                            key={code}
                            className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant"
                          >
                            MCC {code}
                          </code>
                        ))}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full shrink-0 ${
                      rule.tone === "locked"
                        ? "bg-locked-container text-on-locked-container"
                        : "bg-success-container text-on-success-container"
                    }`}
                  >
                    {rule.badge}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
