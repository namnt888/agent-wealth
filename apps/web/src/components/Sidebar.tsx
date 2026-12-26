import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CreditCard,
  ExternalLink,
  Hash,
  Layers,
  LayoutDashboard,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sprout,
  User,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { type RefObject, useMemo, useRef, useState } from "react";
import { searchGlobalSnapshot } from "../services/financeApi";
import type {
  EntityNavItem,
  EntitySelection,
  GlobalSearchTxnHit,
  NavCatalog,
  TabKey,
  TransactionItem,
} from "../types/finance";
import { formatVnd } from "../utils/format";
import { buildFullUrl, buildRoutePath } from "../utils/urlSlug";
import { EntityAvatar } from "./ui/EntityAvatar";

export type ActivePage =
  "overview" | "entity" | "services" | "batches" | "settings";

type GroupKey = "cards" | "banks" | "people";
type BankFilterTab = "all" | "bank" | "yield";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: TabKey;
  onSelectNav: (tab: TabKey) => void;
  onOpenSettings: () => void;
  searchShortcutLabel?: string;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  navCatalog?: NavCatalog;
  allTransactions?: TransactionItem[];
  selectedEntity?: EntitySelection;
  onSelectEntity?: (entity: EntitySelection) => void;
  onSelectTransaction?: (hit: GlobalSearchTxnHit) => void;
  activePage?: ActivePage;
  onSelectPage?: (page: ActivePage) => void;
  source?: "mock" | "live";
}

const RECENT_SEARCH_KEY = "finledger_recent_search_v1";

interface RecentSearchItem {
  kind: "txn" | "card" | "bank" | "person";
  id: string;
  label: string;
  subtitle?: string;
  amount?: number;
  imageUrl?: string | null;
  txnHit?: GlobalSearchTxnHit;
}

