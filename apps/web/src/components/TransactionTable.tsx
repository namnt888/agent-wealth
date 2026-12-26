import {
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FileSearch,
  Filter,
  Info,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  PersonDebtSummary,
  TabKey,
  TransactionItem,
} from "../types/finance";
import { formatVnd } from "../utils/format";
import type { TimeScope } from "./CardHeader";
import { StatusPill } from "./Icons";
import { EntityAvatar } from "./ui/EntityAvatar";
import { SelectDropdown } from "./ui/SelectDropdown";
import { SmartDateRangePicker } from "./ui/SmartDateRangePicker";

type SortOption = "newest" | "oldest" | "amount_desc" | "amount_asc";
type PageSizeOption = 25 | 50 | 100;

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "newest", label: "Mới nhất" },
  { value: "oldest", label: "Cũ nhất" },
  { value: "amount_desc", label: "Số tiền giảm dần" },
  { value: "amount_asc", label: "Số tiền tăng dần" },
];

const PAGE_SIZE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "25", label: "25 dòng / trang" },
  { value: "50", label: "50 dòng / trang" },
  { value: "100", label: "100 dòng / trang" },
];

interface TransactionTableProps {
  transactions: TransactionItem[];
  totalUnfilteredCount: number;
  selectedId: string | null;
  onSelectTransaction: (tx: TransactionItem) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isDetailVisible: boolean;
  onToggleDetail: () => void;
  people: Record<string, PersonDebtSummary>;
  onOpenPersonModal: (personKey: string) => void;
  onOpenTargetModal: (tx: TransactionItem) => void;
  onSelectPerson?: (personName: string) => void;
  onSelectAccountByName?: (accountName: string) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
  entityKind?: "card" | "bank" | "person";
  activeTab?: TabKey;
  hasDateFilter?: boolean;
  hasStatusFilter?: boolean;
  hasTabFilter?: boolean;
  // Time Scope & Cycle controls moved into Filter Bar
  cycle?: string;
  availableCycles?: Array<{ id: string; label: string; range: string }>;
  onChangeCycle?: (cycle: string) => void;
  timeScope?: TimeScope;
  onChangeTimeScope?: (scope: TimeScope) => void;
  singleDate?: string;
  onChangeSingleDate?: (date: string) => void;
  rangeStart?: string;
  onChangeRangeStart?: (date: string) => void;
  rangeEnd?: string;
  onChangeRangeEnd?: (date: string) => void;
}

function cleanPersonName(raw: string | undefined): string {
  return (raw ?? "").replace(/^@+/, "").trim();
}

function isNamedPerson(debtor: string | undefined): boolean {
  const norm = cleanPersonName(debtor).toLowerCase();
  return (
    norm.length > 0 &&
    norm !== "bản thân" &&
    norm !== "cá nhân" &&
    norm !== "self" &&
    norm !== "-" &&
    norm !== "—"
  );
}

function getTxnCashbackMetrics(tx: TransactionItem) {
  const estCardBack =
    typeof tx.realEstCardBack === "number"
      ? tx.realEstCardBack
      : typeof tx.estCardBack === "number"
        ? tx.estCardBack
        : typeof tx.realCashbackEarned === "number" && tx.realCashbackEarned > 0
          ? tx.realCashbackEarned
          : Math.max(
              0,
              Math.abs(tx.cashbackAmount || 0) + (tx.profitAmount || 0),
            );
  const sharedBack = Math.abs(tx.cashbackAmount || 0);
  const profitEst =
    typeof tx.profitAmount === "number"
      ? tx.profitAmount
      : estCardBack - sharedBack;
  const ruleLabel =
    tx.cardRuleRateLabel ||
    (estCardBack > 0 && tx.originalAmount > 0
      ? `${Math.round((estCardBack / tx.originalAmount) * 100)}%`
      : "0%");
  return { estCardBack, sharedBack, profitEst, ruleLabel };
}

