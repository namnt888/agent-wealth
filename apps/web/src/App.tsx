"use client";

import { AlertTriangle, ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BalanceAuditModal } from "./components/BalanceAuditModal";
import { BatchesView, type BatchFocusTarget } from "./components/BatchesView";
import { BridgeAuthGate } from "./components/BridgeAuthGate";
import { BridgeSyncModal } from "./components/BridgeSyncModal";
import { CardHeader, type TimeScope } from "./components/CardHeader";
import { CashbackRulesView } from "./components/CashbackRulesView";
import {
  BatchExportModal,
  PersonDebtModal,
  ReceiptPreviewModal,
  TransferTargetModal,
} from "./components/DetailModals";
import { MobileView } from "./components/MobileView";
import { OverviewDashboardView } from "./components/OverviewDashboardView";
import { QuickAddModal } from "./components/QuickAddModal";
import { ReceiptPanel } from "./components/ReceiptPanel";
import { ServicesView } from "./components/ServicesView";
import {
  formatShortcutLabel,
  getSavedSearchShortcut,
  matchesShortcutEvent,
  type SearchShortcutConfig,
  SettingsView,
  SHORTCUT_CHANGE_EVENT,
} from "./components/SettingsView";
import { type ActivePage, Sidebar } from "./components/Sidebar";
import { TabsBar } from "./components/TabsBar";
import { TransactionTable } from "./components/TransactionTable";
import { useFinanceData } from "./hooks/useFinanceData";
import { useMediaQuery } from "./hooks/useMediaQuery";
import type {
  EntitySelection,
  GlobalSearchTxnHit,
  LinkedCardItem,
  TabKey,
  TransactionItem,
  TransactionStatusKey,
} from "./types/finance";
import {
  buildFullUrl,
  buildRoutePath,
  parseRouteFromPathname,
  resolveEntityBySlug,
} from "./utils/urlSlug";

const DEFAULT_FAVICON_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%231d4ed8'/%3E%3Ctext x='50%25' y='55%25' dominant-baseline='middle' text-anchor='middle' fill='%23ffffff' font-family='sans-serif' font-size='26' font-weight='700'%3EFL%3C/text%3E%3C/svg%3E";

function parseTxnIsoDate(tx: TransactionItem): string | null {
  const raw = (tx.dateFull || "").trim();
  if (!raw) return null;
  // DD/MM/YYYY...
  const dmy = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  }
  // YYYY-MM-DD...
  const ymd = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const dd = String(parsed.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }
  return null;
}

