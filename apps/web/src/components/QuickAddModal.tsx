import { AlertCircle, CheckCircle2, Sparkles, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  type IntentCommandResult,
  sendIntentCommand,
} from "../services/financeApi";
import { formatVnd } from "../utils/format";

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

function extractReceiptInfo(result: IntentCommandResult): {
  uuid: string | null;
  accountName: string | null;
  availableBalance: number | null;
} {
  const data = result.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== "object") {
    return { uuid: null, accountName: null, availableBalance: null };
  }
  const uuid =
    typeof data.id === "string"
      ? data.id
      : typeof data.refundTransactionId === "string"
        ? data.refundTransactionId
        : null;
  const updated = data.updatedAccount as
    | { accountName?: string; availableBalance?: number }
    | undefined;
  return {
    uuid,
    accountName: updated?.accountName ?? null,
    availableBalance:
      typeof updated?.availableBalance === "number"
        ? updated.availableBalance
        : null,
  };
}

export function QuickAddModal({
  open,
  onClose,
  onSuccess,
}: QuickAddModalProps) {
  const [prompt, setPrompt] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<IntentCommandResult | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) {
      setErrorMsg("Vui lòng nhập lệnh giao dịch.");
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    setResult(null);

    try {
      const res = await sendIntentCommand(trimmed);
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      setResult(res.result);
      if (res.result.status === "ok" && res.result.executed) {
        onSuccess?.();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Không thể gửi lệnh Quick Add",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const receipt = result ? extractReceiptInfo(result) : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/40 flex items-center justify-center p-gutter-lg"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-add-modal-title"
        data-testid="quick-add-modal"
        className="bg-light-surface border border-light-outline-variant rounded-md max-w-md w-full p-gutter-xl flex flex-col gap-gutter-lg shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
      >
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-8 h-8 rounded bg-batch-container text-on-batch-container flex items-center justify-center">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h3
                id="quick-add-modal-title"
                className="font-title text-title-md text-light-on-surface"
              >
                Quick Add (Intent Router)
              </h3>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                Ghi nhanh qua <code className="font-mono">/api/v1/intent</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded hover:bg-light-surface-container flex items-center justify-center text-light-on-surface-variant"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="quick-add-prompt-input"
              className="font-label text-label-md text-light-on-surface"
            >
              Nội dung lệnh tự nhiên
            </label>
            <input
              id="quick-add-prompt-input"
              data-testid="quick-add-prompt"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ví dụ: chi 250k thẻ vcb sig cafe"
              className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              data-testid="quick-add-error"
              className="p-gutter-md rounded bg-light-error-container text-light-on-error-container text-body-sm flex items-start gap-gutter-sm"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
          )}

          {result && result.status === "clarify" && (
            <div
              data-testid="quick-add-clarify"
              className="p-gutter-md rounded bg-warning-container text-on-warning-container text-body-sm flex items-start gap-gutter-sm"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                {result.clarify?.question ||
                  result.message ||
                  "Cần thêm thông tin để thực hiện lệnh."}
              </span>
            </div>
          )}

          {result && result.status === "ok" && (
            <div
              data-testid="quick-add-success"
              className="p-gutter-md rounded bg-success-container text-on-success-container text-body-sm flex flex-col gap-1.5"
            >
              <div className="flex items-center gap-gutter-sm font-label text-label-md">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Đã ghi nhận giao dịch ({result.intent.intent})</span>
              </div>
              {receipt?.uuid && (
                <p className="text-label-sm">
                  UUID:{" "}
                  <code
                    data-testid="quick-add-receipt-uuid"
                    className="font-mono font-semibold"
                  >
                    {receipt.uuid}
                  </code>
                </p>
              )}
              {receipt?.accountName && receipt.availableBalance !== null && (
                <p className="text-label-sm tabular-nums">
                  {receipt.accountName} khả dụng:{" "}
                  <strong>{formatVnd(receipt.availableBalance)}</strong>
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-lg text-light-on-surface"
            >
              Đóng
            </button>
            <button
              type="submit"
              data-testid="btn-quick-add-submit"
              disabled={isSubmitting}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-50"
            >
              {isSubmitting ? "Đang xử lý..." : "Ghi giao dịch"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