export function TransactionTable({
  transactions,
  totalUnfilteredCount,
  selectedId,
  onSelectTransaction,
  searchQuery,
  onSearchChange,
  isDetailVisible,
  onToggleDetail,
  people,
  onOpenPersonModal,
  onOpenTargetModal,
  onSelectPerson,
  onSelectAccountByName,
  onResetFilters,
  hasActiveFilters,
  entityKind = "card",
  activeTab = "all",
  hasDateFilter = false,
  hasStatusFilter = false,
  hasTabFilter = false,
  cycle = "",
  availableCycles = [],
  onChangeCycle,
  timeScope = "cycle",
  onChangeTimeScope,
  singleDate = "",
  onChangeSingleDate,
  rangeStart = "",
  onChangeRangeStart,
  rangeEnd = "",
  onChangeRangeEnd,
}: TransactionTableProps) {
  const isPersonView = entityKind === "person";
  const distinctPersonMembers = useMemo(() => {
    if (!isPersonView) return [] as string[];
    return Array.from(
      new Set(
        transactions
          .map((t) => cleanPersonName(t.debtor))
          .filter((name) => isNamedPerson(name)),
      ),
    );
  }, [isPersonView, transactions]);
  const isSharedPersonGroup = isPersonView && distinctPersonMembers.length > 1;
  const primaryGroupMember = distinctPersonMembers[0] || "";
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [shopFilter, setShopFilter] = useState<string>("all");
  const [personFilter, setPersonFilter] = useState<string>("all");
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [copiedBulk, setCopiedBulk] = useState(false);
  const [hoveredCbId, setHoveredCbId] = useState<string | null>(null);
  const [hoveredBulkEstInfo, setHoveredBulkEstInfo] = useState(false);
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const moreFiltersRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 360);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!moreFiltersOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        moreFiltersRef.current &&
        !moreFiltersRef.current.contains(event.target as Node)
      ) {
        setMoreFiltersOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoreFiltersOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [moreFiltersOpen]);

  const cycleYear = cycle.slice(0, 4) || "2026";
  const timeScopeOptions = useMemo(
    () => [
      { value: "cycle", label: "Theo kỳ" },
      { value: "year", label: `Cả năm ${cycleYear}` },
      { value: "range", label: "Chọn ngày / Khoảng" },
    ],
    [cycleYear],
  );

  const availableYears = useMemo(() => {
    const yrs = Array.from(
      new Set(
        availableCycles
          .map((c) => c.id.slice(0, 4))
          .filter((y) => /^\d{4}$/.test(y)),
      ),
    ).sort((a, b) => b.localeCompare(a));
    if (yrs.length === 0 && cycleYear) yrs.push(cycleYear);
    return yrs;
  }, [availableCycles, cycleYear]);

  const yearOptions = useMemo(
    () => availableYears.map((y) => ({ value: y, label: `Năm ${y}` })),
    [availableYears],
  );

  const cycleOptions = useMemo(() => {
    const inYear = availableCycles.filter((c) => c.id.startsWith(cycleYear));
    const list = inYear.length > 0 ? inYear : availableCycles;
    return list.map((c) => ({ value: c.id, label: c.label }));
  }, [availableCycles, cycleYear]);

  const filterOptions = useMemo(() => {
    const categories = Array.from(
      new Set(transactions.map((t) => t.category).filter(Boolean)),
    );
    const shopImgMap = new Map<string, string | null>();
    for (const t of transactions) {
      if (t.shop && !shopImgMap.has(t.shop)) {
        shopImgMap.set(t.shop, t.shopImageUrl ?? null);
      }
    }
    const shops = Array.from(shopImgMap.keys());
    const personImgMap = new Map<string, string | null>();
    for (const t of transactions) {
      const pName = cleanPersonName(t.debtor);
      if (pName && !personImgMap.has(pName)) {
        personImgMap.set(pName, t.personImageUrl ?? null);
      }
    }
    const persons = Array.from(personImgMap.keys());
    const acctImgMap = new Map<string, string | null>();
    for (const t of transactions) {
      const acctName = (t.accountName || t.fromAccountName || "").trim();
      if (acctName && !acctImgMap.has(acctName)) {
        acctImgMap.set(acctName, t.accountImageUrl ?? null);
      }
    }
    const accounts = Array.from(acctImgMap.keys());
    return {
      categories: [
        { value: "all", label: "Tất cả danh mục" },
        ...categories.map((c) => ({ value: c, label: c })),
      ],
      shops: [
        { value: "all", label: "Tất cả cửa hàng" },
        ...shops.map((s) => ({
          value: s,
          label: s,
          imageUrl: shopImgMap.get(s) ?? null,
        })),
      ],
      persons: [
        { value: "all", label: "Tất cả mọi người" },
        ...persons.map((p) => ({
          value: p,
          label: p,
          imageUrl: personImgMap.get(p) ?? null,
        })),
      ],
      accounts: [
        { value: "all", label: "Tất cả ngân hàng / thẻ" },
        ...accounts.map((a) => ({
          value: a,
          label: a,
          imageUrl: acctImgMap.get(a) ?? null,
        })),
      ],
    };
  }, [transactions]);

  const activeExtraFilterCount =
    (categoryFilter !== "all" ? 1 : 0) +
    (shopFilter !== "all" ? 1 : 0) +
    (personFilter !== "all" ? 1 : 0) +
    (accountFilter !== "all" ? 1 : 0);

  const sortedTransactions = useMemo(() => {
    const filtered = transactions.filter((tx) => {
      if (categoryFilter !== "all" && tx.category !== categoryFilter)
        return false;
      if (shopFilter !== "all" && tx.shop !== shopFilter) return false;
      if (personFilter !== "all" && cleanPersonName(tx.debtor) !== personFilter)
        return false;
      if (accountFilter !== "all") {
        const acct = (tx.accountName || tx.fromAccountName || "").trim();
        if (acct !== accountFilter) return false;
      }
      return true;
    });

    const copy = [...filtered];
    if (sortBy === "oldest") {
      copy.reverse();
    } else if (sortBy === "amount_desc") {
      copy.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
    } else if (sortBy === "amount_asc") {
      copy.sort((a, b) => Math.abs(a.amount) - Math.abs(b.amount));
    }
    return copy;
  }, [
    transactions,
    categoryFilter,
    shopFilter,
    personFilter,
    accountFilter,
    sortBy,
  ]);

  // Keep only selected IDs that still exist in sortedTransactions
  const visibleSelectedTxns = useMemo(
    () => sortedTransactions.filter((tx) => selectedIds.has(tx.id)),
    [sortedTransactions, selectedIds],
  );

  // Auto-disable "Chỉ xem đã chọn" if selection becomes empty
  useEffect(() => {
    if (showSelectedOnly && visibleSelectedTxns.length === 0) {
      setShowSelectedOnly(false);
    }
  }, [showSelectedOnly, visibleSelectedTxns.length]);

  const displayedTransactions = useMemo(() => {
    if (showSelectedOnly && visibleSelectedTxns.length > 0) {
      return visibleSelectedTxns;
    }
    return sortedTransactions;
  }, [sortedTransactions, showSelectedOnly, visibleSelectedTxns]);

  const totalPages = Math.max(
    1,
    Math.ceil(displayedTransactions.length / pageSize),
  );
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    categoryFilter,
    shopFilter,
    personFilter,
    accountFilter,
    sortBy,
    showSelectedOnly,
    pageSize,
    timeScope,
    cycle,
    singleDate,
    rangeStart,
    rangeEnd,
  ]);

  const paginatedTransactions = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return displayedTransactions.slice(start, start + pageSize);
  }, [displayedTransactions, safePage, pageSize]);

  const selectedTotals = useMemo(() => {
    return visibleSelectedTxns.reduce(
      (acc, tx) => {
        const isRepaymentOrIncome = tx.amount > 0;
        const estCardBack = tx.realEstCardBack ?? tx.estCardBack ?? 0;
        const sharedBack = Math.abs(tx.cashbackAmount || 0);
        const profitEst =
          typeof tx.profitAmount === "number"
            ? tx.profitAmount
            : estCardBack - sharedBack;
        if (!isRepaymentOrIncome) {
          acc.original += Math.abs(tx.originalAmount || tx.amount);
          acc.finalPrice += Math.abs(tx.finalPrice || 0);
        }
        acc.estBack += estCardBack;
        acc.sharedBack += sharedBack;
        acc.profitEst += profitEst;
        return acc;
      },
      { original: 0, estBack: 0, sharedBack: 0, profitEst: 0, finalPrice: 0 },
    );
  }, [visibleSelectedTxns]);

  const allVisibleSelected =
    sortedTransactions.length > 0 &&
    visibleSelectedTxns.length === sortedTransactions.length;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
      setShowSelectedOnly(false);
    } else {
      setSelectedIds(new Set(sortedTransactions.map((t) => t.id)));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleCopyRowId = (id: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(id).catch(() => {});
    }
    setCopiedId(id);
    window.setTimeout(
      () => setCopiedId((prev) => (prev === id ? null : prev)),
      900,
    );
  };

  const handleCopySelectedUuids = () => {
    const ids = visibleSelectedTxns.map((t) => t.id).join("\n");
    if (navigator.clipboard && ids) {
      navigator.clipboard.writeText(ids).catch(() => {});
    }
    setCopiedBulk(true);
    window.setTimeout(() => setCopiedBulk(false), 1200);
  };

  const handleToggleDateSort = () => {
    setSortBy((prev) => (prev === "newest" ? "oldest" : "newest"));
  };

  const handleResetAll = () => {
    setCategoryFilter("all");
    setShopFilter("all");
    setPersonFilter("all");
    setAccountFilter("all");
    setSortBy("newest");
    setShowSelectedOnly(false);
    setCurrentPage(1);
    onResetFilters();
  };

  const anyFilterActive =
    hasActiveFilters ||
    activeExtraFilterCount > 0 ||
    sortBy !== "newest" ||
    showSelectedOnly;
  const isTxnColFiltered =
    searchQuery.trim().length > 0 ||
    categoryFilter !== "all" ||
    shopFilter !== "all" ||
    personFilter !== "all" ||
    hasTabFilter;
  const isAccountColFiltered = accountFilter !== "all";

  const startRowIdx =
    displayedTransactions.length > 0 ? (safePage - 1) * pageSize + 1 : 0;
  const endRowIdx = Math.min(safePage * pageSize, displayedTransactions.length);

  return (
    <section className="flex flex-col gap-gutter-lg min-w-0">
      {/* Unified Single-Row Filter Bar: Time Scope + Cycle/Date + Search + Sort + More Filters + Reset + Detail Toggle */}
      <div className="flex flex-wrap items-center gap-2 relative">
        {onChangeTimeScope && (
          <SelectDropdown
            testId="time-scope-selector"
            value={timeScope}
            options={timeScopeOptions}
            onChange={(val) => onChangeTimeScope(val as TimeScope)}
            icon={
              <Clock
                className="w-4 h-4 text-light-on-surface-variant"
                aria-hidden="true"
              />
            }
            placeholder="Phạm vi thời gian"
            align="left"
          />
        )}

        {timeScope === "cycle" && onChangeCycle && cycleOptions.length > 0 && (
          <>
            {yearOptions.length > 0 && (
              <SelectDropdown
                testId="cycle-year-selector"
                value={cycleYear}
                options={yearOptions}
                onChange={(newYear) => {
                  const firstInYear = availableCycles.find((c) =>
                    c.id.startsWith(newYear),
                  );
                  if (firstInYear) onChangeCycle(firstInYear.id);
                }}
                placeholder="Năm"
                align="left"
              />
            )}
            <SelectDropdown
              testId="cycle-selector"
              value={cycle}
              options={cycleOptions}
              onChange={onChangeCycle}
              icon={
                <Calendar
                  className="w-4 h-4 text-light-on-surface-variant"
                  aria-hidden="true"
                />
              }
              placeholder="Chọn kỳ sao kê"
              searchable={true}
              align="left"
            />
          </>
        )}

        {timeScope === "year" && (
          <span
            data-testid="time-scope-year-badge"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-light-outline-variant bg-light-surface-container-low font-label text-label-md text-light-on-surface"
          >
            <Calendar
              className="w-3.5 h-3.5 text-light-primary"
              aria-hidden="true"
            />
            <span>
              01/01/{cycleYear} – 31/12/{cycleYear}
            </span>
          </span>
        )}

        {(timeScope === "single" || timeScope === "range") &&
          onChangeRangeStart &&
          onChangeRangeEnd && (
            <SmartDateRangePicker
              startDate={timeScope === "single" ? singleDate : rangeStart}
              endDate={timeScope === "single" ? "" : rangeEnd}
              onChange={(nextStart, nextEnd) => {
                if (timeScope === "single" && onChangeTimeScope) {
                  onChangeTimeScope("range");
                }
                if (onChangeSingleDate) onChangeSingleDate("");
                onChangeRangeStart(nextStart);
                onChangeRangeEnd(nextEnd);
              }}
            />
          )}

        <div className="flex-1 min-w-[180px] relative">
          <Search
            className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            data-testid="txn-search-input"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm ghi chú, shop, người nợ, UUID..."
            className="w-full h-9 pl-9 pr-9 rounded-md bg-light-surface border border-light-outline-variant text-body-md font-body text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded hover:bg-light-surface-container flex items-center justify-center text-light-on-surface-variant"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Sort Unified Dropdown */}
        <SelectDropdown
          testId="txn-sort-select"
          value={sortBy}
          options={SORT_OPTIONS}
          onChange={(val) => setSortBy(val as SortOption)}
          icon={
            <ArrowUpDown
              className="w-3.5 h-3.5 text-light-on-surface-variant"
              aria-hidden="true"
            />
          }
          placeholder="Sắp xếp"
        />

        {/* More Filters Popover */}
        <div className="relative" ref={moreFiltersRef}>
          <button
            type="button"
            data-testid="btn-more-filters"
            aria-expanded={moreFiltersOpen}
            onClick={() => setMoreFiltersOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-md border transition-colors shrink-0 ${
              activeExtraFilterCount > 0 || moreFiltersOpen
                ? "bg-light-surface-container border-light-primary text-light-on-surface"
                : "bg-light-surface border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low"
            }`}
          >
            <SlidersHorizontal
              className="w-4 h-4 text-light-on-surface-variant"
              aria-hidden="true"
            />
            <span className="font-label text-label-md">Lọc thêm</span>
            {activeExtraFilterCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-light-primary text-light-on-primary text-[11px] font-label tabular-nums leading-none">
                {activeExtraFilterCount}
              </span>
            )}
          </button>

          {moreFiltersOpen && (
            <div
              data-testid="more-filters-popover"
              className="absolute right-0 mt-2 w-72 rounded-md bg-light-surface border border-light-outline-variant shadow-lg p-gutter-md z-40 flex flex-col gap-gutter-sm"
            >
              <div className="flex items-center justify-between">
                <span className="font-title text-title-sm text-light-on-surface">
                  Bộ lọc nâng cao
                </span>
                {activeExtraFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter("all");
                      setShopFilter("all");
                      setPersonFilter("all");
                      setAccountFilter("all");
                    }}
                    className="font-label text-label-sm text-light-primary hover:underline"
                  >
                    Xóa lọc
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Danh mục
                </span>
                <SelectDropdown
                  testId="filter-category-select"
                  value={categoryFilter}
                  options={filterOptions.categories}
                  onChange={setCategoryFilter}
                  searchable={true}
                  className="w-full"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Cửa hàng / Shop
                </span>
                <SelectDropdown
                  testId="filter-shop-select"
                  value={shopFilter}
                  options={filterOptions.shops}
                  onChange={setShopFilter}
                  searchable={true}
                  className="w-full"
                />
              </div>

              {isPersonView ? (
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Ngân hàng / Thẻ
                  </span>
                  <SelectDropdown
                    testId="filter-account-select"
                    value={accountFilter}
                    options={filterOptions.accounts}
                    onChange={setAccountFilter}
                    searchable={true}
                    className="w-full"
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Người liên quan
                  </span>
                  <SelectDropdown
                    testId="filter-person-select"
                    value={personFilter}
                    options={filterOptions.persons}
                    onChange={setPersonFilter}
                    searchable={true}
                    className="w-full"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clear Reset (↺) Button whenever any filter/sort/search is active */}
        {anyFilterActive && (
          <button
            type="button"
            data-testid="btn-reset-filters"
            onClick={handleResetAll}
            title="Đặt lại toàn bộ bộ lọc & sắp xếp"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-light-error/30 bg-light-error-container/50 text-light-on-error-container hover:bg-light-error-container transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="font-label text-label-md">Đặt lại</span>
          </button>
        )}

        <button
          type="button"
          aria-expanded={isDetailVisible}
          aria-controls="detail-panel"
          onClick={onToggleDetail}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change shrink-0"
        >
          {isDetailVisible ? (
            <PanelRightClose
              className="w-4 h-4 text-light-on-surface-variant"
              aria-hidden="true"
            />
          ) : (
            <PanelRightOpen
              className="w-4 h-4 text-light-on-surface-variant"
              aria-hidden="true"
            />
          )}
          <span className="font-label text-label-md">
            {isDetailVisible ? "Ẩn chi tiết" : "Hiện chi tiết"}
          </span>
        </button>
      </div>

      {/* Transaction Table */}
      <div className="bg-light-surface border border-light-outline-variant rounded-md overflow-visible">
        {displayedTransactions.length === 0 ? (
          <div
            data-testid="txn-empty-state"
            className="py-14 px-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-md"
          >
            <div className="w-12 h-12 rounded-full bg-light-surface-container flex items-center justify-center text-light-on-surface-variant">
              <FileSearch className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-title text-title-md text-light-on-surface">
                Không tìm thấy giao dịch phù hợp
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Thử đổi từ khóa tìm kiếm, tab phân loại hoặc bộ lọc trạng thái.
              </p>
            </div>
            {anyFilterActive && (
              <button
                type="button"
                onClick={handleResetAll}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-lg text-light-on-surface transition-colors"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                {/* 1. Checkbox */}
                <th scope="col" className="py-gutter-md pl-gutter-md pr-2 w-10">
                  <input
                    type="checkbox"
                    data-testid="txn-checkbox-all"
                    aria-label="Chọn tất cả giao dịch"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-light-outline-variant accent-light-primary cursor-pointer"
                  />
                </th>

                {/* 2. Ngày (FIRST column right after Checkbox, with clickable quick-sort) */}
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-md whitespace-nowrap"
                >
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="btn-quick-sort-date"
                      onClick={handleToggleDateSort}
                      title={
                        sortBy === "newest"
                          ? "Đang sắp xếp mới nhất → bấm để xem cũ nhất"
                          : "Bấm để sắp xếp mới nhất"
                      }
                      className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface transition-colors"
                    >
                      <span>Ngày</span>
                      <span
                        data-testid="col-badge-date-sort"
                        className={`inline-flex items-center px-1.5 py-0.5 rounded-full font-label text-[11px] leading-none ${
                          sortBy === "newest" || sortBy === "oldest"
                            ? "bg-light-primary/10 text-light-primary"
                            : "bg-light-surface-container text-light-on-surface-variant"
                        }`}
                      >
                        {sortBy === "oldest" ? "↑" : "↓"}
                      </span>
                    </button>
                    {hasDateFilter && (
                      <span
                        data-testid="col-badge-date-filter"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-light-primary/10 text-light-primary font-label text-[11px] leading-none"
                      >
                        • Đang lọc
                      </span>
                    )}
                  </div>
                </th>

                {/* 3. Giao dịch */}
                <th scope="col" className="py-gutter-md px-gutter-md">
                  <div className="inline-flex items-center gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface-variant">
                      Giao dịch
                    </span>
                    {isTxnColFiltered && (
                      <span
                        data-testid="col-badge-txn"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-light-primary/10 text-light-primary font-label text-[11px] leading-none"
                      >
                        • Đang lọc
                      </span>
                    )}
                  </div>
                </th>

                {/* 4 (Person only). Ngân hàng / Thẻ */}
                {isPersonView && (
                  <th scope="col" className="py-gutter-md px-gutter-md">
                    <div className="inline-flex items-center gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Ngân hàng / Thẻ
                      </span>
                      {isAccountColFiltered && (
                        <span
                          data-testid="col-badge-account"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-light-primary/10 text-light-primary font-label text-[11px] leading-none"
                        >
                          • Đang lọc
                        </span>
                      )}
                    </div>
                  </th>
                )}

                {/* 5. Số tiền */}
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-md text-right whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface-variant">
                      Số tiền
                    </span>
                    {(sortBy === "amount_desc" || sortBy === "amount_asc") && (
                      <span
                        data-testid="col-badge-amount"
                        className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-light-primary/10 text-light-primary font-label text-[11px] leading-none"
                      >
                        {sortBy === "amount_desc" ? "↓" : "↑"}
                      </span>
                    )}
                  </div>
                </th>

                {/* 6 (Person only). Share Back */}
                {isPersonView && (
                  <th
                    scope="col"
                    className="py-gutter-md px-gutter-md text-right whitespace-nowrap"
                  >
                    <span className="font-label text-label-md text-light-on-surface-variant">
                      Share Back
                    </span>
                  </th>
                )}

                {/* 7. Final Price / Final */}
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-md text-right whitespace-nowrap"
                >
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    {isPersonView ? "Final Price" : "Final"}
                  </span>
                </th>

                {/* 8. Trạng thái */}
                <th
                  scope="col"
                  className="py-gutter-md px-gutter-lg text-right whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface-variant">
                      Trạng thái
                    </span>
                    {hasStatusFilter && (
                      <span
                        data-testid="col-badge-status"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-light-primary/10 text-light-primary font-label text-[11px] leading-none"
                      >
                        • Đang lọc
                      </span>
                    )}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody
              data-testid="txn-list"
              className="divide-y divide-light-outline-variant"
            >
              {paginatedTransactions.map((tx) => {
                const isSelected = tx.id === selectedId;
                const isChecked = selectedIds.has(tx.id);
                const amtColor =
                  tx.amount > 0
                    ? "text-on-success-container"
                    : tx.amount < 0
                      ? "text-light-error"
                      : "text-light-on-surface";
                const person =
                  people[tx.debtor] ?? people[cleanPersonName(tx.debtor)];
                const cleanDebtor = cleanPersonName(tx.debtor);
                const showPersonPill =
                  !isPersonView &&
                  (Boolean(person) || isNamedPerson(tx.debtor));
                const isTransferRow = Boolean(
                  tx.isTransfer || tx.transferTarget,
                );
                const fromAccount =
                  tx.fromAccountName ||
                  tx.transferTarget?.source ||
                  tx.accountName ||
                  "";
                const toAccount =
                  tx.targetAccountName ||
                  tx.transferTarget?.dest ||
                  tx.transferTarget?.label ||
                  "";
                const accountLabel = (
                  tx.accountName ||
                  tx.fromAccountName ||
                  ""
                ).trim();
                const noteText = tx.note || tx.title;
                // Strict Shop/Category thumbnail ONLY — NEVER bank/account logo before Notes!
                const rowThumbnailSrc =
                  tx.shopImageUrl || tx.categoryImageUrl || undefined;
                const { estCardBack, sharedBack, profitEst, ruleLabel } =
                  getTxnCashbackMetrics(tx);

                const isPendingHighlight =
                  activeTab === "all" &&
                  (tx.statusKey === "waiting_refund" ||
                    tx.statusKey === "pending_batch");

                return (
                  <tr
                    key={tx.id}
                    data-testid={`txn-row-${tx.id}`}
                    aria-selected={isSelected}
                    onClick={() => onSelectTransaction(tx)}
                    className={`${
                      isChecked
                        ? "bg-light-primary/5"
                        : isPendingHighlight
                          ? "bg-amber-50/80 hover:bg-amber-100/70"
                          : isSelected
                            ? "bg-light-surface-container-low"
                            : "bg-light-surface"
                    } ${
                      isPendingHighlight
                        ? ""
                        : "hover:bg-light-surface-container-low"
                    } transition-colors duration-state-change ease-state-change cursor-pointer`}
                  >
                    {/* 1. Checkbox */}
                    <td
                      className="py-gutter-sm pl-gutter-md pr-2 align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        data-testid={`txn-checkbox-${tx.id}`}
                        aria-label={`Chọn giao dịch ${tx.title}`}
                        checked={isChecked}
                        onChange={() => toggleSelectRow(tx.id)}
                        className="w-4 h-4 rounded border-light-outline-variant accent-light-primary cursor-pointer"
                      />
                    </td>

                    {/* 2. Ngày */}
                    <td className="py-gutter-sm px-gutter-md whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <span
                          title={tx.dateFull}
                          className="font-body text-body-sm text-light-on-surface-variant tabular-nums"
                        >
                          {tx.dateShort}
                        </span>
                        {(tx.isReconLocked || tx.statusKey === "locked") && (
                          <span
                            role="img"
                            title="Đã khóa đối soát"
                            aria-label="Đã khóa đối soát"
                            data-testid={`txn-lock-${tx.id}`}
                            className="inline-flex items-center text-slate-500"
                          >
                            <Lock
                              className="w-3 h-3 shrink-0"
                              aria-hidden="true"
                            />
                          </span>
                        )}
                      </span>
                    </td>

                    {/* 3. Giao dịch */}
                    <td className="py-gutter-sm px-gutter-md">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <EntityAvatar
                          src={rowThumbnailSrc}
                          alt={tx.shop && tx.shop !== "—" ? tx.shop : tx.title}
                          fallbackText={
                            tx.shop && tx.shop !== "—" ? tx.shop : tx.title
                          }
                          category={tx.category}
                          size="sm"
                          kind="shop"
                          className="shrink-0"
                        />

                        {/* Strict 2-Line Row Content */}
                        <div className="min-w-0 flex-1 flex flex-col gap-1">
                          {/* LINE 1: Truncated Note/Title with Tooltip + Copy UUID chip */}
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="relative group/note min-w-0">
                              <p
                                title={noteText}
                                className="font-title text-title-sm text-light-on-surface truncate max-w-[300px]"
                              >
                                {tx.title}
                              </p>
                              {noteText && (
                                <div className="pointer-events-none opacity-0 group-hover/note:opacity-100 transition-opacity absolute left-0 bottom-full mb-1.5 z-30 max-w-xs px-2.5 py-1.5 rounded bg-light-on-surface text-light-surface text-label-sm font-body shadow-md whitespace-normal break-words">
                                  {noteText}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              aria-label={`Sao chép mã ${tx.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyRowId(tx.id);
                              }}
                              className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors ${
                                copiedId === tx.id
                                  ? "text-on-success-container bg-success-container"
                                  : "hover:bg-light-surface-container text-light-on-surface-variant"
                              }`}
                            >
                              <code className="font-mono text-mono-sm">
                                {tx.id.slice(0, 8)}
                              </code>
                              {copiedId === tx.id ? (
                                <Check className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <Copy className="w-3 h-3" aria-hidden="true" />
                              )}
                            </button>
                          </div>

                          {/* LINE 2: Category · Member label (if shared-sheet group) · People (hidden on single Person view) · Transfer From→To OR Back % + (i) Popover */}
                          <div className="font-label text-label-sm text-light-on-surface-variant flex items-center gap-1.5 whitespace-nowrap">
                            <span className="truncate max-w-[110px]">
                              {tx.category}
                            </span>

                            {isSharedPersonGroup &&
                              isNamedPerson(tx.debtor) && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    data-testid={`txn-member-badge-${tx.id}`}
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium shrink-0 ${
                                      cleanDebtor.toLowerCase() ===
                                        primaryGroupMember.toLowerCase() ||
                                      cleanDebtor.toLowerCase() === "my"
                                        ? "bg-indigo-50 text-indigo-700 border border-indigo-200/80"
                                        : "bg-teal-50 text-teal-700 border border-teal-200/80"
                                    }`}
                                  >
                                    {cleanDebtor}
                                  </span>
                                </>
                              )}

                            {!isPersonView && (
                              <>
                                <span aria-hidden="true">·</span>
                                {showPersonPill ? (
                                  <span className="inline-flex items-center rounded-full bg-light-surface-container border border-light-outline-variant text-light-on-surface shrink-0">
                                    <button
                                      type="button"
                                      data-testid={`txn-person-${tx.id}`}
                                      aria-label={`Xem công nợ @${cleanDebtor}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (onSelectPerson) {
                                          onSelectPerson(cleanDebtor);
                                        } else {
                                          onOpenPersonModal(tx.debtor);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-l-full hover:bg-light-surface-container-high transition-colors"
                                    >
                                      <EntityAvatar
                                        src={tx.personImageUrl}
                                        alt={cleanDebtor}
                                        fallbackText={
                                          person?.initials || cleanDebtor
                                        }
                                        size="xs"
                                        kind="person"
                                        className="w-5 h-5 shrink-0"
                                      />
                                      <span className="font-label text-label-sm">
                                        {cleanDebtor}
                                      </span>
                                    </button>
                                    <a
                                      href={`/?entity=${encodeURIComponent(cleanDebtor)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      title="Mở tab mới"
                                      aria-label={`Mở ${cleanDebtor} ở tab mới`}
                                      className="pr-1.5 pl-0.5 py-0.5 rounded-r-full text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-high inline-flex items-center transition-colors"
                                    >
                                      <ExternalLink
                                        className="w-3 h-3"
                                        aria-hidden="true"
                                      />
                                    </a>
                                  </span>
                                ) : (
                                  <span className="shrink-0">
                                    {cleanDebtor}
                                  </span>
                                )}
                              </>
                            )}

                            {(!isPersonView || isTransferRow) && (
                              <span aria-hidden="true">·</span>
                            )}

                            {isTransferRow ? (
                              <div className="inline-flex items-center gap-1 shrink-0">
                                {fromAccount && (
                                  <span className="inline-flex items-center rounded bg-light-surface-container border border-light-outline-variant text-light-on-surface">
                                    <button
                                      type="button"
                                      data-testid="txn-transfer-from"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (onSelectAccountByName) {
                                          onSelectAccountByName(fromAccount);
                                        } else {
                                          onOpenTargetModal(tx);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-l hover:bg-light-surface-container-high text-label-sm font-label transition-colors"
                                    >
                                      <EntityAvatar
                                        src={
                                          tx.fromAccountImageUrl ??
                                          tx.accountImageUrl
                                        }
                                        alt={fromAccount}
                                        fallbackText={fromAccount}
                                        size="xs"
                                        kind="bank"
                                        className="!w-3.5 !h-3.5 !text-[8px] shrink-0"
                                      />
                                      <span>{fromAccount}</span>
                                    </button>
                                    <a
                                      href={`/?entity=${encodeURIComponent(fromAccount)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      title="Mở tab mới"
                                      aria-label={`Mở ${fromAccount} ở tab mới`}
                                      className="pr-1.5 pl-0.5 py-0.5 rounded-r text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-high inline-flex items-center transition-colors"
                                    >
                                      <ExternalLink
                                        className="w-3 h-3"
                                        aria-hidden="true"
                                      />
                                    </a>
                                  </span>
                                )}
                                <ArrowRight
                                  className="w-3 h-3 text-light-on-surface-variant shrink-0"
                                  aria-hidden="true"
                                />
                                {toAccount && (
                                  <span className="inline-flex items-center rounded bg-success-container text-on-success-container">
                                    <button
                                      type="button"
                                      data-testid="txn-transfer-to"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (onSelectAccountByName) {
                                          onSelectAccountByName(toAccount);
                                        } else {
                                          onOpenTargetModal(tx);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-l hover:opacity-90 text-label-sm font-label transition-opacity"
                                    >
                                      <EntityAvatar
                                        src={tx.targetAccountImageUrl}
                                        alt={toAccount}
                                        fallbackText={toAccount}
                                        size="xs"
                                        kind="card"
                                        className="!w-3.5 !h-3.5 !text-[8px] shrink-0"
                                      />
                                      <span>{toAccount}</span>
                                    </button>
                                    <a
                                      href={`/?entity=${encodeURIComponent(toAccount)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      title="Mở tab mới"
                                      aria-label={`Mở ${toAccount} ở tab mới`}
                                      className="pr-1.5 pl-0.5 py-0.5 rounded-r text-on-success-container/80 hover:text-on-success-container inline-flex items-center transition-opacity"
                                    >
                                      <ExternalLink
                                        className="w-3 h-3"
                                        aria-hidden="true"
                                      />
                                    </a>
                                  </span>
                                )}
                              </div>
                            ) : !isPersonView && tx.amount < 0 ? (
                              <div
                                className="relative inline-flex items-center gap-1 shrink-0"
                                onMouseEnter={() => setHoveredCbId(tx.id)}
                                onMouseLeave={() =>
                                  setHoveredCbId((prev) =>
                                    prev === tx.id ? null : prev,
                                  )
                                }
                              >
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-batch-container/60 text-on-batch-container font-label text-label-sm">
                                  <span>Back {tx.backRate}</span>
                                  <button
                                    type="button"
                                    data-testid={`cb-info-${tx.id}`}
                                    aria-label={`Chi tiết cashback ${tx.title}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setHoveredCbId((prev) =>
                                        prev === tx.id ? null : tx.id,
                                      );
                                    }}
                                    onFocus={() => setHoveredCbId(tx.id)}
                                    onBlur={() =>
                                      setHoveredCbId((prev) =>
                                        prev === tx.id ? null : prev,
                                      )
                                    }
                                    className="inline-flex items-center justify-center rounded-full hover:bg-batch-container p-0.5"
                                  >
                                    <Info
                                      className="w-3 h-3"
                                      aria-hidden="true"
                                    />
                                  </button>
                                </span>

                                {hoveredCbId === tx.id && (
                                  <div
                                    role="tooltip"
                                    data-testid={`cb-popover-${tx.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute left-0 bottom-full mb-1.5 w-64 rounded-md bg-light-surface border border-light-outline-variant shadow-lg p-2.5 z-40 text-label-sm text-light-on-surface whitespace-normal"
                                  >
                                    <p className="font-title text-label-md text-light-on-surface mb-1.5">
                                      Chi tiết Cashback &amp; Profit Est
                                    </p>
                                    <div className="flex flex-col gap-1 tabular-nums">
                                      <div className="flex justify-between gap-2">
                                        <span className="text-light-on-surface-variant">
                                          Gốc
                                        </span>
                                        <span>
                                          {formatVnd(tx.originalAmount)}
                                        </span>
                                      </div>
                                      <div className="flex justify-between gap-2">
                                        <span className="text-light-on-surface-variant">
                                          Rule thẻ ({ruleLabel}) → Est Back
                                        </span>
                                        <span className="text-on-success-container">
                                          {formatVnd(estCardBack, {
                                            signed: true,
                                          })}
                                        </span>
                                      </div>
                                      <div className="flex justify-between gap-2">
                                        <span className="text-light-on-surface-variant">
                                          Share Back ({tx.backRate})
                                        </span>
                                        <span>
                                          {sharedBack > 0
                                            ? formatVnd(-sharedBack, {
                                                signed: true,
                                              })
                                            : "0"}
                                        </span>
                                      </div>
                                      <div className="flex justify-between gap-2 border-t border-light-outline-variant pt-1">
                                        <span className="text-light-on-surface-variant">
                                          Final Price
                                        </span>
                                        <span className="font-semibold">
                                          {formatVnd(tx.finalPrice)}
                                        </span>
                                      </div>
                                      <div className="flex justify-between gap-2">
                                        <span className="text-light-on-surface-variant">
                                          Profit Est (Est − Share)
                                        </span>
                                        <span
                                          className={`font-semibold ${
                                            profitEst >= 0
                                              ? "text-on-success-container"
                                              : "text-light-error"
                                          }`}
                                        >
                                          {formatVnd(profitEst, {
                                            signed: true,
                                          })}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* 4 (Person only). Ngân hàng / Thẻ */}
                    {isPersonView && (
                      <td className="py-gutter-sm px-gutter-md">
                        {accountLabel ? (
                          <span className="inline-flex items-center rounded-full bg-light-surface-container border border-light-outline-variant text-light-on-surface max-w-[200px]">
                            <button
                              type="button"
                              data-testid={`txn-account-${tx.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectAccountByName?.(accountLabel);
                              }}
                              className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-0.5 rounded-l-full hover:bg-light-surface-container-high transition-colors min-w-0"
                            >
                              <EntityAvatar
                                src={tx.accountImageUrl}
                                alt={accountLabel}
                                fallbackText={accountLabel}
                                size="xs"
                                kind="card"
                                className="!w-4 !h-4 !text-[9px] shrink-0"
                              />
                              <span className="font-label text-label-sm truncate">
                                {accountLabel}
                              </span>
                            </button>
                            <a
                              href={`/?entity=${encodeURIComponent(accountLabel)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="Mở tab mới"
                              aria-label={`Mở ${accountLabel} ở tab mới`}
                              className="pr-1.5 pl-0.5 py-0.5 rounded-r-full text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-high inline-flex items-center transition-colors shrink-0"
                            >
                              <ExternalLink
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                            </a>
                          </span>
                        ) : (
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            —
                          </span>
                        )}
                      </td>
                    )}

                    {/* 5. Số tiền */}
                    <td className="py-gutter-sm px-gutter-md text-right whitespace-nowrap">
                      <p
                        className={`font-title text-title-sm ${amtColor} tabular-nums`}
                      >
                        {formatVnd(tx.amount, { signed: true })}
                      </p>
                    </td>

                    {/* 6 (Person only). Share Back with hover (i) popover */}
                    {isPersonView && (
                      <td className="py-gutter-sm px-gutter-md text-right whitespace-nowrap">
                        {tx.amount < 0 &&
                        (sharedBack > 0 ||
                          (tx.backRate && tx.backRate !== "0%")) ? (
                          <div
                            className="relative inline-flex flex-col items-end tabular-nums"
                            onMouseEnter={() => setHoveredCbId(tx.id)}
                            onMouseLeave={() =>
                              setHoveredCbId((prev) =>
                                prev === tx.id ? null : prev,
                              )
                            }
                          >
                            <div className="inline-flex items-center gap-1">
                              <span className="font-label text-label-md font-medium text-on-success-container">
                                {sharedBack > 0
                                  ? formatVnd(sharedBack, { signed: true })
                                  : `Back ${tx.backRate}`}
                              </span>
                              <button
                                type="button"
                                data-testid={`cb-info-${tx.id}`}
                                aria-label={`Chi tiết cashback ${tx.title}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setHoveredCbId((prev) =>
                                    prev === tx.id ? null : tx.id,
                                  );
                                }}
                                onFocus={() => setHoveredCbId(tx.id)}
                                onBlur={() =>
                                  setHoveredCbId((prev) =>
                                    prev === tx.id ? null : prev,
                                  )
                                }
                                className="inline-flex items-center justify-center rounded-full text-on-batch-container hover:bg-batch-container p-0.5"
                              >
                                <Info className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                            {sharedBack > 0 && tx.backRate && (
                              <span className="font-label text-[11px] text-light-on-surface-variant">
                                Back {tx.backRate}
                              </span>
                            )}

                            {hoveredCbId === tx.id && (
                              <div
                                role="tooltip"
                                data-testid={`cb-popover-${tx.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 bottom-full mb-1.5 w-64 rounded-md bg-light-surface border border-light-outline-variant shadow-lg p-2.5 z-40 text-left text-label-sm text-light-on-surface whitespace-normal"
                              >
                                <p className="font-title text-label-md text-light-on-surface mb-1.5">
                                  Chi tiết Share Back &amp; Profit Est
                                </p>
                                <div className="flex flex-col gap-1 tabular-nums">
                                  <div className="flex justify-between gap-2">
                                    <span className="text-light-on-surface-variant">
                                      Gốc
                                    </span>
                                    <span>{formatVnd(tx.originalAmount)}</span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-light-on-surface-variant">
                                      Rule thẻ ({ruleLabel}) → Est Back
                                    </span>
                                    <span className="text-on-success-container">
                                      {formatVnd(estCardBack, { signed: true })}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-light-on-surface-variant">
                                      Share Back ({tx.backRate})
                                    </span>
                                    <span>
                                      {sharedBack > 0
                                        ? formatVnd(-sharedBack, {
                                            signed: true,
                                          })
                                        : "0"}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-2 border-t border-light-outline-variant pt-1">
                                    <span className="text-light-on-surface-variant">
                                      Final Price
                                    </span>
                                    <span className="font-semibold">
                                      {formatVnd(tx.finalPrice)}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-light-on-surface-variant">
                                      Profit Est (Est − Share)
                                    </span>
                                    <span
                                      className={`font-semibold ${
                                        profitEst >= 0
                                          ? "text-on-success-container"
                                          : "text-light-error"
                                      }`}
                                    >
                                      {formatVnd(profitEst, { signed: true })}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            —
                          </span>
                        )}
                      </td>
                    )}

                    {/* 7. Final Price / Final */}
                    <td className="py-gutter-sm px-gutter-md text-right whitespace-nowrap">
                      <span
                        className={`${
                          isPersonView
                            ? "font-title text-title-sm text-light-on-surface"
                            : "font-body text-body-sm text-light-on-surface-variant"
                        } tabular-nums`}
                      >
                        {formatVnd(tx.finalPrice, { signed: tx.amount > 0 })}
                      </span>
                    </td>

                    {/* 8. Trạng thái */}
                    <td className="py-gutter-sm px-gutter-lg text-right whitespace-nowrap">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        {tx.isReconLocked && tx.statusKey !== "locked" && (
                          <span
                            role="img"
                            title="Đã khóa đối soát"
                            aria-label="Đã khóa đối soát"
                            className="inline-flex items-center text-slate-500"
                          >
                            <Lock
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          </span>
                        )}
                        <StatusPill
                          statusKey={tx.statusKey}
                          label={tx.statusLabel}
                        />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Enhanced Multi-Select Sticky Bulk Action Bar */}
      {visibleSelectedTxns.length > 0 && (
        <div
          data-testid="bulk-selection-bar"
          className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-gutter-md px-gutter-lg py-gutter-sm rounded-md bg-light-on-surface text-light-surface shadow-lg"
        >
          <div className="flex flex-wrap items-center gap-x-gutter-md gap-y-1 font-label text-label-sm tabular-nums">
            <span className="font-semibold text-label-md">
              Đã chọn {visibleSelectedTxns.length} GD
            </span>
            <span className="opacity-40" aria-hidden="true">
              |
            </span>
            <span>
              Tổng Gốc:{" "}
              <strong className="font-semibold">
                {formatVnd(selectedTotals.original)}
              </strong>
            </span>

            {/* Est Back with hover (i) */}
            <span
              className="relative inline-flex items-center gap-1"
              onMouseEnter={() => setHoveredBulkEstInfo(true)}
              onMouseLeave={() => setHoveredBulkEstInfo(false)}
            >
              <span>
                Est Back:{" "}
                <strong className="font-semibold text-emerald-300">
                  {formatVnd(selectedTotals.estBack, { signed: true })}
                </strong>
              </span>
              <button
                type="button"
                data-testid="bulk-est-back-info"
                aria-label="Giải thích cách tính Est Back"
                onClick={() => setHoveredBulkEstInfo((prev) => !prev)}
                className="inline-flex items-center justify-center rounded-full hover:bg-light-surface/15 p-0.5"
              >
                <Info className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
              </button>
              {hoveredBulkEstInfo && (
                <div
                  role="tooltip"
                  className="absolute left-0 bottom-full mb-2 w-64 rounded-md bg-light-surface text-light-on-surface border border-light-outline-variant shadow-lg p-2.5 z-50 text-label-sm font-body whitespace-normal"
                >
                  Tính theo rule thẻ (VD: 10% VIB Max), không tính theo % share
                  cho người nhờ quẹt.
                </div>
              )}
            </span>

            <span>
              Sum Back Share:{" "}
              <strong className="font-semibold">
                {formatVnd(selectedTotals.sharedBack)}
              </strong>
            </span>

            <span>
              Profit Est:{" "}
              <strong
                className={`font-semibold ${
                  selectedTotals.profitEst >= 0
                    ? "text-emerald-300"
                    : "text-red-300"
                }`}
              >
                {formatVnd(selectedTotals.profitEst, { signed: true })}
              </strong>
            </span>

            <span>
              Final Price:{" "}
              <strong className="font-semibold">
                {formatVnd(selectedTotals.finalPrice)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              data-testid="btn-toggle-selected-only"
              aria-pressed={showSelectedOnly}
              onClick={() => setShowSelectedOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-gutter-sm py-1.5 rounded border font-label text-label-sm transition-colors ${
                showSelectedOnly
                  ? "bg-light-surface text-light-on-surface border-light-surface"
                  : "border-light-surface/30 hover:bg-light-surface/10 text-light-surface"
              }`}
            >
              <Filter className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chỉ xem đã chọn</span>
            </button>

            <button
              type="button"
              data-testid="btn-copy-selected-uuids"
              onClick={handleCopySelectedUuids}
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded bg-light-primary text-light-on-primary hover:opacity-90 transition-opacity font-label text-label-sm"
            >
              {copiedBulk ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {copiedBulk
                  ? `Đã copy ${visibleSelectedTxns.length} UUIDs`
                  : `Copy ${visibleSelectedTxns.length} UUIDs`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedIds(new Set());
                setShowSelectedOnly(false);
              }}
              className="px-gutter-sm py-1.5 rounded border border-light-surface/30 hover:bg-light-surface/10 font-label text-label-sm transition-colors"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {/* Pagination Footer */}
      <div
        data-testid="pagination-controls"
        className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-xs"
      >
        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
          Hiển thị{" "}
          {displayedTransactions.length > 0
            ? `${startRowIdx}–${endRowIdx}`
            : "0"}{" "}
          /{" "}
          {anyFilterActive
            ? displayedTransactions.length
            : totalUnfilteredCount}
        </p>

        <div className="flex items-center gap-gutter-sm">
          <SelectDropdown
            testId="pagination-size-select"
            value={String(pageSize)}
            options={PAGE_SIZE_OPTIONS}
            onChange={(val) => setPageSize(Number(val) as PageSizeOption)}
          />

          {displayedTransactions.length > pageSize && (
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                data-testid="pagination-prev"
                aria-label="Trang trước"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="w-8 h-8 rounded border border-light-outline-variant bg-light-surface flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span
                data-testid="pagination-page-indicator"
                className="px-2.5 h-8 rounded border border-light-outline-variant bg-light-surface-container-low inline-flex items-center font-label text-label-sm text-light-on-surface tabular-nums"
              >
                Trang {safePage} / {totalPages}
              </span>
              <button
                type="button"
                data-testid="pagination-next"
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

      {/* Floating Scroll-to-Top Button */}
      {showScrollTop && (
        <button
          type="button"
          data-testid="btn-scroll-top"
          aria-label="Cuộn lên đầu trang"
          title="Lên đầu trang"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-6 right-6 z-40 w-10 h-10 rounded-full bg-light-primary text-light-on-primary shadow-lg hover:bg-light-primary-container flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <ArrowUp className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
