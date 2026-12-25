import {
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  Copy,
  CreditCard,
  Home,
  Percent,
  RefreshCw,
  Scale,
  Search,
  Send,
  Settings,
  Sparkles,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import type {
  CardDashboardData,
  EntitySelection,
  TabKey,
  TransactionItem,
  TransactionStatusKey,
} from "../types/finance";
import { formatCompactMillions, formatVnd } from "../utils/format";
import { CashbackRulesView } from "./CashbackRulesView";
import {
  StatusPill,
  TimelineIconBadge,
  TransactionIcon,
  VibMaxCardThumb,
} from "./Icons";
import { SettingsView } from "./SettingsView";

interface MobileViewProps {
  data: CardDashboardData;
  cycle: string;
  onChangeCycle: (cycle: string) => void;
  activeTab: TabKey;
  onChangeTab: (tab: TabKey) => void;
  statusFilter: "all" | TransactionStatusKey;
  onChangeStatusFilter: (status: "all" | TransactionStatusKey) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  filteredTransactions: TransactionItem[];
  sheetTransaction: TransactionItem | null;
  onOpenSheet: (tx: TransactionItem) => void;
  onCloseSheet: () => void;
  onOpenSyncModal: () => void;
  onOpenBatchModal: () => void;
  onOpenReceiptModal: () => void;
  onOpenQuickAdd?: () => void;
  onOpenAudit?: () => void;
  onSelectEntity?: (entity: EntitySelection) => void;
  accountNames?: string[];
  personNames?: string[];
  isSyncing: boolean;
}

export function MobileView({
  data,
  cycle,
  onChangeCycle,
  activeTab,
  onChangeTab,
  statusFilter,
  onChangeStatusFilter,
  searchQuery,
  onSearchChange,
  filteredTransactions,
  sheetTransaction,
  onOpenSheet,
  onCloseSheet,
  onOpenSyncModal,
  onOpenBatchModal,
  onOpenReceiptModal,
  onOpenQuickAdd,
  onOpenAudit,
  onSelectEntity,
  accountNames = [],
  personNames = [],
  isSyncing,
}: MobileViewProps) {
  const { summary, availableCycles, cashback } = data;
  const [copied, setCopied] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleCopyUuid = (id: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(id).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1000);
  };

  return (
    <div className="min-h-screen max-w-[430px] mx-auto bg-light-background flex flex-col pb-24 relative">
      {/* Top Header */}
      <header className="px-gutter-lg pt-gutter-lg pb-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            aria-label="Quay lại"
            onClick={() => onChangeTab("all")}
            className="w-9 h-9 rounded-full bg-light-surface border border-light-outline-variant flex items-center justify-center shrink-0"
          >
            <ChevronLeft
              className="w-4 h-4 text-light-on-surface"
              aria-hidden="true"
            />
          </button>
          <VibMaxCardThumb size="sm" />
          <div className="min-w-0">
            <h1
              data-testid="card-header-title"
              className="font-title text-title-lg text-light-on-surface"
            >
              {summary.cardName}
            </h1>
            <p className="font-label text-label-sm text-light-on-surface-variant truncate">
              {summary.tierBadge}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs shrink-0">
          <button
            type="button"
            data-testid="mobile-btn-settings"
            aria-label="Cài đặt và Alias"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${
              settingsOpen
                ? "bg-light-primary text-light-on-primary border-light-primary"
                : "bg-light-surface text-light-on-surface border-light-outline-variant"
            }`}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Thông báo"
            onClick={onOpenSyncModal}
            className="w-9 h-9 rounded-full bg-light-surface border border-light-outline-variant flex items-center justify-center shrink-0 relative"
          >
            <Bell
              className="w-4 h-4 text-light-on-surface"
              aria-hidden="true"
            />
            <span className="w-2 h-2 rounded-full bg-batch absolute top-2 right-2" />
          </button>
        </div>
      </header>

      {settingsOpen ? (
        <section className="px-gutter-lg mt-gutter-sm flex flex-col gap-gutter-md">
          {data.navCatalog && onSelectEntity && (
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                Chuyển tài khoản
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[...data.navCatalog.cards, ...data.navCatalog.banks].map(
                  (item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectEntity({
                          kind: item.kind,
                          id: item.id,
                          name: item.name,
                        });
                        setSettingsOpen(false);
                      }}
                      className="px-2.5 py-1 rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm"
                    >
                      {item.name}
                    </button>
                  ),
                )}
              </div>
            </div>
          )}
          <SettingsView accountNames={accountNames} personNames={personNames} />
        </section>
      ) : (
        <>
          {/* Compact Top Summary Card */}
          <section className="px-gutter-lg">
            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Khả dụng còn lại
                </span>
                <div className="relative inline-flex items-center">
                  <Calendar
                    className="w-3 h-3 text-light-on-surface-variant absolute left-2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <select
                    data-testid="cycle-selector"
                    aria-label="Chọn kỳ sao kê"
                    value={cycle}
                    onChange={(e) => onChangeCycle(e.target.value)}
                    className="appearance-none pl-6 pr-3 py-0.5 rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm tabular-nums"
                  >
                    {availableCycles.map((c) => (
                      <option key={c.id} value={c.id}>
                        Kỳ {c.id}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p
                data-testid="kpi-available"
                className="font-display text-display-lg-mobile text-on-success-container tabular-nums"
              >
                {formatVnd(summary.availableBalance)}
              </p>

              <div className="grid grid-cols-3 gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <div data-testid="kpi-debt">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Dư nợ
                  </p>
                  <p className="font-label text-label-md text-light-on-surface tabular-nums">
                    {formatCompactMillions(summary.currentDebt)}
                  </p>
                </div>
                <div data-testid="kpi-cashback">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Cashback
                  </p>
                  <p className="font-label text-label-md text-on-success-container tabular-nums">
                    {formatVnd(summary.cashbackEarned, {
                      signed: true,
                      suffix: false,
                    })}
                  </p>
                </div>
                <div data-testid="kpi-lent">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Quẹt hộ
                  </p>
                  <p className="font-label text-label-md text-light-error tabular-nums">
                    {formatCompactMillions(summary.lentTotal, true)}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Quick Action Icon Row */}
          <section className="px-gutter-lg mt-gutter-lg">
            <div className="grid grid-cols-4 gap-gutter-sm">
              <button
                type="button"
                data-testid="btn-quick-add"
                onClick={onOpenQuickAdd}
                className="flex flex-col items-center gap-gutter-xs"
              >
                <span className="w-11 h-11 rounded-full bg-batch-container border border-batch/20 flex items-center justify-center">
                  <Sparkles
                    className="w-4 h-4 text-on-batch-container"
                    aria-hidden="true"
                  />
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Quick Add
                </span>
              </button>

              <button
                type="button"
                data-testid="btn-balance-audit"
                onClick={onOpenAudit}
                className="flex flex-col items-center gap-gutter-xs"
              >
                <span className="w-11 h-11 rounded-full bg-light-surface border border-light-outline-variant flex items-center justify-center">
                  <Scale
                    className="w-4 h-4 text-light-on-surface"
                    aria-hidden="true"
                  />
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Đối soát
                </span>
              </button>

              <button
                type="button"
                data-testid="btn-sync-live"
                onClick={onOpenSyncModal}
                className="flex flex-col items-center gap-gutter-xs"
              >
                <span className="w-11 h-11 rounded-full bg-light-surface border border-light-outline-variant flex items-center justify-center">
                  <RefreshCw
                    className={`w-4 h-4 text-light-on-surface ${isSyncing ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Sync Live
                </span>
              </button>

              <button
                type="button"
                data-testid="btn-batch-export"
                onClick={onOpenBatchModal}
                className="flex flex-col items-center gap-gutter-xs"
              >
                <span className="w-11 h-11 rounded-full bg-light-surface border border-light-outline-variant flex items-center justify-center">
                  <Send
                    className="w-4 h-4 text-light-on-surface"
                    aria-hidden="true"
                  />
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Xuất Batch
                </span>
              </button>
            </div>
          </section>

          {/* Main Mobile Content */}
          {activeTab === "cashback" ? (
            <section className="px-gutter-lg mt-gutter-xl">
              <CashbackRulesView cashback={cashback} />
            </section>
          ) : (
            <section className="px-gutter-lg mt-gutter-xl flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-md text-light-on-surface">
                  Hoạt động giao dịch
                </h2>
                <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                  {filteredTransactions.length} /{" "}
                  {summary.totalTransactionCount}
                </span>
              </div>

              {/* Compact Search + Status Filter */}
              <div className="flex items-center gap-gutter-sm">
                <div className="flex-1 relative">
                  <Search
                    className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    data-testid="txn-search-input"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Tìm shop, @người..."
                    className="w-full pl-9 pr-3 py-gutter-sm rounded bg-light-surface border border-light-outline-variant text-body-sm font-body text-light-on-surface"
                  />
                </div>
                <select
                  data-testid="txn-status-filter"
                  aria-label="Lọc trạng thái"
                  value={statusFilter}
                  onChange={(e) =>
                    onChangeStatusFilter(
                      e.target.value as "all" | TransactionStatusKey,
                    )
                  }
                  className="py-gutter-sm px-gutter-sm rounded bg-light-surface border border-light-outline-variant text-label-md font-label text-light-on-surface"
                >
                  <option value="all">Tất cả</option>
                  <option value="lent">Quẹt hộ</option>
                  <option value="waiting_refund">Chờ hoàn</option>
                  <option value="pending_batch">Chờ trả Batch</option>
                  <option value="locked">Đã đối soát</option>
                  <option value="posted">Hoàn tất</option>
                </select>
              </div>

              {/* Stacked Activity Cards */}
              {filteredTransactions.length === 0 ? (
                <div
                  data-testid="txn-empty-state"
                  className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl text-center"
                >
                  <p className="font-title text-title-sm text-light-on-surface">
                    Không có giao dịch phù hợp
                  </p>
                </div>
              ) : (
                <div
                  data-testid="txn-list"
                  className="flex flex-col gap-gutter-sm"
                >
                  {filteredTransactions.map((tx) => {
                    const amtColor =
                      tx.amount > 0
                        ? "text-on-success-container"
                        : "text-light-error";
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        data-testid={`txn-row-${tx.id}`}
                        onClick={() => onOpenSheet(tx)}
                        className="w-full text-left bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex items-center justify-between gap-gutter-md hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change"
                      >
                        <div className="flex items-center gap-gutter-md min-w-0">
                          <div className="w-10 h-10 rounded bg-light-surface-container flex items-center justify-center shrink-0 text-light-on-surface">
                            <TransactionIcon
                              icon={tx.icon}
                              className="w-5 h-5"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-title text-title-sm text-light-on-surface truncate">
                              {tx.title}
                            </p>
                            <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                              {(tx.dateShort.split("•")[0] ?? "").trim()} •{" "}
                              {tx.debtor} • Back {tx.backRate}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 flex flex-col items-end gap-gutter-xs">
                          <p
                            className={`font-title text-title-sm ${amtColor} tabular-nums`}
                          >
                            {formatVnd(tx.amount, {
                              signed: true,
                              suffix: false,
                            })}
                          </p>
                          <StatusPill
                            statusKey={tx.statusKey}
                            label={tx.statusLabel}
                            compact
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Bottom Navigation Bar */}
      <nav
        aria-label="Điều hướng dưới"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-light-surface border-t border-light-outline-variant px-gutter-lg py-gutter-sm z-20"
      >
        <div className="grid grid-cols-4 gap-gutter-xs">
          <button
            type="button"
            onClick={() => onChangeTab("all")}
            className="flex flex-col items-center gap-gutter-xs py-gutter-xs text-light-on-surface-variant"
          >
            <Home className="w-5 h-5" aria-hidden="true" />
            <span className="font-label text-label-sm">Home</span>
          </button>
          <button
            type="button"
            aria-current={
              activeTab !== "cashback" && activeTab !== "lent"
                ? "page"
                : undefined
            }
            onClick={() => onChangeTab("all")}
            className={`flex flex-col items-center gap-gutter-xs py-gutter-xs ${
              activeTab !== "cashback" && activeTab !== "lent"
                ? "text-light-on-surface"
                : "text-light-on-surface-variant"
            }`}
          >
            <CreditCard className="w-5 h-5" aria-hidden="true" />
            <span className="font-label text-label-sm">Cards</span>
          </button>
          <button
            type="button"
            aria-current={activeTab === "cashback" ? "page" : undefined}
            onClick={() => onChangeTab("cashback")}
            className={`flex flex-col items-center gap-gutter-xs py-gutter-xs ${
              activeTab === "cashback"
                ? "text-light-on-surface"
                : "text-light-on-surface-variant"
            }`}
          >
            <Percent className="w-5 h-5" aria-hidden="true" />
            <span className="font-label text-label-sm">Cashback</span>
          </button>
          <button
            type="button"
            aria-current={activeTab === "lent" ? "page" : undefined}
            onClick={() => onChangeTab("lent")}
            className={`flex flex-col items-center gap-gutter-xs py-gutter-xs ${
              activeTab === "lent"
                ? "text-light-on-surface"
                : "text-light-on-surface-variant"
            }`}
          >
            <Users className="w-5 h-5" aria-hidden="true" />
            <span className="font-label text-label-sm">Debts</span>
          </button>
        </div>
      </nav>

      {/* Slide-up Receipt & Timeline Bottom Sheet */}
      {sheetTransaction && (
        <div
          role="presentation"
          className="fixed inset-0 bg-light-on-surface/35 z-30 flex items-end justify-center"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseSheet();
          }}
        >
          <div
            data-testid="receipt-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sheet-title"
            className="w-full max-w-[430px] bg-light-surface border-t border-light-outline-variant rounded-t-xl p-gutter-lg flex flex-col gap-gutter-md max-h-[75vh] overflow-y-auto shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
          >
            {/* Drag Handle */}
            <div className="flex justify-center">
              <span className="w-10 h-1 rounded-full bg-light-outline-variant" />
            </div>

            {/* Sheet Header */}
            <div className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
              <div className="flex items-center gap-gutter-md min-w-0">
                <div className="w-10 h-10 rounded bg-light-surface-container flex items-center justify-center shrink-0 text-light-on-surface">
                  <TransactionIcon
                    icon={sheetTransaction.icon}
                    className="w-5 h-5"
                  />
                </div>
                <div className="min-w-0">
                  <h3
                    id="sheet-title"
                    className="font-title text-title-md text-light-on-surface"
                  >
                    {sheetTransaction.title}
                  </h3>
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    {sheetTransaction.category} • {sheetTransaction.debtor} •{" "}
                    {sheetTransaction.dateFull}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseSheet}
                aria-label="Đóng chi tiết"
                className="w-8 h-8 rounded-full bg-light-surface-container flex items-center justify-center shrink-0"
              >
                <X
                  className="w-4 h-4 text-light-on-surface"
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* UUID row */}
            <div className="flex items-center justify-between text-body-sm">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Mã UUID
              </span>
              <div className="flex items-center gap-gutter-xs">
                <code
                  data-testid="receipt-uuid"
                  className="font-mono text-mono-sm text-light-on-surface"
                >
                  {sheetTransaction.id}
                </code>
                <button
                  type="button"
                  data-testid="receipt-copy-uuid"
                  onClick={() => handleCopyUuid(sheetTransaction.id)}
                  aria-label="Sao chép mã UUID"
                  className={`p-gutter-xs rounded ${
                    copied
                      ? "bg-success-container text-on-success-container"
                      : "hover:bg-light-surface-container text-light-on-surface-variant"
                  }`}
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Receipt & Cashback Breakdown */}
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Số tiền gốc
                </span>
                <span className="font-body text-body-sm text-light-on-surface tabular-nums">
                  {formatVnd(sheetTransaction.originalAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Chia Cashback ({sheetTransaction.backRate})
                </span>
                <span className="font-body text-body-sm text-on-success-container tabular-nums">
                  {formatVnd(sheetTransaction.cashbackAmount)}
                </span>
              </div>
              <div className="border-t border-light-outline-variant my-gutter-xs" />
              <div className="flex items-center justify-between">
                <span className="font-title text-title-sm text-light-on-surface">
                  Final Price
                </span>
                <span
                  data-testid="receipt-final-price"
                  className="font-title text-title-md text-light-on-surface tabular-nums"
                >
                  {formatVnd(sheetTransaction.finalPrice, {
                    signed: sheetTransaction.amount > 0,
                  })}
                </span>
              </div>
            </div>

            {/* Timeline */}
            <div className="flex flex-col gap-gutter-sm">
              <h4 className="font-title text-title-sm text-light-on-surface">
                Luồng xử lý (Timeline)
              </h4>
              <ol
                data-testid="receipt-timeline"
                className="flex flex-col gap-gutter-sm"
              >
                {sheetTransaction.timeline.map((step) => (
                  <li key={step.id} className="flex items-center gap-gutter-sm">
                    <TimelineIconBadge
                      tone={step.tone}
                      icon={step.icon}
                      small
                    />
                    <span className="font-body text-body-sm text-light-on-surface">
                      {step.title}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={onCloseSheet}
                className="flex-1 py-gutter-sm px-gutter-md rounded border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-lg"
              >
                Sửa giao dịch
              </button>
              <button
                type="button"
                onClick={onOpenReceiptModal}
                className="flex-1 py-gutter-sm px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Mở ảnh hóa đơn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
