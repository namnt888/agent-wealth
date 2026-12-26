import {
  ArrowUpRight,
  Check,
  Copy,
  Image as ImageIcon,
  Pencil,
  ReceiptText,
  RotateCcw,
  X,
} from "lucide-react";
import { useState } from "react";
import { confirmRefundApi } from "../services/financeApi";
import type { PersonDebtSummary, TransactionItem } from "../types/finance";
import { formatVnd } from "../utils/format";
import { StatusPill, TimelineIconBadge, TransactionIcon } from "./Icons";

interface ReceiptPanelProps {
  transaction: TransactionItem;
  people: Record<string, PersonDebtSummary>;
  onClose: () => void;
  onOpenPersonModal: (personKey: string) => void;
  onOpenTargetModal: (tx: TransactionItem) => void;
  onOpenReceiptModal: () => void;
  onRefundConfirmed?: () => void;
}

export function ReceiptPanel({
  transaction,
  people,
  onClose,
  onOpenPersonModal,
  onOpenTargetModal,
  onOpenReceiptModal,
  onRefundConfirmed,
}: ReceiptPanelProps) {
  const [copied, setCopied] = useState(false);
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundNotice, setRefundNotice] = useState<string | null>(null);
  const [refundError, setRefundError] = useState<string | null>(null);
  const person = people[transaction.debtor];

  const handleConfirmRefund = async () => {
    setIsRefunding(true);
    setRefundError(null);
    setRefundNotice(null);
    const res = await confirmRefundApi({ originalTxnId: transaction.id });
    setIsRefunding(false);
    if (!res.ok) {
      setRefundError(res.message);
      return;
    }
    setRefundNotice(
      `Đã hoàn: gốc ${res.data.originalTransactionId} • hoàn ${res.data.refundTransactionId}`,
    );
    onRefundConfirmed?.();
  };

  const handleCopyUuid = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(transaction.id).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1000);
  };

  return (
    <aside
      id="detail-panel"
      data-testid="receipt-panel"
      aria-label="Chi tiết hóa đơn và luồng xử lý"
      className="sticky top-gutter-xl bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-gutter-sm pb-gutter-md border-b border-light-outline-variant">
        <div className="flex items-center gap-gutter-md min-w-0">
          <div className="w-10 h-10 rounded bg-light-surface-container flex items-center justify-center shrink-0 text-light-on-surface">
            <TransactionIcon icon={transaction.icon} className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-title text-title-md text-light-on-surface truncate">
              {transaction.title}
            </h2>
            <p className="font-label text-label-sm text-light-on-surface-variant">
              {transaction.category} • VIB Max
            </p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs shrink-0">
          <StatusPill
            statusKey={transaction.statusKey}
            label={transaction.statusLabel}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Ẩn bảng chi tiết"
            className="w-7 h-7 rounded flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Section A: Chi tiết giao dịch */}
      <section className="flex flex-col gap-gutter-sm">
        <h3 className="font-title text-title-sm text-light-on-surface">
          Chi tiết giao dịch
        </h3>
        <dl className="flex flex-col gap-gutter-sm text-body-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <dt className="font-body text-body-sm text-light-on-surface-variant">
              Mã UUID
            </dt>
            <dd className="flex items-center gap-gutter-xs">
              <code
                data-testid="receipt-uuid"
                className="font-mono text-mono-sm text-light-on-surface"
              >
                {transaction.id}
              </code>
              <button
                type="button"
                data-testid="receipt-copy-uuid"
                onClick={handleCopyUuid}
                aria-label="Sao chép mã UUID"
                className={`p-gutter-xs rounded transition-colors ${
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
            </dd>
          </div>

          <div className="flex items-center justify-between gap-gutter-sm">
            <dt className="font-body text-body-sm text-light-on-surface-variant">
              Thời gian
            </dt>
            <dd className="font-body text-body-sm text-light-on-surface tabular-nums">
              {transaction.dateFull}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-gutter-sm">
            <dt className="font-body text-body-sm text-light-on-surface-variant">
              Shop · Danh mục
            </dt>
            <dd className="font-body text-body-sm text-light-on-surface">
              {transaction.shop} · {transaction.category}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-gutter-sm">
            <dt className="font-body text-body-sm text-light-on-surface-variant">
              Người chịu nợ · Kỳ
            </dt>
            <dd className="font-body text-body-sm text-light-on-surface flex items-center gap-gutter-xs">
              {person ? (
                <button
                  type="button"
                  onClick={() => onOpenPersonModal(transaction.debtor)}
                  className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-full bg-light-surface-container hover:bg-light-surface-container-high border border-light-outline-variant text-light-on-surface transition-colors"
                >
                  <span className="w-4 h-4 rounded-full bg-light-primary text-light-on-primary text-[9px] font-semibold flex items-center justify-center">
                    {person.initials}
                  </span>
                  <span className="font-label text-label-sm">
                    {transaction.debtor}
                  </span>
                </button>
              ) : (
                <span>{transaction.debtor}</span>
              )}
              <span>· {transaction.cycle}</span>
            </dd>
          </div>

          {transaction.transferTarget && (
            <div className="flex items-center justify-between gap-gutter-sm">
              <dt className="font-body text-body-sm text-light-on-surface-variant">
                Tài khoản đích
              </dt>
              <dd>
                <button
                  type="button"
                  onClick={() => onOpenTargetModal(transaction)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-success-container text-on-success-container hover:opacity-90"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="font-label text-label-sm">
                    {transaction.transferTarget.label}
                  </span>
                </button>
              </dd>
            </div>
          )}
        </dl>

        {/* Note & R2 Receipt Thumbnail */}
        <div className="mt-gutter-xs p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex items-center gap-gutter-md">
          <button
            type="button"
            onClick={onOpenReceiptModal}
            aria-label="Xem ảnh hóa đơn R2"
            className="w-14 h-12 rounded overflow-hidden border border-light-outline-variant bg-light-surface flex flex-col items-center justify-center gap-0.5 shrink-0 hover:bg-light-surface-container transition-colors text-light-on-surface-variant"
          >
            <ReceiptText
              className="w-4 h-4 text-light-on-surface"
              aria-hidden="true"
            />
            <span className="text-[9px] font-mono">R2</span>
          </button>
          <div className="min-w-0">
            <p className="font-label text-label-sm text-light-on-surface-variant">
              Ghi chú &amp; Hóa đơn R2
            </p>
            <p className="font-body text-body-sm text-light-on-surface">
              {transaction.note}
            </p>
          </div>
        </div>
      </section>

      {/* Section B: Luồng xử lý (Timeline) */}
      <section className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
        <h3 className="font-title text-title-sm text-light-on-surface">
          Luồng xử lý (Timeline)
        </h3>
        <ol
          data-testid="receipt-timeline"
          className="flex flex-col gap-gutter-md relative pl-gutter-xs"
        >
          {transaction.timeline.map((step) => (
            <li key={step.id} className="flex items-start gap-gutter-md">
              <TimelineIconBadge tone={step.tone} icon={step.icon} />
              <div>
                <p className="font-label text-label-md text-light-on-surface">
                  {step.title}
                </p>
                <p className="font-label text-label-sm text-light-on-surface-variant">
                  {step.subtitle}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Section C: Chi tiết Cashback & Thanh toán */}
      <section className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
        <h3 className="font-title text-title-sm text-light-on-surface">
          Chi tiết Cashback &amp; Thanh toán
        </h3>
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Số tiền gốc
            </span>
            <span className="font-body text-body-sm text-light-on-surface tabular-nums">
              {formatVnd(transaction.originalAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Chia Cashback ({transaction.backRate})
            </span>
            <span className="font-body text-body-sm text-on-success-container tabular-nums">
              {formatVnd(transaction.cashbackAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Lợi nhuận ròng (Profit)
            </span>
            <span className="font-body text-body-sm text-light-on-surface tabular-nums">
              {formatVnd(transaction.profitAmount)}
            </span>
          </div>
          <div className="border-t border-light-outline-variant my-gutter-xs" />
          <div className="flex items-center justify-between">
            <span className="font-title text-title-sm text-light-on-surface">
              Final Price
            </span>
            <span
              data-testid="receipt-final-price"
              className={`font-title text-title-md tabular-nums ${
                transaction.amount > 0
                  ? "text-on-success-container"
                  : "text-light-on-surface"
              }`}
            >
              {formatVnd(transaction.finalPrice, {
                signed: transaction.amount > 0,
              })}
            </span>
          </div>
          {refundError && (
            <p
              role="alert"
              data-testid="refund-error"
              className="mt-1 text-label-sm text-light-error"
            >
              {refundError}
            </p>
          )}
          {refundNotice && (
            <p
              data-testid="refund-receipt"
              className="mt-1 text-label-sm text-on-success-container font-mono break-all"
            >
              {refundNotice}
            </p>
          )}
        </div>
      </section>

      {/* Footer Actions */}
      <footer className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
        {transaction.statusKey === "waiting_refund" && (
          <button
            type="button"
            data-testid="btn-confirm-refund"
            disabled={isRefunding}
            onClick={() => void handleConfirmRefund()}
            className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-warning-container text-on-warning-container border border-warning/30 hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="font-label text-label-lg">
              {isRefunding ? "Đang xác nhận..." : "Xác nhận hoàn tiền"}
            </span>
          </button>
        )}
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            className="flex-1 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="font-label text-label-lg">Sửa giao dịch</span>
          </button>
          <button
            type="button"
            onClick={onOpenReceiptModal}
            className="flex-1 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high transition-colors duration-state-change ease-state-change"
          >
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="font-label text-label-lg">Mở ảnh hóa đơn</span>
          </button>
        </div>
      </footer>
    </aside>
  );
}
