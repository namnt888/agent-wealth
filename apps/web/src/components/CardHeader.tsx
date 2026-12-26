import {
  AlertTriangle,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Info,
  Lock,
  Package,
  Percent,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import type { CardDashboardData, LinkedCardItem } from "../types/finance";
import { formatVnd } from "../utils/format";
import { buildFullUrl, buildRoutePath } from "../utils/urlSlug";
import { EntityAvatar } from "./ui/EntityAvatar";

export type TimeScope = "cycle" | "year" | "single" | "range";

function formatCardTierLabel(rawBadge: string): string {
  const firstPart = ((rawBadge || "").split("•")[0] ?? "").trim();
  if (!firstPart) return "";
  if (/elite/i.test(firstPart)) return "Gói Elite";
  if (/plus/i.test(firstPart)) return "Gói Plus";
  if (/standard/i.test(firstPart)) return "Gói Standard";
  return firstPart.replace(/_/g, " ");
}

function parseDayFromBadge(
  rawBadge: string,
  prefix: "SK" | "Hạn",
): number | null {
  const regex = prefix === "SK" ? /SK\s*(\d+)/i : /Hạn\s*(\d+)/i;
  const match = (rawBadge || "").match(regex);
  return match ? Number(match[1]) : null;
}

function computeDaysUntilDueDay(dueDay: number): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), now.getMonth(), dueDay);
  if (target < today) {
    target = new Date(now.getFullYear(), now.getMonth() + 1, dueDay);
  }
  const diffMs = target.getTime() - today.getTime();
  return Math.max(0, Math.round(diffMs / 86400000));
}

interface CardHeaderProps {
  data: CardDashboardData;
  selectedLinkedCard: LinkedCardItem | null;
  onSelectLinkedCard: (card: LinkedCardItem | null) => void;
  isSyncing: boolean;
  onOpenSyncModal: () => void;
  onOpenBatchModal: () => void;
  onOpenQuickAdd?: () => void;
  onOpenAudit?: () => void;
  onOpenPendingBatch?: () => void;
}

