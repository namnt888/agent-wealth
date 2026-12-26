import { ArrowUpRight, FileSpreadsheet, ReceiptText, X } from "lucide-react";
import type { PersonDebtSummary, TransactionItem } from "../types/finance";
import { formatVnd } from "../utils/format";

export function PersonDebtModal({
  person,
  onClose,
}: {
  person: PersonDebtSummary | null;
  onClose: () => void;
}) {
  if (!person) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-xl"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-light-surface border border-light-outline-variant rounded-md max-w-sm w-full p-gutter-lg flex flex-col gap-gutter-md shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-gutter-md">
            <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-title text-title-sm">
              {person.initials}
            </div>
            <div>
              <h3 className="font-title text-title-md text-light-on-surface">
                {person.name}
              </h3>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                {person.role}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded hover:bg-light-surface-container flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Tổng quẹt hộ kỳ này
            </span>
            <span className="font-title text-title-sm text-light-error tabular-nums">
              {formatVnd(person.totalLent)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Cashback đã chia
            </span>
            <span className="font-body text-body-sm text-on-success-container tabular-nums">
              {formatVnd(person.cashbackShared, { signed: true })}
            </span>
          </div>
          <div className="border-t border-light-outline-variant my-gutter-xs" />
          <div className="flex items-center justify-between">
            <span className="font-title text-title-sm text-light-on-surface">
              Cần thu ròng
            </span>
            <span className="font-title text-title-md text-light-on-surface tabular-nums">
              {formatVnd(person.netReceivable)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TransferTargetModal({
  transaction,
  onClose,
}: {
  transaction: TransactionItem | null;
  onClose: () => void;
}) {
  if (!transaction?.transferTarget) return null;
  const target = transaction.transferTarget;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-xl"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-light-surface border border-light-outline-variant rounded-md max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-8 h-8 rounded bg-success-container text-on-success-container flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </span>
            <h3 className="font-title text-title-md text-light-on-surface">
              Chi tiết đích chuyển khoản
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded hover:bg-light-surface-container flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <dl className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <dt className="font-body text-body-sm text-light-on-surface-variant">
              Tài khoản nguồn
            </dt>
            <dd className="font-label text-label-md text-light-on-surface">
              {target.source}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-gutter-sm">
            <dt className="font-body text-body-sm text-light-on-surface-variant">
              Thẻ / Tài khoản đích
            </dt>
            <dd className="font-label text-label-md text-light-on-surface">
              {target.dest}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-gutter-sm">
            <dt className="font-body text-body-sm text-light-on-surface-variant">
              Mã tham chiếu
            </dt>
            <dd className="font-mono text-mono-sm text-light-on-surface">
              {target.ref}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
            <dt className="font-title text-title-sm text-light-on-surface">
              Số tiền ghi có
            </dt>
            <dd className="font-title text-title-md text-on-success-container tabular-nums">
              {formatVnd(target.amount, { signed: true })}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export function ReceiptPreviewModal({
  transaction,
  open,
  onClose,
}: {
  transaction: TransactionItem | null;
  open: boolean;
  onClose: () => void;
}) {
  if (!open || !transaction) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-xl"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-light-surface border border-light-outline-variant rounded-md max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
        <div className="flex items-center justify-between">
          <h3 className="font-title text-title-md text-light-on-surface">
            Ảnh hóa đơn R2
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded hover:bg-light-surface-container flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-xl flex flex-col items-center gap-gutter-md text-center">
          <div className="w-12 h-12 rounded-full bg-light-surface border border-light-outline-variant flex items-center justify-center text-light-on-surface">
            <ReceiptText className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <p className="font-title text-title-md text-light-on-surface">
              {transaction.title}
            </p>
            <p className="font-mono text-mono-sm text-light-on-surface-variant mt-1">
              {transaction.id}
            </p>
          </div>
          <div className="w-full border-t border-dashed border-light-outline-variant pt-gutter-md flex flex-col gap-1 text-body-sm">
            <div className="flex justify-between">
              <span className="text-light-on-surface-variant">Thời gian</span>
              <span className="tabular-nums text-light-on-surface">
                {transaction.dateFull}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-light-on-surface-variant">Số tiền gốc</span>
              <span className="tabular-nums text-light-on-surface">
                {formatVnd(transaction.originalAmount)}
              </span>
            </div>
            <div className="flex justify-between font-title text-title-sm pt-1">
              <span>Final Price</span>
              <span className="tabular-nums">
                {formatVnd(transaction.finalPrice)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BatchExportModal({
  open,
  onClose,
  cycle,
  pendingCount,
}: {
  open: boolean;
  onClose: () => void;
  cycle: string;
  pendingCount: number;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-xl"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-light-surface border border-light-outline-variant rounded-md max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-8 h-8 rounded bg-batch-container text-on-batch-container flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            </span>
            <h3 className="font-title text-title-md text-light-on-surface">
              Xuất Batch thanh toán VIB
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded hover:bg-light-surface-container flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="font-body text-body-sm text-light-on-surface-variant">
          Kỳ <strong className="text-light-on-surface">{cycle}</strong> hiện có{" "}
          <strong className="text-light-on-surface">{pendingCount}</strong> giao
          dịch chờ trả Batch. Dùng CLI{" "}
          <code className="font-mono text-mono-sm">
            python3 scripts/batch_xlsx.py
          </code>{" "}
          để tạo file chuẩn template{" "}
          <code className="font-mono text-mono-sm">vib.xlsx</code>.
        </p>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