export default function App() {
  const {
    cycle,
    setCycle,
    selectedEntity,
    selectEntity,
    data,
    authChecked,
    isAuthenticated,
    isSyncing,
    syncError,
    bridgeConfig,
    forceMock,
    connectLiveBridge,
    signOut,
    switchToMockMode,
    refresh,
  } = useFinanceData();

  const isMobile = useMediaQuery("(max-width: 1023px)");

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return (
        window.localStorage.getItem("finledger_sidebar_collapsed_v1") === "1"
      );
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(
        "finledger_sidebar_collapsed_v1",
        sidebarCollapsed ? "1" : "0",
      );
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);
  const [activePage, setActivePage] = useState<ActivePage>(() => {
    if (typeof window === "undefined") return "entity";
    const parsed = parseRouteFromPathname(window.location.pathname);
    if (parsed && parsed.page !== "entity") return parsed.page;
    return "entity";
  });
  const [navHistory, setNavHistory] = useState<
    Array<{ page: ActivePage; entity: EntitySelection; label: string }>
  >([]);
  const [batchFocus, setBatchFocus] = useState<BatchFocusTarget | null>(null);
  const [selectedLinkedCard, setSelectedLinkedCard] =
    useState<LinkedCardItem | null>(null);
  const sidebarSearchRef = useRef<HTMLInputElement>(null);
  const [searchShortcut, setSearchShortcut] = useState<SearchShortcutConfig>(
    () => getSavedSearchShortcut(),
  );

  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | TransactionStatusKey
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [timeScope, setTimeScope] = useState<TimeScope>("cycle");
  const [singleDate, setSingleDate] = useState<string>("");
  const [rangeStart, setRangeStart] = useState<string>("");
  const [rangeEnd, setRangeEnd] = useState<string>("");
  const initialEntityAppliedRef = useRef(false);

  const [selectedTxnId, setSelectedTxnId] =
    useState<string>("vib-9f4a-4c12-8b21");
  const [isDetailVisible, setIsDetailVisible] = useState(false);
  const [mobileSheetTxn, setMobileSheetTxn] = useState<TransactionItem | null>(
    null,
  );

  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [activePersonKey, setActivePersonKey] = useState<string | null>(null);
  const [activeTargetTxn, setActiveTargetTxn] =
    useState<TransactionItem | null>(null);

  const pushNavHistory = useCallback(() => {
    const label =
      activePage === "overview"
        ? "Tổng quan"
        : activePage === "services"
          ? "Quản lý Services"
          : activePage === "batches"
            ? "Quản lý Batch"
            : activePage === "settings"
              ? "Cài đặt"
              : selectedEntity.name.replace(/^@+/, "").trim();
    setNavHistory((prev) => [
      ...prev.slice(-19),
      { page: activePage, entity: selectedEntity, label },
    ]);
  }, [activePage, selectedEntity]);

  const syncBrowserUrl = useCallback(
    (
      page: ActivePage,
      ent?: Pick<EntitySelection, "kind" | "name"> | null,
      replace = false,
    ) => {
      if (typeof window === "undefined") return;
      const nextPath = buildRoutePath(page, ent);
      const nextUrl = buildFullUrl(nextPath, window.location.search);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl === currentUrl) return;
      if (replace) {
        window.history.replaceState(null, "", nextUrl);
      } else {
        window.history.pushState(null, "", nextUrl);
      }
    },
    [],
  );

  const navigateToPage = useCallback(
    (nextPage: ActivePage, focus?: BatchFocusTarget | null) => {
      if (nextPage === activePage && !focus) return;
      pushNavHistory();
      setBatchFocus(focus ?? null);
      setActivePage(nextPage);
      syncBrowserUrl(nextPage, null);
    },
    [activePage, pushNavHistory, syncBrowserUrl],
  );

  const navigateToEntity = useCallback(
    (ent: EntitySelection) => {
      if (
        activePage === "entity" &&
        selectedEntity.kind === ent.kind &&
        selectedEntity.id === ent.id
      ) {
        return;
      }
      pushNavHistory();
      setActivePage("entity");
      setSelectedLinkedCard(null);
      setActiveTab("all");
      selectEntity(ent);
      syncBrowserUrl("entity", ent);
    },
    [activePage, selectedEntity, pushNavHistory, selectEntity, syncBrowserUrl],
  );

  const handleGoBack = useCallback(() => {
    setNavHistory((prev) => {
      const last = prev[prev.length - 1];
      if (!last) return prev;
      setActivePage(last.page);
      setSelectedLinkedCard(null);
      if (last.page === "entity") {
        selectEntity(last.entity);
        syncBrowserUrl("entity", last.entity);
      } else {
        syncBrowserUrl(last.page, null);
      }
      return prev.slice(0, -1);
    });
  }, [selectEntity, syncBrowserUrl]);

  const handleSelectPerson = useCallback(
    (personName: string) => {
      const cleanName = personName.replace(/^@+/, "").trim();
      const normalized = cleanName.toLowerCase();
      const match = data.navCatalog?.people.find(
        (p) => p.name.trim().toLowerCase() === normalized,
      );
      if (match) {
        navigateToEntity({ kind: "person", id: match.id, name: match.name });
      } else {
        navigateToEntity({ kind: "person", id: cleanName, name: cleanName });
      }
    },
    [data.navCatalog, navigateToEntity],
  );

  const handleSelectAccountByName = useCallback(
    (accountName: string) => {
      const normalized = accountName.trim().toLowerCase();
      if (!normalized) return;
      const allAccounts = [
        ...(data.navCatalog?.banks ?? []),
        ...(data.navCatalog?.cards ?? []),
      ];
      const exact = allAccounts.find(
        (a) => a.name.trim().toLowerCase() === normalized,
      );
      const partial =
        exact ??
        allAccounts.find(
          (a) =>
            a.name.trim().toLowerCase().includes(normalized) ||
            normalized.includes(a.name.trim().toLowerCase()),
        );
      if (partial) {
        navigateToEntity({
          kind: partial.kind,
          id: partial.id,
          name: partial.name,
        });
      }
    },
    [data.navCatalog, navigateToEntity],
  );

  // Global Keyboard Shortcut listener (Cmd/Ctrl+K default) -> focuses unified Sidebar search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (matchesShortcutEvent(e, searchShortcut)) {
        e.preventDefault();
        setSidebarCollapsed(false);
        window.setTimeout(() => {
          sidebarSearchRef.current?.focus();
          sidebarSearchRef.current?.select();
        }, 40);
      }
    };
    const handleShortcutSync = () => {
      setSearchShortcut(getSavedSearchShortcut());
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener(SHORTCUT_CHANGE_EVENT, handleShortcutSync);
    window.addEventListener("storage", handleShortcutSync);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(SHORTCUT_CHANGE_EVENT, handleShortcutSync);
      window.removeEventListener("storage", handleShortcutSync);
    };
  }, [searchShortcut]);

  const handleGlobalSelectTransaction = useCallback(
    (hit: GlobalSearchTxnHit) => {
      setActivePage("entity");
      setSelectedLinkedCard(null);
      setActiveTab("all");
      setStatusFilter("all");
      setTimeScope("cycle");
      const resolvedId =
        hit.accountId ||
        [
          ...(data.navCatalog?.cards ?? []),
          ...(data.navCatalog?.banks ?? []),
        ].find(
          (a) =>
            a.name.trim().toLowerCase() ===
            hit.accountName.trim().toLowerCase(),
        )?.id ||
        hit.accountName;
      const targetEntity: EntitySelection = {
        kind: hit.accountKind,
        id: resolvedId,
        name: hit.accountName,
      };
      selectEntity(targetEntity);
      syncBrowserUrl("entity", targetEntity);
      setSearchQuery(hit.id);
      setSelectedTxnId(hit.id);
      setIsDetailVisible(true);
    },
    [data.navCatalog, selectEntity, syncBrowserUrl],
  );

  // Dynamic Chrome Tab Title & Favicon synced to active entity
  useEffect(() => {
    const cleanEntityName =
      data.summary.entityKind === "person"
        ? data.summary.cardName.replace(/^@+/, "").trim()
        : data.summary.cardName;
    const pageTitle =
      activePage === "overview"
        ? "Tổng quan • FinLedger"
        : activePage === "services"
          ? "Quản lý Services • FinLedger"
          : activePage === "batches"
            ? "Quản lý Batch • FinLedger"
            : activePage === "settings"
              ? "Cài đặt • FinLedger"
              : data.source !== "live" && !forceMock && isSyncing
                ? "FinLedger"
                : `${cleanEntityName} • FinLedger`;
    document.title = pageTitle;

    const iconHref =
      activePage === "entity" && data.summary.imageUrl
        ? data.summary.imageUrl
        : DEFAULT_FAVICON_DATA_URI;

    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    if (link.href !== iconHref) {
      link.href = iconHref;
    }
  }, [
    activePage,
    data.summary.cardName,
    data.summary.entityKind,
    data.summary.imageUrl,
    data.source,
    forceMock,
    isSyncing,
  ]);

  // Clean Name/Slug URL Routing: resolve initial pathname (F5-safe) + legacy /?entity=...
  useEffect(() => {
    if (initialEntityAppliedRef.current || !data.navCatalog) return;

    const parsed = parseRouteFromPathname(window.location.pathname);
    if (parsed) {
      if (parsed.page !== "entity") {
        initialEntityAppliedRef.current = true;
        setActivePage(parsed.page);
        return;
      }
      const resolved = resolveEntityBySlug(
        parsed.kind,
        parsed.slug,
        data.navCatalog,
      );
      if (resolved) {
        initialEntityAppliedRef.current = true;
        setActivePage("entity");
        setSelectedLinkedCard(null);
        setActiveTab("all");
        selectEntity(resolved);
        return;
      }
      // Wait for live navCatalog before falling back or overwriting URL on F5
      if (data.source !== "live" && !forceMock) return;
    }

    // Backward-compatible legacy /?entity=... support
    const rawParam = new URLSearchParams(window.location.search).get("entity");
    if (rawParam) {
      const colonIdx = rawParam.indexOf(":");
      const explicitKind =
        colonIdx > 0 ? rawParam.slice(0, colonIdx).trim().toLowerCase() : null;
      const target = (colonIdx > 0 ? rawParam.slice(colonIdx + 1) : rawParam)
        .replace(/^@+/, "")
        .trim()
        .toLowerCase();
      if (target) {
        const allItems = [
          ...data.navCatalog.banks,
          ...data.navCatalog.cards,
          ...data.navCatalog.people,
        ];
        const kindFiltered =
          explicitKind === "card" ||
          explicitKind === "bank" ||
          explicitKind === "person"
            ? allItems.filter((item) => item.kind === explicitKind)
            : allItems;
        const match =
          kindFiltered.find(
            (item) =>
              item.id.toLowerCase() === target ||
              item.name.replace(/^@+/, "").trim().toLowerCase() === target,
          ) ??
          allItems.find((item) => {
            const clean = item.name.replace(/^@+/, "").trim().toLowerCase();
            return clean.includes(target) || target.includes(clean);
          });
        if (match) {
          const ent: EntitySelection = {
            kind: match.kind,
            id: match.id,
            name:
              match.kind === "person"
                ? match.name.replace(/^@+/, "").trim()
                : match.name,
          };
          initialEntityAppliedRef.current = true;
          setActivePage("entity");
          setSelectedLinkedCard(null);
          setActiveTab("all");
          selectEntity(ent);
          syncBrowserUrl("entity", ent, true);
          return;
        }
        if (data.source !== "live" && !forceMock) return;
      }
    }

    // Only normalize bare `/` or unresolved routes once live catalog is ready (or mock forced)
    if (data.source !== "live" && !forceMock) return;
    initialEntityAppliedRef.current = true;
    syncBrowserUrl(
      activePage,
      activePage === "entity" ? selectedEntity : null,
      true,
    );
  }, [
    data.navCatalog,
    data.source,
    forceMock,
    selectEntity,
    syncBrowserUrl,
    activePage,
    selectedEntity,
  ]);

  // Browser Back / Forward (popstate) sync
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseRouteFromPathname(window.location.pathname);
      if (!parsed) return;
      if (parsed.page !== "entity") {
        setActivePage(parsed.page);
        return;
      }
      const resolved = resolveEntityBySlug(
        parsed.kind,
        parsed.slug,
        data.navCatalog,
      );
      if (resolved) {
        setActivePage("entity");
        setSelectedLinkedCard(null);
        setActiveTab("all");
        selectEntity(resolved);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [data.navCatalog, selectEntity]);

  const accountImageMap = useMemo(() => {
    const map: Record<string, string | null> = {};
    for (const item of [
      ...(data.navCatalog?.banks ?? []),
      ...(data.navCatalog?.cards ?? []),
    ]) {
      const key = item.name.trim().toLowerCase();
      if (key) map[key] = item.imageUrl ?? null;
    }
    return map;
  }, [data.navCatalog]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const targetYear = cycle.slice(0, 4) || "2026";
    return data.transactions.filter((tx) => {
      if (
        activeTab !== "all" &&
        activeTab !== "cashback" &&
        tx.tabGroup !== activeTab
      ) {
        return false;
      }
      if (statusFilter !== "all" && tx.statusKey !== statusFilter) {
        return false;
      }
      if (timeScope !== "cycle") {
        const isoDate = parseTxnIsoDate(tx);
        if (timeScope === "year") {
          if (isoDate && !isoDate.startsWith(targetYear)) return false;
        } else if (timeScope === "single" && singleDate) {
          if (isoDate !== singleDate) return false;
        } else if (timeScope === "range") {
          if (rangeStart && rangeEnd) {
            const [minD, maxD] =
              rangeStart <= rangeEnd
                ? [rangeStart, rangeEnd]
                : [rangeEnd, rangeStart];
            if (!isoDate || isoDate < minD || isoDate > maxD) return false;
          } else if (rangeStart) {
            if (isoDate !== rangeStart) return false;
          } else if (rangeEnd) {
            if (isoDate !== rangeEnd) return false;
          }
        }
      }
      if (q) {
        return (
          tx.title.toLowerCase().includes(q) ||
          tx.shop.toLowerCase().includes(q) ||
          tx.debtor.toLowerCase().includes(q) ||
          tx.id.toLowerCase().includes(q) ||
          tx.note.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    data.transactions,
    activeTab,
    statusFilter,
    searchQuery,
    timeScope,
    cycle,
    singleDate,
    rangeStart,
    rangeEnd,
  ]);

  const selectedTransaction = useMemo(() => {
    return (
      data.transactions.find((t) => t.id === selectedTxnId) ??
      filteredTransactions[0] ??
      data.transactions[0] ??
      null
    );
  }, [data.transactions, filteredTransactions, selectedTxnId]);

  const pendingBatchCount = useMemo(
    () =>
      data.transactions.filter((t) => t.statusKey === "pending_batch").length,
    [data.transactions],
  );

  const hasActiveFilters =
    (activeTab !== "all" && activeTab !== "cashback") ||
    statusFilter !== "all" ||
    searchQuery.trim().length > 0 ||
    timeScope !== "cycle";

  const handleResetFilters = () => {
    setActiveTab("all");
    setStatusFilter("all");
    setSearchQuery("");
    setTimeScope("cycle");
    setSingleDate("");
    setRangeStart("");
    setRangeEnd("");
  };

  const accountNames = useMemo(
    () =>
      [
        ...(data.navCatalog?.cards ?? []),
        ...(data.navCatalog?.banks ?? []),
      ].map((a) => a.name),
    [data.navCatalog],
  );

  const personNames = useMemo(
    () => (data.navCatalog?.people ?? []).map((p) => p.name),
    [data.navCatalog],
  );

  // Wait for initial HttpOnly session check before flashing auth gate
  if (!forceMock && !authChecked) {
    return (
      <div className="min-h-screen bg-light-background flex items-center justify-center p-gutter-xl">
        <div className="inline-flex items-center gap-3 px-4 py-3 rounded-md border border-light-outline-variant bg-light-surface shadow-sm text-body-md text-light-on-surface-variant">
          <span className="w-4 h-4 rounded-full border-2 border-light-primary border-t-transparent animate-spin" />
          <span>Đang kiểm tra phiên đăng nhập...</span>
        </div>
      </div>
    );
  }

  // Require HttpOnly API session login when running live (outside ?mock=1)
  if (!forceMock && !isAuthenticated) {
    return (
      <BridgeAuthGate
        defaultUrl={bridgeConfig.bridgeUrl}
        isSyncing={isSyncing}
        syncError={syncError}
        onUnlock={async (cfg) => {
          await connectLiveBridge(cfg);
        }}
      />
    );
  }

  return (
    <>
      {isMobile ? (
        <MobileView
          data={data}
          cycle={cycle}
          onChangeCycle={setCycle}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          statusFilter={statusFilter}
          onChangeStatusFilter={setStatusFilter}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          filteredTransactions={filteredTransactions}
          sheetTransaction={mobileSheetTxn}
          onOpenSheet={(tx) => {
            setSelectedTxnId(tx.id);
            setMobileSheetTxn(tx);
          }}
          onCloseSheet={() => setMobileSheetTxn(null)}
          onOpenSyncModal={() => setSyncModalOpen(true)}
          onOpenBatchModal={() => setBatchModalOpen(true)}
          onOpenReceiptModal={() => setReceiptModalOpen(true)}
          onOpenQuickAdd={() => setQuickAddOpen(true)}
          onOpenAudit={() => setAuditModalOpen(true)}
          onSelectEntity={navigateToEntity}
          accountNames={accountNames}
          personNames={personNames}
          isSyncing={isSyncing}
        />
      ) : (
        <div className="min-h-screen flex bg-light-background text-light-on-background">
          <Sidebar
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
            activeTab={activeTab}
            onSelectNav={(tab) => setActiveTab(tab)}
            onOpenSettings={() => setSyncModalOpen(true)}
            searchShortcutLabel={formatShortcutLabel(searchShortcut)}
            searchInputRef={sidebarSearchRef}
            navCatalog={data.navCatalog}
            allTransactions={data.allTransactions ?? data.transactions}
            selectedEntity={selectedEntity}
            onSelectEntity={navigateToEntity}
            onSelectTransaction={handleGlobalSelectTransaction}
            activePage={activePage}
            onSelectPage={(page) => navigateToPage(page)}
            source={data.source}
          />

          <div className="flex-1 min-w-0 flex flex-col">
            {navHistory.length > 0 && (
              <div className="bg-light-surface-container-low border-b border-light-outline-variant px-gutter-xl py-1.5 flex items-center justify-between">
                <button
                  type="button"
                  data-testid="btn-nav-back"
                  onClick={handleGoBack}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface hover:bg-light-surface-container text-label-md font-label text-light-on-surface transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Quay lại {navHistory[navHistory.length - 1]?.label}
                  </span>
                </button>
              </div>
            )}
            {syncError && (
              <div
                role="alert"
                data-testid="sync-error-banner"
                className="bg-light-error-container text-light-on-error-container border-b border-light-error/30 px-gutter-xl py-2.5 flex items-center justify-between gap-gutter-md"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle
                    className="w-4 h-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-label text-label-md truncate">
                    Không thể đồng bộ Live Bridge: {syncError}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(true)}
                  className="shrink-0 px-3 py-1 rounded bg-light-surface text-light-on-surface border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low transition-colors"
                >
                  Cấu hình Live DB
                </button>
              </div>
            )}

            {activePage === "overview" ? (
              <main className="flex-1 p-gutter-xl">
                <OverviewDashboardView
                  data={data}
                  onSelectEntity={navigateToEntity}
                  onSelectPage={(page: "services" | "batches") =>
                    navigateToPage(page)
                  }
                  onSelectTxn={(tx: TransactionItem) => {
                    setStatusFilter("all");
                    setTimeScope("cycle");
                    const acctName = (
                      tx.accountName ||
                      tx.fromAccountName ||
                      ""
                    ).trim();
                    if (acctName) {
                      handleSelectAccountByName(acctName);
                    }
                    setSearchQuery("");
                    setSelectedTxnId(tx.id);
                    setIsDetailVisible(true);
                  }}
                />
              </main>
            ) : activePage === "services" ? (
              <main className="flex-1 p-gutter-xl">
                <ServicesView
                  services={data.services ?? []}
                  subscriptions={data.subscriptions ?? []}
                  onSelectPerson={handleSelectPerson}
                  onSelectAccount={handleSelectAccountByName}
                />
              </main>
            ) : activePage === "batches" ? (
              <main className="flex-1 p-gutter-xl">
                <BatchesView
                  batches={data.batches ?? []}
                  autopayCycles={data.autopayCycles ?? []}
                  initialFocus={batchFocus}
                  {...({
                    onSelectAccount: handleSelectAccountByName,
                    accountImageMap,
                  } as Record<string, unknown>)}
                />
              </main>
            ) : activePage === "settings" ? (
              <main className="flex-1 p-gutter-xl">
                <SettingsView
                  onShortcutChange={setSearchShortcut}
                  accountNames={accountNames}
                  personNames={personNames}
                />
              </main>
            ) : data.source !== "live" && !forceMock && isSyncing ? (
              <main className="flex-1 flex items-center justify-center p-gutter-xl">
                <div className="inline-flex items-center gap-3 px-4 py-3 rounded-md border border-light-outline-variant bg-light-surface shadow-sm text-body-md text-light-on-surface-variant">
                  <span className="w-4 h-4 rounded-full border-2 border-light-primary border-t-transparent animate-spin" />
                  <span>Đang tải dữ liệu...</span>
                </div>
              </main>
            ) : (
              <>
                <CardHeader
                  data={data}
                  selectedLinkedCard={selectedLinkedCard}
                  onSelectLinkedCard={setSelectedLinkedCard}
                  isSyncing={isSyncing}
                  onOpenSyncModal={() => setSyncModalOpen(true)}
                  onOpenBatchModal={() => setBatchModalOpen(true)}
                  onOpenQuickAdd={() => setQuickAddOpen(true)}
                  onOpenAudit={() => setAuditModalOpen(true)}
                  onOpenPendingBatch={() =>
                    navigateToPage("batches", {
                      accountName: data.summary.cardName,
                      cycleMonth: cycle,
                    })
                  }
                />

                <TabsBar
                  activeTab={activeTab}
                  onChangeTab={setActiveTab}
                  statusFilter={statusFilter}
                  onChangeStatusFilter={setStatusFilter}
                  entityKind={data.summary.entityKind}
                />

                <main className="flex-1 flex items-start gap-gutter-xl p-gutter-xl min-w-0 overflow-x-clip">
                  <div className="flex-1 min-w-0 transition-all duration-300 ease-out">
                    {activeTab === "cashback" ? (
                      <CashbackRulesView
                        cashback={data.cashback}
                        transactions={data.transactions}
                        allCycles={data.availableCycles}
                        selectedScope={timeScope === "year" ? "year" : cycle}
                        onChangeScope={(scope) => {
                          if (scope === "year") {
                            setTimeScope("year");
                          } else {
                            setTimeScope("cycle");
                            setCycle(scope);
                          }
                        }}
                        onSelectTransaction={(tx) => {
                          setSelectedTxnId(tx.id);
                          setIsDetailVisible(true);
                        }}
                      />
                    ) : (
                      <TransactionTable
                        transactions={filteredTransactions}
                        totalUnfilteredCount={
                          data.summary.totalTransactionCount
                        }
                        selectedId={selectedTransaction?.id ?? null}
                        onSelectTransaction={(tx) => {
                          if (selectedTransaction?.id === tx.id) {
                            setIsDetailVisible((prev) => !prev);
                          } else {
                            setSelectedTxnId(tx.id);
                            setIsDetailVisible(true);
                          }
                        }}
                        searchQuery={searchQuery}
                        onSearchChange={setSearchQuery}
                        isDetailVisible={isDetailVisible}
                        onToggleDetail={() =>
                          setIsDetailVisible((prev) => !prev)
                        }
                        people={data.people}
                        onOpenPersonModal={(key) => setActivePersonKey(key)}
                        onOpenTargetModal={(tx) => setActiveTargetTxn(tx)}
                        onSelectPerson={handleSelectPerson}
                        onSelectAccountByName={handleSelectAccountByName}
                        onResetFilters={handleResetFilters}
                        hasActiveFilters={hasActiveFilters}
                        entityKind={data.summary.entityKind}
                        activeTab={activeTab}
                        hasDateFilter={timeScope !== "cycle"}
                        hasStatusFilter={statusFilter !== "all"}
                        hasTabFilter={activeTab !== "all"}
                        cycle={cycle}
                        availableCycles={data.availableCycles}
                        onChangeCycle={setCycle}
                        timeScope={timeScope}
                        onChangeTimeScope={setTimeScope}
                        singleDate={singleDate}
                        onChangeSingleDate={setSingleDate}
                        rangeStart={rangeStart}
                        onChangeRangeStart={setRangeStart}
                        rangeEnd={rangeEnd}
                        onChangeRangeEnd={setRangeEnd}
                      />
                    )}
                  </div>

                  <div
                    className={`shrink-0 transition-all duration-300 ease-out overflow-hidden ${
                      isDetailVisible && selectedTransaction
                        ? "w-[380px] opacity-100 translate-x-0 visible"
                        : "w-0 opacity-0 translate-x-4 pointer-events-none invisible -ml-gutter-xl"
                    }`}
                    aria-hidden={!(isDetailVisible && selectedTransaction)}
                  >
                    {selectedTransaction && (
                      <div className="w-[380px]">
                        <ReceiptPanel
                          transaction={selectedTransaction}
                          people={data.people}
                          onClose={() => setIsDetailVisible(false)}
                          onOpenPersonModal={(key) => setActivePersonKey(key)}
                          onOpenTargetModal={(tx) => setActiveTargetTxn(tx)}
                          onOpenReceiptModal={() => setReceiptModalOpen(true)}
                          onRefundConfirmed={() => {
                            void refresh();
                          }}
                        />
                      </div>
                    )}
                  </div>
                </main>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      <BridgeSyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        config={bridgeConfig}
        source={data.source}
        lastSyncedAt={data.lastSyncedAt}
        syncError={syncError}
        forceMock={forceMock}
        isSyncing={isSyncing}
        onSaveAndSync={connectLiveBridge}
        onSwitchToMock={switchToMockMode}
        onSignOut={signOut}
      />

      <QuickAddModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onSuccess={() => {
          void refresh();
        }}
      />

      <BalanceAuditModal
        open={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
        onAliasSaved={() => {
          void refresh();
        }}
      />

      <PersonDebtModal
        person={activePersonKey ? (data.people[activePersonKey] ?? null) : null}
        onClose={() => setActivePersonKey(null)}
      />

      <TransferTargetModal
        transaction={activeTargetTxn}
        onClose={() => setActiveTargetTxn(null)}
      />

      <ReceiptPreviewModal
        transaction={mobileSheetTxn ?? selectedTransaction}
        open={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
      />

      <BatchExportModal
        open={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        cycle={cycle}
        pendingCount={pendingBatchCount}
      />
    </>
  );
}
