import { AlertCircle, Scale, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  type AuditBalanceEntry,
  auditBalancesApi,
  setAliasApi,
} from "../services/financeApi";
import { formatVnd } from "../utils/format";

interface BalanceAuditModalProps {
  open: boolean;
  onClose: () => void;
  onAliasSaved?: () => void;
}

export function BalanceAuditModal({
  open,
  onClose,
  onAliasSaved,
}: BalanceAuditModalProps) {
  const [label, setLabel] = useState("");
  const [real, setReal] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [results, setResults] = useState<AuditBalanceEntry[]>([]);

  if (!open) return null;

  const runAudit = async (targetLabel: string, targetReal: string) => {
    setIsLoading(true);
    setErrorMsg(null);
    setCandidates([]);
    setResults([]);
    try {
      const res = await auditBalancesApi([
        { label: targetLabel, real: targetReal },
      ]);
      if (!res.ok) {
        if (res.code === "AMBIGUOUS_MATCH" && res.candidates?.length) {
          setCandidates(res.candidates);
          setErrorMsg(res.message);
        } else {
          setErrorMsg(res.message);
        }
        return;
      }
      setResults(res.results);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Không thể đối soát số dư",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedLabel = label.trim();
    const trimmedReal = real.trim();
    if (!trimmedLabel || !trimmedReal) {
      setErrorMsg("Vui lòng nhập tên tài khoản và số dư thực tế.");
      return;
    }
    await runAudit(trimmedLabel, trimmedReal);
  };

  const handleSelectCandidate = async (candidate: string) => {
    const trimmedLabel = label.trim();
    const trimmedReal = real.trim();
    if (
      trimmedLabel &&
      trimmedLabel.toLowerCase() !== candidate.toLowerCase()
    ) {
      const saved = await setAliasApi({
        alias: trimmedLabel,
        targetName: candidate,
        targetType: "account",
      }).catch(() => null);
      if (saved?.ok) {
        onAliasSaved?.();
      }
    }
    await runAudit(candidate, trimmedReal);
  };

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
        aria-labelledby="balance-audit-modal-title"
        data-testid="balance-audit-modal"
        className="bg-light-surface border border-light-outline-variant rounded-md max-w-lg w-full p-gutter-xl flex flex-col gap-gutter-lg shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
      >
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-8 h-8 rounded bg-info-container text-on-info-container flex items-center justify-center">
              <Scale className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h3
                id="balance-audit-modal-title"
                className="font-title text-title-md text-light-on-surface"
              >
                Đối soát số dư (Real − DB)
              </h3>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                Kiểm tra trực tiếp qua{" "}
                <code className="font-mono">/api/v1/balances/audit</code>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="audit-label-input"
                className="font-label text-label-md text-light-on-surface"
              >
                Tài khoản / Alias
              </label>
              <input
                id="audit-label-input"
                data-testid="audit-label-input"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="VD: vcb hoặc vcb sig"
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="audit-real-input"
                className="font-label text-label-md text-light-on-surface"
              >
                Số dư thực tế (VND)
              </label>
              <input
                id="audit-real-input"
                data-testid="audit-real-input"
                type="text"
                value={real}
                onChange={(e) => setReal(e.target.value)}
                placeholder="VD: 99,000,000"
                className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-lg text-light-on-surface"
            >
              Đóng
            </button>
            <button
              type="submit"
              data-testid="btn-audit-submit"
              disabled={isLoading}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-50"
            >
              {isLoading ? "Đang đối soát..." : "Kiểm tra lệch"}
            </button>
          </div>
        </form>

        {candidates.length > 0 && (
          <div
            data-testid="audit-ambiguity-box"
            className="p-gutter-md rounded-md bg-warning-container text-on-warning-container border border-warning/30 flex flex-col gap-gutter-sm"
          >
            <div className="flex items-start gap-2 text-body-sm">
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Phát hiện nhiều tài khoản khớp với <strong>{label}</strong>.
                Chọn 1 tài khoản để lưu alias và đối soát:
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {candidates.map((cand) => (
                <button
                  key={cand}
                  type="button"
                  data-testid="audit-candidate-btn"
                  disabled={isLoading}
                  onClick={() => void handleSelectCandidate(cand)}
                  className="px-3 py-1.5 rounded bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container font-label text-label-sm"
                >
                  {cand}
                </button>
              ))}
            </div>
          </div>
        )}

        {errorMsg && candidates.length === 0 && (
          <div
            role="alert"
            data-testid="audit-error"
            className="p-gutter-md rounded bg-light-error-container text-light-on-error-container text-body-sm flex items-start gap-gutter-sm"
          >
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{errorMsg}</span>
          </div>
        )}

        {results.length > 0 && (
          <div className="overflow-x-auto border border-light-outline-variant rounded-md">
            <table
              data-testid="audit-result-table"
              className="w-full text-left text-body-sm"
            >
              <thead className="bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm">
                <tr>
                  <th className="px-3 py-2">Tài khoản</th>
                  <th className="px-3 py-2 text-right">Real</th>
                  <th className="px-3 py-2 text-right">DB</th>
                  <th className="px-3 py-2 text-right">Lệch (Real − DB)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {results.map((row) => (
                  <tr key={row.label} className="tabular-nums">
                    <td className="px-3 py-2 font-label text-label-sm text-light-on-surface">
                      {row.label}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {formatVnd(row.real)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {formatVnd(row.db)}
                    </td>
                    <td
                      data-testid="audit-delta"
                      className={`px-3 py-2 text-right font-semibold ${
                        row.delta === 0
                          ? "text-on-success-container"
                          : "text-on-warning-container"
                      }`}
                    >
                      {formatVnd(row.delta, { signed: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