function loadRecentSearches(): RecentSearchItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  onSelectNav,
  onOpenSettings,
  searchShortcutLabel = "⌘K",
  searchInputRef,
  navCatalog,
  allTransactions,
  selectedEntity,
  onSelectEntity,
  onSelectTransaction,
  activePage = "entity",
  onSelectPage,
  source = "mock",
}: SidebarProps) {
  const internalSearchRef = useRef<HTMLInputElement>(null);
  const resolvedSearchRef = searchInputRef ?? internalSearchRef;

  const [navSearch, setNavSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>(() =>
    loadRecentSearches(),
  );

  const pushRecentSearch = (item: RecentSearchItem) => {
    setRecentSearches((prev) => {
      const next = [
        item,
        ...prev.filter((r) => !(r.kind === item.kind && r.id === item.id)),
      ].slice(0, 5);
      try {
        window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };
  const [bankFilter, setBankFilter] = useState<BankFilterTab>("all");
  const [openGroups, setOpenGroups] = useState<Record<GroupKey, boolean>>({
    cards: true,
    banks: true,
    people: true,
  });
  const [sectionSearchOpen, setSectionSearchOpen] = useState<
    Record<GroupKey, boolean>
  >({
    cards: false,
    banks: false,
    people: false,
  });
  const [sectionSearch, setSectionSearch] = useState<Record<GroupKey, string>>({
    cards: "",
    banks: "",
    people: "",
  });

  const toggleGroup = (key: GroupKey) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleSectionSearch = (key: GroupKey) => {
    setSectionSearchOpen((prev) => {
      const nextOpen = !prev[key];
      if (nextOpen) {
        setOpenGroups((g) => ({ ...g, [key]: true }));
      } else {
        setSectionSearch((s) => ({ ...s, [key]: "" }));
      }
      return { ...prev, [key]: nextOpen };
    });
  };

  const allGroupsOpen =
    openGroups.banks && openGroups.cards && openGroups.people;

  const handleToggleAllGroups = () => {
    const next = !allGroupsOpen;
    setOpenGroups({ banks: next, cards: next, people: next });
  };

  const bankCounts = useMemo(() => {
    const all = navCatalog?.banks ?? [];
    const yieldCount = all.filter((b) => Boolean(b.isYieldPocket)).length;
    return {
      all: all.length,
      bank: all.length - yieldCount,
      yield: yieldCount,
    };
  }, [navCatalog?.banks]);

  const filtered = useMemo(() => {
    const globalQ = navSearch.trim().toLowerCase();
    const filterList = (list: EntityNavItem[] = [], sectionQ: string) => {
      const sq = sectionQ.trim().toLowerCase();
      return list.filter((i) => {
        const nameLower = i.name.toLowerCase();
        if (
          globalQ &&
          !nameLower.includes(globalQ) &&
          !i.id.toLowerCase().includes(globalQ)
        ) {
          return false;
        }
        if (sq && !nameLower.includes(sq) && !i.id.toLowerCase().includes(sq)) {
          return false;
        }
        return true;
      });
    };

    const banksByTab = (navCatalog?.banks ?? []).filter((b) => {
      if (bankFilter === "bank") return !b.isYieldPocket;
      if (bankFilter === "yield") return Boolean(b.isYieldPocket);
      return true;
    });

    return {
      cards: filterList(navCatalog?.cards, sectionSearch.cards),
      banks: filterList(banksByTab, sectionSearch.banks),
      people: filterList(navCatalog?.people, sectionSearch.people),
    };
  }, [navCatalog, navSearch, bankFilter, sectionSearch]);

  const unifiedResults = useMemo(() => {
    const q = navSearch.trim();
    if (!q) return null;
    return searchGlobalSnapshot(q, {
      navCatalog,
      transactions: allTransactions,
      currentEntity: selectedEntity,
    });
  }, [navSearch, navCatalog, allTransactions, selectedEntity]);

  const showUnifiedDropdown =
    !collapsed &&
    navSearch.trim().length > 0 &&
    unifiedResults !== null &&
    (searchFocused ||
      unifiedResults.transactions.length > 0 ||
      unifiedResults.accounts.length > 0 ||
      unifiedResults.people.length > 0);

  const handlePick = (item: EntityNavItem) => {
    onSelectPage?.("entity");
    onSelectEntity?.({ kind: item.kind, id: item.id, name: item.name });
    onSelectNav("all");
  };

  const renderGroup = (
    key: GroupKey,
    title: string,
    Icon: typeof CreditCard,
    items: EntityNavItem[],
  ) => {
    const isOpen =
      openGroups[key] ||
      navSearch.trim().length > 0 ||
      sectionSearch[key].trim().length > 0;
    const isSecSearchOpen = sectionSearchOpen[key];

    return (
      <div className="flex flex-col gap-1" data-testid={`nav-group-${key}`}>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => toggleGroup(key)}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2 py-1.5 rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              {!collapsed && (
                <span className="font-label text-label-md font-semibold truncate">
                  {title} ({items.length})
                </span>
              )}
            </span>
            {!collapsed &&
              (isOpen ? (
                <ChevronDown
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <ChevronRight
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                />
              ))}
          </button>

          {!collapsed && (
            <button
              type="button"
              data-testid={`nav-section-search-btn-${key}`}
              onClick={() => toggleSectionSearch(key)}
              title={`Tìm trong ${title}`}
              aria-label={`Tìm trong ${title}`}
              aria-pressed={isSecSearchOpen}
              className={`w-6 h-6 rounded flex items-center justify-center shrink-0 transition-colors ${
                isSecSearchOpen || sectionSearch[key]
                  ? "bg-light-primary/15 text-light-primary"
                  : "text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface"
              }`}
            >
              <Search className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        {!collapsed && isOpen && (
          <div className="flex flex-col gap-1 pl-1.5">
            {/* Compact segmented tab switcher for Banks vs Yield Pockets */}
            {key === "banks" && (
              <div
                data-testid="bank-yield-tabs"
                className="grid grid-cols-3 gap-0.5 p-0.5 rounded bg-light-surface-container-low border border-light-outline-variant/70 mr-1"
              >
                {(
                  [
                    { id: "all", label: `Tất cả (${bankCounts.all})` },
                    { id: "bank", label: `Bank (${bankCounts.bank})` },
                    { id: "yield", label: `Hũ (${bankCounts.yield})` },
                  ] as const
                ).map((tab) => {
                  const active = bankFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-testid={`bank-tab-${tab.id}`}
                      onClick={() => setBankFilter(tab.id)}
                      className={`px-1 py-0.5 rounded text-[10px] font-label font-medium truncate transition-colors ${
                        active
                          ? "bg-light-surface text-light-on-surface shadow-xs"
                          : "text-light-on-surface-variant hover:text-light-on-surface"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Inline section mini-search input */}
            {isSecSearchOpen && (
              <div className="relative mr-1">
                <Search
                  className="w-3 h-3 text-light-on-surface-variant absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  data-testid={`nav-section-search-input-${key}`}
                  value={sectionSearch[key]}
                  onChange={(e) =>
                    setSectionSearch((prev) => ({
                      ...prev,
                      [key]: e.target.value,
                    }))
                  }
                  placeholder={`Lọc ${title.toLowerCase()}...`}
                  className="w-full pl-6 pr-6 py-1 rounded bg-light-surface-container-low border border-light-outline-variant text-[11px] text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
                {sectionSearch[key] && (
                  <button
                    type="button"
                    aria-label={`Xóa lọc ${title}`}
                    onClick={() =>
                      setSectionSearch((prev) => ({ ...prev, [key]: "" }))
                    }
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-4 h-4 rounded flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    <X className="w-2.5 h-2.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col gap-0.5 max-h-52 overflow-y-auto pr-1">
              {items.length === 0 ? (
                <p className="px-2 py-1 text-label-sm text-light-on-surface-variant">
                  {source === "live"
                    ? "Không có mục phù hợp"
                    : "Bấm Sync Live để nạp danh sách"}
                </p>
              ) : (
                items.map((item) => {
                  const displayName =
                    item.kind === "person"
                      ? item.name.replace(/^@+/, "").trim()
                      : item.name;
                  const isSelected =
                    activePage === "entity" &&
                    selectedEntity?.kind === item.kind &&
                    (selectedEntity.id === item.id ||
                      selectedEntity.name
                        .replace(/^@+/, "")
                        .trim()
                        .toLowerCase() === displayName.toLowerCase());
                  const cleanHref = buildFullUrl(
                    buildRoutePath("entity", {
                      kind: item.kind,
                      name: displayName,
                    }),
                  );

                  return (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className={`group flex items-center rounded transition-colors ${
                        isSelected
                          ? "bg-light-primary text-light-on-primary"
                          : "text-light-on-surface hover:bg-light-surface-container"
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`nav-entity-${item.kind}-${item.id}`}
                        onClick={() =>
                          handlePick({ ...item, name: displayName })
                        }
                        className="flex-1 min-w-0 text-left px-2 py-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <EntityAvatar
                            src={item.imageUrl}
                            alt={displayName}
                            fallbackText={displayName}
                            size="xs"
                            kind={item.kind}
                            className="shrink-0"
                          />
                          <span className="font-label text-label-sm truncate">
                            {displayName}
                          </span>
                          {item.isYieldPocket && (
                            <Sprout
                              className={`w-3 h-3 shrink-0 ${
                                isSelected
                                  ? "text-light-on-primary/90"
                                  : "text-on-success-container"
                              }`}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-label text-[11px] tabular-nums shrink-0 ${
                            isSelected
                              ? "text-light-on-primary/90"
                              : "text-light-on-surface-variant"
                          }`}
                        >
                          {item.kind === "person" &&
                            (item.isPaid || item.amount <= 0 ? (
                              <CheckCircle2
                                data-testid={`nav-person-paid-${item.id}`}
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSelected
                                    ? "text-emerald-200"
                                    : "text-emerald-600"
                                }`}
                                aria-label="Đã tất toán"
                              />
                            ) : (
                              <AlertCircle
                                data-testid={`nav-person-debt-${item.id}`}
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSelected
                                    ? "text-amber-200"
                                    : "text-amber-500"
                                }`}
                                aria-label="Còn công nợ"
                              />
                            ))}
                          <span>{formatVnd(item.amount)}</span>
                        </span>
                      </button>
                      <a
                        href={cleanHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="Mở tab mới"
                        aria-label={`Mở ${displayName} ở tab mới`}
                        className={`pr-1.5 pl-0.5 py-1.5 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0 ${
                          isSelected
                            ? "text-light-on-primary/80 hover:text-light-on-primary"
                            : "text-light-on-surface-variant hover:text-light-on-surface"
                        }`}
                      >
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      id="left-sidebar"
      className={`${
        collapsed ? "w-[68px] p-gutter-sm" : "w-[268px] p-gutter-md"
      } shrink-0 bg-light-surface border-r border-light-outline-variant flex flex-col justify-between min-h-screen transition-all duration-state-change ease-state-change`}
    >
      <div className="flex flex-col gap-gutter-md min-h-0">
        {/* Brand + Collapse Toggle */}
        <div className="flex items-center justify-between gap-gutter-xs px-gutter-xs py-gutter-xs">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-title text-title-sm text-light-on-surface truncate">
                  FinLedger
                </p>
                <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                  {source === "live" ? "VPS sqld Live" : "Mock Preview"}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={
              collapsed
                ? "Mở rộng thanh điều hướng"
                : "Thu gọn thanh điều hướng"
            }
            aria-expanded={!collapsed}
            className="w-7 h-7 rounded flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Unified Global Search (UUID / Txn / Account / Person) + Sidebar Filter */}
        {collapsed ? (
          <button
            type="button"
            data-testid="btn-global-search-trigger"
            onClick={() => {
              onToggleCollapse();
              window.setTimeout(() => resolvedSearchRef.current?.focus(), 60);
            }}
            title={`Tìm kiếm nhanh (${searchShortcutLabel})`}
            aria-label={`Mở tìm kiếm nhanh (${searchShortcutLabel})`}
            className="w-full flex items-center justify-center px-1.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors"
          >
            <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <div className="relative flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-3.5 h-3.5 text-light-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={resolvedSearchRef}
                  type="text"
                  data-testid="sidebar-filter-input"
                  value={navSearch}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() =>
                    window.setTimeout(() => setSearchFocused(false), 180)
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setNavSearch("");
                      setSearchFocused(false);
                      resolvedSearchRef.current?.blur();
                    }
                  }}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Tìm UUID, thẻ, người..."
                  className="w-full pl-8 pr-12 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant text-label-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
                {navSearch ? (
                  <button
                    type="button"
                    data-testid="sidebar-filter-clear"
                    aria-label="Xóa tìm kiếm"
                    onClick={() => setNavSearch("")}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                ) : (
                  <kbd
                    data-testid="sidebar-shortcut-badge"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-light-surface border border-light-outline-variant font-mono text-[10px] text-light-on-surface-variant pointer-events-none"
                  >
                    {searchShortcutLabel}
                  </kbd>
                )}
              </div>
              <button
                type="button"
                data-testid="btn-toggle-all-groups"
                onClick={handleToggleAllGroups}
                title={
                  allGroupsOpen ? "Thu gọn tất cả nhóm" : "Mở rộng tất cả nhóm"
                }
                aria-label={
                  allGroupsOpen ? "Thu gọn tất cả nhóm" : "Mở rộng tất cả nhóm"
                }
                className="w-8 h-8 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface flex items-center justify-center shrink-0 transition-colors"
              >
                {allGroupsOpen ? (
                  <ChevronsDownUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronsUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            {/* Recent Searches (top 5) when search is focused & empty */}
            {searchFocused &&
              !navSearch.trim() &&
              recentSearches.length > 0 && (
                <div
                  data-testid="sidebar-recent-searches"
                  className="rounded-md border border-light-outline-variant bg-light-surface shadow-md max-h-60 overflow-y-auto p-1.5 flex flex-col gap-1"
                >
                  <div className="px-1.5 py-0.5 flex items-center justify-between font-label text-[10px] uppercase tracking-wider text-light-on-surface-variant">
                    <span>Gần đây ({recentSearches.length})</span>
                    <button
                      type="button"
                      data-testid="sidebar-recent-clear"
                      aria-label="Xóa danh sách tìm kiếm gần đây"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setRecentSearches([]);
                        setSearchFocused(false);
                        resolvedSearchRef.current?.blur();
                        try {
                          window.localStorage.removeItem(RECENT_SEARCH_KEY);
                        } catch {}
                      }}
                      className="inline-flex items-center gap-0.5 hover:text-light-error normal-case transition-colors"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                      <span>Xóa</span>
                    </button>
                  </div>
                  {recentSearches.map((item) => (
                    <button
                      key={`recent-${item.kind}-${item.id}`}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (item.kind === "txn" && item.txnHit) {
                          onSelectTransaction?.(item.txnHit);
                        } else if (item.kind !== "txn") {
                          onSelectPage?.("entity");
                          onSelectEntity?.({
                            kind: item.kind,
                            id: item.id,
                            name: item.label,
                          });
                          onSelectNav("all");
                        }
                        setSearchFocused(false);
                        resolvedSearchRef.current?.blur();
                      }}
                      className="w-full text-left px-1.5 py-1 rounded hover:bg-light-surface-container flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {item.kind !== "txn" ? (
                          <EntityAvatar
                            src={item.imageUrl}
                            alt={item.label}
                            fallbackText={item.label}
                            kind={item.kind}
                            size="xs"
                          />
                        ) : (
                          <Hash
                            className="w-3.5 h-3.5 text-light-on-surface-variant shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0">
                          <span className="block font-label text-label-sm text-light-on-surface truncate">
                            {item.label}
                          </span>
                          {item.subtitle && (
                            <span className="block font-mono text-[10px] text-light-on-surface-variant truncate">
                              {item.subtitle}
                            </span>
                          )}
                        </span>
                      </span>
                      {typeof item.amount === "number" && (
                        <span className="font-label text-[11px] tabular-nums text-light-on-surface-variant shrink-0">
                          {formatVnd(item.amount)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

            {/* Inline Unified Search Results (Transactions / UUIDs, Accounts, People) */}
            {showUnifiedDropdown && unifiedResults && (
              <div
                data-testid="sidebar-unified-results"
                className="rounded-md border border-light-outline-variant bg-light-surface shadow-md max-h-72 overflow-y-auto p-1.5 flex flex-col gap-2"
              >
                {unifiedResults.transactions.length === 0 &&
                unifiedResults.accounts.length === 0 &&
                unifiedResults.people.length === 0 ? (
                  <p className="px-2 py-2 text-center font-label text-label-sm text-light-on-surface-variant">
                    Không tìm thấy kết quả phù hợp
                  </p>
                ) : (
                  <>
                    {unifiedResults.accounts.length > 0 && (
                      <div className="flex flex-col gap-0.5">
                        <div className="px-1.5 py-0.5 flex items-center gap-1 font-label text-[10px] uppercase tracking-wider text-light-on-surface-variant">
                          <Building2 className="w-3 h-3" aria-hidden="true" />
                          <span>
                            Ngân hàng &amp; Thẻ (
                            {unifiedResults.accounts.length})
                          </span>
                        </div>
                        {unifiedResults.accounts.slice(0, 5).map((acc) => (
                          <button
                            key={`u-acc-${acc.id}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              pushRecentSearch({
                                kind: acc.kind,
                                id: acc.id,
                                label: acc.name,
                                amount: acc.amount,
                                imageUrl: acc.imageUrl,
                              });
                              onSelectPage?.("entity");
                              onSelectEntity?.({
                                kind: acc.kind,
                                id: acc.id,
                                name: acc.name,
                              });
                              onSelectNav("all");
                            }}
                            className="w-full text-left px-1.5 py-1 rounded hover:bg-light-surface-container flex items-center justify-between gap-2 transition-colors"
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <EntityAvatar
                                src={acc.imageUrl}
                                alt={acc.name}
                                fallbackText={acc.name}
                                kind={acc.kind}
                                size="xs"
                              />
                              <span className="font-label text-label-sm text-light-on-surface truncate">
                                {acc.name}
                              </span>
                            </span>
                            <span className="font-label text-[11px] tabular-nums text-light-on-surface-variant shrink-0">
                              {formatVnd(acc.amount)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {unifiedResults.people.length > 0 && (
                      <div className="flex flex-col gap-0.5">
                        <div className="px-1.5 py-0.5 flex items-center gap-1 font-label text-[10px] uppercase tracking-wider text-light-on-surface-variant">
                          <User className="w-3 h-3" aria-hidden="true" />
                          <span>Công nợ ({unifiedResults.people.length})</span>
                        </div>
                        {unifiedResults.people.slice(0, 5).map((p) => (
                          <button
                            key={`u-person-${p.id}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              pushRecentSearch({
                                kind: "person",
                                id: p.id,
                                label: p.name,
                                amount: p.amount,
                                imageUrl: p.imageUrl,
                              });
                              onSelectPage?.("entity");
                              onSelectEntity?.({
                                kind: "person",
                                id: p.id,
                                name: p.name,
                              });
                              onSelectNav("all");
                            }}
                            className="w-full text-left px-1.5 py-1 rounded hover:bg-light-surface-container flex items-center justify-between gap-2 transition-colors"
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <EntityAvatar
                                src={p.imageUrl}
                                alt={p.name}
                                fallbackText={p.name}
                                kind="person"
                                size="xs"
                              />
                              <span className="font-label text-label-sm text-light-on-surface truncate">
                                {p.name}
                              </span>
                            </span>
                            <span className="font-label text-[11px] tabular-nums text-light-on-surface-variant shrink-0">
                              {formatVnd(p.amount)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {unifiedResults.transactions.length > 0 && (
                      <div className="flex flex-col gap-0.5">
                        <div className="px-1.5 py-0.5 flex items-center gap-1 font-label text-[10px] uppercase tracking-wider text-light-on-surface-variant">
                          <Hash className="w-3 h-3" aria-hidden="true" />
                          <span>
                            Giao dịch / UUID (
                            {unifiedResults.transactions.length})
                          </span>
                        </div>
                        {unifiedResults.transactions.slice(0, 6).map((tx) => (
                          <button
                            key={`u-txn-${tx.id}`}
                            type="button"
                            data-testid={`unified-search-txn-${tx.id}`}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              pushRecentSearch({
                                kind: "txn",
                                id: tx.id,
                                label: tx.title,
                                subtitle: `${tx.id.slice(0, 8)} • ${tx.accountName}`,
                                amount: tx.amount,
                                txnHit: tx,
                              });
                              onSelectTransaction?.(tx);
                            }}
                            className="w-full text-left px-1.5 py-1 rounded hover:bg-light-surface-container flex items-center justify-between gap-2 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="font-label text-label-sm text-light-on-surface truncate">
                                {tx.title}
                              </p>
                              <p className="font-mono text-[10px] text-light-on-surface-variant truncate">
                                {tx.id.slice(0, 8)} • {tx.accountName}
                              </p>
                            </div>
                            <span
                              className={`font-label text-[11px] tabular-nums shrink-0 ${
                                tx.amount > 0
                                  ? "text-on-success-container"
                                  : "text-light-on-surface"
                              }`}
                            >
                              {formatVnd(tx.amount, { signed: true })}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* Top Overview Dashboard Entry */}
        <button
          type="button"
          data-testid="nav-page-overview"
          onClick={() => onSelectPage?.("overview")}
          title="Tổng quan (Dashboard)"
          className={`w-full flex items-center ${
            collapsed ? "justify-center px-1.5" : "gap-2 px-2"
          } py-2 rounded font-medium transition-colors ${
            activePage === "overview"
              ? "bg-light-primary text-light-on-primary"
              : "bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
          }`}
        >
          <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!collapsed && (
            <span className="font-label text-label-md truncate">
              Tổng quan (Dashboard)
            </span>
          )}
        </button>

        {/* Dedicated Management Pages */}
        <div className="flex flex-col gap-1 pb-gutter-sm border-b border-light-outline-variant">
          {!collapsed && (
            <p className="px-2 font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant">
              Quản lý
            </p>
          )}
          <button
            type="button"
            data-testid="nav-page-services"
            onClick={() => onSelectPage?.("services")}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors ${
              activePage === "services"
                ? "bg-light-primary text-light-on-primary"
                : "text-light-on-surface hover:bg-light-surface-container"
            }`}
          >
            <Wrench className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && (
              <span className="font-label text-label-md truncate">
                Quản lý Services
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="nav-page-batches"
            onClick={() => onSelectPage?.("batches")}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors ${
              activePage === "batches"
                ? "bg-light-primary text-light-on-primary"
                : "text-light-on-surface hover:bg-light-surface-container"
            }`}
          >
            <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && (
              <span className="font-label text-label-md truncate">
                Quản lý Batch
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="nav-page-settings"
            onClick={() => onSelectPage?.("settings")}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors ${
              activePage === "settings"
                ? "bg-light-primary text-light-on-primary"
                : "text-light-on-surface hover:bg-light-surface-container"
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && (
              <span className="font-label text-label-md truncate">Cài đặt</span>
            )}
          </button>
        </div>

        {/* Dynamic Entity Groups */}
        <nav
          aria-label="Điều hướng tài khoản"
          className="flex flex-col gap-gutter-sm"
        >
          {renderGroup("banks", "Ngân hàng & Hũ", Building2, filtered.banks)}
          {renderGroup("cards", "Thẻ tín dụng", CreditCard, filtered.cards)}
          {renderGroup("people", "Công nợ (People)", Users, filtered.people)}
        </nav>
      </div>

      {/* Footer Settings */}
      <div className="pt-gutter-md border-t border-light-outline-variant">
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center gap-gutter-sm px-2 py-2 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors"
        >
          <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!collapsed && (
            <span className="font-label text-label-md truncate">
              {source === "live" ? "Cấu hình Live DB" : "Kết nối Live DB"}
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}
