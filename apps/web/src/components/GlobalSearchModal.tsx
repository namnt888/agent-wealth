import {
  ArrowUpRight,
  Building2,
  CreditCard,
  Hash,
  Search,
  User,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchGlobalSnapshot } from "../services/financeApi";
import type {
  EntitySelection,
  GlobalSearchAccountHit,
  GlobalSearchPersonHit,
  GlobalSearchTxnHit,
  NavCatalog,
  TransactionItem,
} from "../types/finance";
import { formatVnd } from "../utils/format";
import { EntityAvatar } from "./ui/EntityAvatar";

export interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectEntity: (entity: EntitySelection) => void;
  onSelectTransaction: (hit: GlobalSearchTxnHit) => void;
  navCatalog?: NavCatalog;
  fallbackTransactions?: TransactionItem[];
  currentEntity?: EntitySelection;
  shortcutLabel?: string;
}

type FlatItem =
  | { type: "account"; item: GlobalSearchAccountHit }
  | { type: "person"; item: GlobalSearchPersonHit }
  | { type: "txn"; item: GlobalSearchTxnHit };

export function GlobalSearchModal({
  open,
  onClose,
  onSelectEntity,
  onSelectTransaction,
  navCatalog,
  fallbackTransactions,
  currentEntity,
  shortcutLabel = "⌘K",
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 10);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const results = useMemo(
    () =>
      searchGlobalSnapshot(query, {
        navCatalog,
        transactions: fallbackTransactions,
        currentEntity,
      }),
    [query, navCatalog, fallbackTransactions, currentEntity],
  );

  const flatItems = useMemo<FlatItem[]>(() => {
    const items: FlatItem[] = [];
    for (const acc of results.accounts)
      items.push({ type: "account", item: acc });
    for (const p of results.people) items.push({ type: "person", item: p });
    for (const tx of results.transactions)
      items.push({ type: "txn", item: tx });
    return items;
  }, [results]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, flatItems.length]);

  const triggerFlatItem = (entry: FlatItem) => {
    if (entry.type === "account") {
      onSelectEntity({
        kind: entry.item.kind,
        id: entry.item.id,
        name: entry.item.name,
      });
      onClose();
    } else if (entry.type === "person") {
      onSelectEntity({
        kind: "person",
        id: entry.item.id,
        name: entry.item.name,
      });
      onClose();
    } else {
      onSelectTransaction(entry.item);
      onClose();
    }
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) =>
          flatItems.length > 0 ? (prev + 1) % flatItems.length : 0,
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          flatItems.length > 0
            ? (prev - 1 + flatItems.length) % flatItems.length
            : 0,
        );
      } else if (e.key === "Enter" && flatItems[activeIndex]) {
        e.preventDefault();
        triggerFlatItem(flatItems[activeIndex]);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, flatItems, activeIndex, onClose]);

  if (!open) return null;

  let runningIdx = 0;

  return (
    <div
      data-testid="global-search-modal"
      role="presentation"
      className="fixed inset-0 z-50 bg-light-on-surface/40 backdrop-blur-[1px] flex items-start justify-center pt-[10vh] px-gutter-md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tìm kiếm nhanh toàn hệ thống"
        className="bg-light-surface border border-light-outline-variant rounded-lg max-w-2xl w-full overflow-hidden shadow-[0_16px_48px_rgba(0,0,0,0.16)] flex flex-col max-h-[76vh]"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-gutter-sm px-gutter-lg py-gutter-md border-b border-light-outline-variant">
          <Search
            className="w-4 h-4 text-light-on-surface-variant shrink-0"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            data-testid="global-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tài khoản, thẻ, thành viên công nợ hoặc dán UUID giao dịch..."
            className="w-full bg-transparent text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Xóa từ khóa"
              className="p-1 rounded hover:bg-light-surface-container text-light-on-surface-variant"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-[11px] text-light-on-surface-variant shrink-0">
            ESC
          </kbd>
        </div>

        {/* Results Body */}
        <div className="overflow-y-auto p-gutter-sm flex flex-col gap-gutter-md">
          {flatItems.length === 0 ? (
            <div className="py-gutter-2xl text-center flex flex-col items-center gap-gutter-xs">
              <Search
                className="w-6 h-6 text-light-on-surface-variant/50"
                aria-hidden="true"
              />
              <p className="font-title text-title-sm text-light-on-surface">
                Không tìm thấy kết quả phù hợp
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Thử nhập tên thẻ/ngân hàng, tên người hoặc một phần UUID giao
                dịch.
              </p>
            </div>
          ) : (
            <>
              {/* Accounts Section */}
              {results.accounts.length > 0 && (
                <div className="flex flex-col gap-1">
                  <div className="px-gutter-sm py-1 flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant uppercase tracking-wide">
                    <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ngân hàng &amp; Thẻ ({results.accounts.length})</span>
                  </div>
                  {results.accounts.map((acc) => {
                    const idx = runningIdx++;
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={`acc-${acc.id}`}
                        type="button"
                        data-testid={`global-search-account-${acc.id}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() =>
                          triggerFlatItem({ type: "account", item: acc })
                        }
                        className={`w-full text-left px-gutter-md py-gutter-sm rounded-md flex items-center justify-between gap-gutter-md transition-colors ${
                          isActive
                            ? "bg-light-surface-container text-light-on-surface"
                            : "hover:bg-light-surface-container-low text-light-on-surface"
                        }`}
                      >
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <EntityAvatar
                            src={acc.imageUrl}
                            alt={acc.name}
                            kind={acc.kind === "card" ? "card" : "bank"}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-title text-title-sm truncate">
                              {acc.name}
                            </p>
                            <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                              {acc.subtitle}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-gutter-sm shrink-0">
                          <span className="font-label text-label-md tabular-nums text-light-on-surface">
                            {formatVnd(acc.amount)}
                          </span>
                          {acc.kind === "card" ? (
                            <CreditCard
                              className="w-3.5 h-3.5 text-light-on-surface-variant"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowUpRight
                              className="w-3.5 h-3.5 text-light-on-surface-variant"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* People Section */}
              {results.people.length > 0 && (
                <div className="flex flex-col gap-1">
                  <div className="px-gutter-sm py-1 flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant uppercase tracking-wide">
                    <User className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Công nợ / Thành viên ({results.people.length})</span>
                  </div>
                  {results.people.map((person) => {
                    const idx = runningIdx++;
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={`person-${person.id}`}
                        type="button"
                        data-testid={`global-search-person-${person.id}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() =>
                          triggerFlatItem({ type: "person", item: person })
                        }
                        className={`w-full text-left px-gutter-md py-gutter-sm rounded-md flex items-center justify-between gap-gutter-md transition-colors ${
                          isActive
                            ? "bg-light-surface-container text-light-on-surface"
                            : "hover:bg-light-surface-container-low text-light-on-surface"
                        }`}
                      >
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <EntityAvatar
                            src={person.imageUrl}
                            alt={person.name}
                            fallbackText={person.name}
                            kind="person"
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-title text-title-sm truncate">
                              {person.name}
                            </p>
                            <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                              {person.subtitle}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`font-label text-label-md tabular-nums shrink-0 ${
                            person.amount > 0
                              ? "text-on-warning-container"
                              : "text-light-on-surface-variant"
                          }`}
                        >
                          {formatVnd(person.amount)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Transactions / UUIDs Section */}
              {results.transactions.length > 0 && (
                <div className="flex flex-col gap-1">
                  <div className="px-gutter-sm py-1 flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant uppercase tracking-wide">
                    <Hash className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      Giao dịch &amp; UUID ({results.transactions.length})
                    </span>
                  </div>
                  {results.transactions.map((tx) => {
                    const idx = runningIdx++;
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={`txn-${tx.id}`}
                        type="button"
                        data-testid={`global-search-txn-${tx.id}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() =>
                          triggerFlatItem({ type: "txn", item: tx })
                        }
                        className={`w-full text-left px-gutter-md py-gutter-sm rounded-md flex items-center justify-between gap-gutter-md transition-colors ${
                          isActive
                            ? "bg-light-surface-container text-light-on-surface"
                            : "hover:bg-light-surface-container-low text-light-on-surface"
                        }`}
                      >
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <EntityAvatar
                            src={tx.shopImageUrl}
                            alt={tx.title}
                            kind="shop"
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-title text-title-sm truncate">
                              {tx.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-light-on-surface-variant">
                              <code className="font-mono px-1 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant/60">
                                {tx.id}
                              </code>
                              <span>•</span>
                              <span className="inline-flex items-center gap-1">
                                <EntityAvatar
                                  src={tx.accountImageUrl}
                                  alt={tx.accountName}
                                  kind={tx.accountKind}
                                  size="xs"
                                />
                                <span>{tx.accountName}</span>
                              </span>
                              <span>•</span>
                              <span className="tabular-nums">
                                {tx.dateShort}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span
                          className={`font-title text-title-sm tabular-nums shrink-0 ${
                            tx.amount > 0
                              ? "text-on-success-container"
                              : "text-light-on-surface"
                          }`}
                        >
                          {formatVnd(tx.amount, { signed: true })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-gutter-lg py-gutter-xs border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-between text-[11px] text-light-on-surface-variant font-label">
          <div className="flex items-center gap-3">
            <span>↑↓ Di chuyển</span>
            <span>↵ Mở trang / Nhảy tới UUID</span>
          </div>
          <span className="font-mono">Phím tắt: {shortcutLabel}</span>
        </div>
      </div>
    </div>
  );
}