export function CardHeader({
  data,
  selectedLinkedCard,
  onSelectLinkedCard,
  isSyncing,
  onOpenSyncModal,
  onOpenBatchModal,
  onOpenQuickAdd,
  onOpenAudit,
  onOpenPendingBatch,
}: CardHeaderProps) {
  const { summary, linkedCards, source } = data;
  const [copiedId, setCopiedId] = useState(false);

  const displayName =
    summary.entityKind === "person"
      ? summary.cardName.replace(/^@+/, "").trim()
      : summary.cardName;
  const entityIdToCopy = summary.entityId || displayName;

  const handleCopyEntityId = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(entityIdToCopy).catch(() => {});
    }
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1200);
  };

  return (
    <header className="bg-light-surface border-b border-light-outline-variant px-gutter-xl py-gutter-lg">
      {/* Top Title & Actions */}
      <div className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <EntityAvatar
              src={summary.imageUrl}
              alt={displayName}
              fallbackText={displayName}
              size="md"
              kind={summary.entityKind ?? "card"}
            />
            <h1
              data-testid="card-header-title"
              className="font-headline text-headline-lg text-light-on-surface"
            >
              {displayName}
            </h1>
            <button
              type="button"
              data-testid="btn-copy-entity-id"
              onClick={handleCopyEntityId}
              title={`Sao chép ID: ${entityIdToCopy}`}
              aria-label={`Sao chép ID ${entityIdToCopy}`}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-label-sm font-label transition-colors ${
                copiedId
                  ? "bg-success-container text-on-success-container border-success/40"
                  : "bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container hover:text-light-on-surface"
              }`}
            >
              {copiedId ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedId ? "Đã copy ID" : "Copy ID"}</span>
            </button>

            {!summary.entityKind || summary.entityKind === "card" ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {formatCardTierLabel(summary.tierBadge) && (
                  <span
                    data-testid="card-tier-pill"
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm font-medium bg-indigo-50 text-indigo-700 border border-indigo-200"
                  >
                    {formatCardTierLabel(summary.tierBadge)}
                  </span>
                )}
                {(summary.statementDay > 0 ||
                  parseDayFromBadge(summary.tierBadge, "SK")) && (
                  <span
                    data-testid="card-statement-pill"
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm font-medium bg-slate-100 text-slate-700 border border-slate-200 tabular-nums"
                  >
                    SK{" "}
                    {summary.statementDay > 0
                      ? summary.statementDay
                      : parseDayFromBadge(summary.tierBadge, "SK")}
                  </span>
                )}
                {(() => {
                  const resolvedDueDay =
                    summary.dueDay > 0
                      ? summary.dueDay
                      : parseDayFromBadge(summary.tierBadge, "Hạn");
                  if (!resolvedDueDay) return null;
                  const daysRemain = computeDaysUntilDueDay(resolvedDueDay);
                  const remainLabel =
                    daysRemain === 0 ? "Hôm nay" : `còn ${daysRemain} ngày`;
                  return (
                    <span
                      data-testid="card-due-pill"
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-label-sm font-medium border tabular-nums ${
                        daysRemain <= 3
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      <span>Hạn {resolvedDueDay}</span>
                      <span className="opacity-60">•</span>
                      <span className="font-semibold">{remainLabel}</span>
                    </span>
                  );
                })()}
              </div>
            ) : (
              <span className="font-label text-label-md text-light-on-surface-variant bg-light-surface-container px-gutter-md py-gutter-xs rounded-full">
                {summary.tierBadge}
              </span>
            )}

            {(summary.pendingBatchCount ?? 0) > 0 && (
              <button
                type="button"
                data-testid="pending-batch-pill"
                onClick={() => onOpenPendingBatch?.()}
                title="Xem chi tiết Batch đang chờ"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-label-sm font-semibold bg-violet-100 text-violet-800 border border-violet-300 hover:bg-violet-200/80 transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <Package className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Chờ Batch: {formatVnd(summary.pendingBatchAmount ?? 0)} (
                  {summary.pendingBatchCount} mục)
                </span>
              </button>
            )}

            {summary.entityKind === "person" && summary.sheetUrl && (
              <a
                href={summary.sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="btn-open-person-sheet"
                className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-full bg-success-container text-on-success-container border border-success/30 hover:opacity-90 transition-opacity font-label text-label-sm"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Google Sheet</span>
              </a>
            )}
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-gutter-sm">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-label-sm font-label ${
                source === "live"
                  ? "bg-success-container text-on-success-container"
                  : "bg-light-surface-container text-light-on-surface-variant"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  source === "live" ? "bg-success" : "bg-light-outline"
                }`}
              />
              {source === "live" ? "Live Bridge" : "Mock Mode"}
            </span>

            {onOpenQuickAdd && (
              <button
                type="button"
                data-testid="btn-quick-add"
                onClick={onOpenQuickAdd}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-batch-container text-on-batch-container border border-batch/20 hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span className="font-label text-label-lg">Quick Add</span>
              </button>
            )}

            {onOpenAudit && (
              <button
                type="button"
                data-testid="btn-balance-audit"
                onClick={onOpenAudit}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <Scale
                  className="w-4 h-4 text-light-on-surface-variant"
                  aria-hidden="true"
                />
                <span className="font-label text-label-lg">Đối soát</span>
              </button>
            )}

            <button
              type="button"
              data-testid="btn-sync-live"
              onClick={onOpenSyncModal}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <RefreshCw
                className={`w-4 h-4 text-light-on-surface-variant ${
                  isSyncing ? "animate-spin" : ""
                }`}
                aria-hidden="true"
              />
              <span className="font-label text-label-lg">Sync Live</span>
            </button>

            <button
              type="button"
              data-testid="btn-batch-export"
              onClick={onOpenBatchModal}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span className="font-label text-label-lg">Xuất Batch</span>
            </button>
          </div>
        </div>

        {/* Compact Reconciliation Checkpoint Strip */}
        {summary.reconciliation && (
          <div
            data-testid="reconciliation-checkpoint-strip"
            className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-md py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-light-on-surface-variant tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-light-on-surface font-medium">
                {summary.reconciliation.liveDiff === 0 ? (
                  <ShieldCheck
                    className="w-4 h-4 text-emerald-600 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="w-4 h-4 text-amber-600 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span>
                  Đối soát gần nhất: {summary.reconciliation.checkpointAt}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Chốt:{" "}
                <strong className="font-semibold text-light-on-surface">
                  {formatVnd(summary.reconciliation.verifiedBalance)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span>Chênh lệch Live DB:</span>
                {summary.reconciliation.liveDiff === 0 ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                    Khớp 0
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                    {formatVnd(summary.reconciliation.liveDiff, {
                      signed: true,
                    })}
                  </span>
                )}
              </span>
            </div>

            {summary.reconciliation.isLocked !== false && (
              <span
                data-testid="reconciliation-lock-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-medium shrink-0"
              >
                <Lock className="w-3 h-3" aria-hidden="true" />
                <span>Đã khóa</span>
              </span>
            )}
          </div>
        )}

        {/* Always-visible Linked Family Cards */}
        {linkedCards.length > 0 && (
          <div
            id="family-cards-bar"
            data-testid="linked-cards-list"
            className="flex flex-wrap items-center gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant mr-gutter-xs">
              Thẻ cùng gia đình:
            </span>
            {linkedCards.map((card) => {
              const isSelected = selectedLinkedCard?.id === card.id;
              return (
                <span
                  key={card.id}
                  className={`inline-flex items-center rounded-full border transition-colors duration-state-change ease-state-change ${
                    isSelected
                      ? "bg-light-primary text-light-on-primary border-light-primary"
                      : "bg-light-surface-container text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-high"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectLinkedCard(isSelected ? null : card)}
                    className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-gutter-xs font-label text-label-sm"
                  >
                    <EntityAvatar
                      src={card.imageUrl}
                      alt={card.name}
                      fallbackText={card.name}
                      size="xs"
                      kind="card"
                      className="!w-4 !h-4 !text-[9px] shrink-0"
                    />
                    <span>{card.name}</span>
                  </button>
                  <a
                    href={buildFullUrl(
                      buildRoutePath("entity", {
                        kind: "card",
                        name: card.name,
                      }),
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title="Mở tab mới"
                    aria-label={`Mở ${card.name} ở tab mới`}
                    className={`pr-2 pl-0.5 py-gutter-xs inline-flex items-center transition-opacity ${
                      isSelected
                        ? "text-light-on-primary/80 hover:text-light-on-primary"
                        : "text-light-on-surface-variant hover:text-light-on-surface"
                    }`}
                  >
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </span>
              );
            })}
          </div>
        )}

        {/* Optional quick preview bar when clicking a linked family card */}
        {selectedLinkedCard && (
          <div className="flex flex-wrap items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant">
            <div className="flex items-center gap-gutter-sm">
              <EntityAvatar
                src={selectedLinkedCard.imageUrl}
                alt={selectedLinkedCard.name}
                fallbackText={selectedLinkedCard.name}
                size="xs"
                kind="card"
              />
              <span className="font-title text-title-sm text-light-on-surface">
                {selectedLinkedCard.name} ••{selectedLinkedCard.last4}
              </span>
              <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-batch-container text-on-batch-container">
                {selectedLinkedCard.tag}
              </span>
            </div>
            <div className="flex items-center gap-gutter-lg text-label-md font-label tabular-nums">
              <span className="text-on-success-container">
                Khả dụng: {formatVnd(selectedLinkedCard.available)}
              </span>
              {selectedLinkedCard.limit > 0 && (
                <span className="text-light-on-surface-variant">
                  Dư nợ: {formatVnd(selectedLinkedCard.debt)} /{" "}
                  {formatVnd(selectedLinkedCard.limit)}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4 Minimal KPI Cards (dynamically tailored for Card vs Bank/Yield vs Person) */}
      {summary.entityKind === "bank" ? (
        <div className="grid grid-cols-4 gap-gutter-lg mt-gutter-lg items-stretch">
          <article
            data-testid="kpi-available"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-success-container flex items-center justify-center shrink-0">
              <Wallet
                className="w-5 h-5 text-on-success-container"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                {summary.isYieldPocket ? "Số dư hũ riêng" : "Số dư riêng"}
              </p>
              <p className="font-headline text-headline-md text-on-success-container tabular-nums">
                {formatVnd(summary.ownBalance ?? summary.availableBalance)}
              </p>
            </div>
          </article>

          <article
            data-testid="kpi-debt"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-light-surface-container flex items-center justify-center shrink-0">
              <CreditCard
                className="w-5 h-5 text-light-on-surface-variant"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Hũ / Chênh lệch Family
              </p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {formatVnd(summary.yieldBalance ?? 0)}
              </p>
            </div>
          </article>

          <article
            data-testid="kpi-cashback"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-batch-container flex items-center justify-center shrink-0">
              <Percent
                className="w-5 h-5 text-on-batch-container"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Tổng khả dụng
              </p>
              <p className="font-headline text-headline-md text-on-success-container tabular-nums">
                {formatVnd(
                  (summary.ownBalance ?? 0) + (summary.yieldBalance ?? 0),
                )}
              </p>
            </div>
          </article>

          <article
            data-testid="kpi-lent"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-info-container flex items-center justify-center shrink-0">
              <Users
                className="w-5 h-5 text-on-info-container"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Giao dịch gần đây
              </p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {summary.totalTransactionCount}
              </p>
            </div>
          </article>
        </div>
      ) : summary.entityKind === "person" && summary.personStats ? (
        <div className="grid grid-cols-4 gap-gutter-lg mt-gutter-lg items-stretch">
          <article
            data-testid="kpi-available"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-light-surface-container flex items-center justify-center shrink-0">
              <Wallet
                className="w-5 h-5 text-light-on-surface-variant"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Tổng gốc
              </p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {formatVnd(summary.personStats.totalOriginal)}
              </p>
            </div>
          </article>

          <article
            data-testid="kpi-debt"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-batch-container flex items-center justify-center shrink-0">
              <Percent
                className="w-5 h-5 text-on-batch-container"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                CB Share Total
              </p>
              <p className="font-headline text-headline-md text-on-success-container tabular-nums">
                {formatVnd(summary.personStats.totalCashback)}
              </p>
            </div>
          </article>

          <article
            data-testid="kpi-cashback"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-info-container flex items-center justify-center shrink-0">
              <CreditCard
                className="w-5 h-5 text-on-info-container"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Final Price
              </p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {formatVnd(summary.personStats.totalFinalPrice)}
              </p>
              <p className="font-label text-label-sm text-on-success-container tabular-nums">
                Đã trả {formatVnd(summary.personStats.totalRepaid)}
              </p>
            </div>
          </article>

          <article
            data-testid="kpi-lent"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-success-container flex items-center justify-center shrink-0">
              <Users
                className="w-5 h-5 text-on-success-container"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Còn lại
              </p>
              <p className="font-headline text-headline-md text-light-error tabular-nums">
                {formatVnd(summary.personStats.netDebt)}
              </p>
            </div>
          </article>
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-gutter-lg mt-gutter-lg items-stretch">
          <article
            data-testid="kpi-available"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-success-container flex items-center justify-center shrink-0">
              <Wallet
                className="w-5 h-5 text-on-success-container"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Khả dụng còn lại
              </p>
              <p className="font-headline text-headline-md text-on-success-container tabular-nums">
                {formatVnd(summary.availableBalance)}
              </p>
            </div>
          </article>

          <article
            data-testid="kpi-debt"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-light-surface-container flex items-center justify-center shrink-0">
              <CreditCard
                className="w-5 h-5 text-light-on-surface-variant"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant">
                Dư nợ hiện tại
              </p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {formatVnd(summary.currentDebt)}
              </p>
              <p className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                Hạn mức {formatVnd(summary.creditLimit)}
              </p>
            </div>
          </article>

          <article
            data-testid="kpi-cashback"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-batch-container flex items-center justify-center shrink-0">
              <Percent
                className="w-5 h-5 text-on-batch-container"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-light-on-surface-variant truncate">
                Cashback{" "}
                {summary.cycleRange && summary.cycleRange !== summary.cycle
                  ? `${summary.cycleRange} (${summary.cycle})`
                  : summary.cycle}
              </p>
              <p className="font-headline text-headline-md text-on-success-container tabular-nums">
                {formatVnd(summary.cashbackEarned, { signed: true })}
              </p>
              <p className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                Trần {formatVnd(summary.cashbackCap)}
              </p>
              <p
                data-testid="kpi-cashback-share-profit"
                className="font-label text-[11px] text-light-on-surface-variant tabular-nums truncate"
              >
                Share: {formatVnd(summary.cashbackShared ?? 0)} • Profit:{" "}
                <span
                  className={
                    (summary.cashbackProfit ??
                      summary.cashbackEarned - (summary.cashbackShared ?? 0)) >=
                    0
                      ? "text-on-success-container font-medium"
                      : "text-light-error font-medium"
                  }
                >
                  {formatVnd(
                    summary.cashbackProfit ??
                      summary.cashbackEarned - (summary.cashbackShared ?? 0),
                    { signed: true },
                  )}
                </span>
              </p>
            </div>
          </article>

          <article
            data-testid="kpi-lent"
            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex items-center gap-gutter-md"
          >
            <div className="w-10 h-10 rounded-full bg-info-container flex items-center justify-center shrink-0">
              <Users
                className="w-5 h-5 text-on-info-container"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <p className="font-label text-label-md text-light-on-surface-variant">
                  CB Thực nhận &amp; Quẹt hộ
                </p>
                <span className="relative group/cbinfo inline-flex items-center">
                  <Info
                    className="w-3.5 h-3.5 text-light-on-surface-variant hover:text-light-on-surface cursor-help"
                    aria-label="Giải thích CB Thực nhận & Quẹt hộ"
                  />
                  <span className="pointer-events-none opacity-0 group-hover/cbinfo:opacity-100 transition-opacity absolute right-0 bottom-full mb-1.5 z-40 w-64 px-2.5 py-2 rounded-md bg-light-on-surface text-light-surface text-[11px] leading-relaxed font-body shadow-lg">
                    <strong className="block mb-0.5">Giải thích chỉ số:</strong>
                    • <strong>Số lớn:</strong> Tiền Cashback thực tế ngân hàng
                    đã cộng vào thẻ trong kỳ {summary.cycle}.<br />•{" "}
                    <strong>Cả năm:</strong> Tổng Cashback thực nhận cộng dồn cả
                    năm {summary.cycle.slice(0, 4)}.<br />•{" "}
                    <strong>Quẹt hộ:</strong> Tổng tiền bạn quẹt thẻ hộ người
                    khác trong kỳ này (thu hồi tính ở trang People).
                  </span>
                </span>
              </div>
              <p className="font-headline text-headline-md text-on-success-container tabular-nums">
                {formatVnd(
                  data.transactions
                    .filter(
                      (t) =>
                        t.cycle === summary.cycle &&
                        (t.category.toLowerCase().includes("cashback") ||
                          (t.realCashbackEarned ?? 0) > 0),
                    )
                    .reduce(
                      (s, t) =>
                        s +
                        (t.category.toLowerCase().includes("cashback")
                          ? Math.abs(t.amount)
                          : Number(t.realCashbackEarned ?? 0)),
                      0,
                    ),
                  { signed: true },
                )}
              </p>
              <p className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                Cả năm:{" "}
                <strong className="text-light-on-surface">
                  {formatVnd(
                    data.transactions
                      .filter(
                        (t) =>
                          t.cycle.startsWith(summary.cycle.slice(0, 4)) &&
                          (t.category.toLowerCase().includes("cashback") ||
                            (t.realCashbackEarned ?? 0) > 0),
                      )
                      .reduce(
                        (s, t) =>
                          s +
                          (t.category.toLowerCase().includes("cashback")
                            ? Math.abs(t.amount)
                            : Number(t.realCashbackEarned ?? 0)),
                        0,
                      ),
                  )}
                </strong>
                {" · "}Quẹt hộ:{" "}
                <span className="text-light-error">
                  {formatVnd(summary.lentTotal)}
                </span>
              </p>
            </div>
          </article>
        </div>
      )}
    </header>
  );
}
