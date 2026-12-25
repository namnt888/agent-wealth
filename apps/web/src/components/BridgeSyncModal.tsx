import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Database,
  LogOut,
  X,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import type { BridgeConfig } from "../types/finance";

interface BridgeSyncModalProps {
  open: boolean;
  onClose: () => void;
  config: BridgeConfig;
  source: "mock" | "live";
  lastSyncedAt: string;
  syncError: string | null;
  forceMock: boolean;
  isSyncing: boolean;
  onSaveAndSync: (config: BridgeConfig) => Promise<void>;
  onSwitchToMock: () => void;
  onSignOut?: () => Promise<void>;
}

export function BridgeSyncModal({
  open,
  onClose,
  config,
  source,
  lastSyncedAt,
  syncError,
  forceMock,
  isSyncing,
  onSaveAndSync,
  onSwitchToMock,
  onSignOut,
}: BridgeSyncModalProps) {
  const [bridgeUrl, setBridgeUrl] = useState(config.bridgeUrl);
  const [token, setToken] = useState("");

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSaveAndSync({ bridgeUrl, token });
    setToken("");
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
        aria-labelledby="bridge-modal-title"
        className="bg-light-surface border border-light-outline-variant rounded-md max-w-md w-full p-gutter-xl flex flex-col gap-gutter-lg shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
      >
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-8 h-8 rounded bg-light-surface-container flex items-center justify-center text-light-on-surface">
              <Cloud className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h3
                id="bridge-modal-title"
                className="font-title text-title-md text-light-on-surface"
              >
                Kết nối Finance OS API Gateway
              </h3>
              <p className="font-label text-label-sm text-light-on-surface-variant">
                Đồng bộ Next.js{" "}
                <code className="font-mono">/api/v1/views/bootstrap</code>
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

        {/* Status Banner */}
        <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            {source === "live" ? (
              <CheckCircle2
                className="w-4 h-4 text-on-success-container shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Database
                className="w-4 h-4 text-light-on-surface-variant shrink-0"
                aria-hidden="true"
              />
            )}
            <div>
              <p className="font-label text-label-md text-light-on-surface">
                {source === "live"
                  ? "Đang kết nối Live API (HttpOnly Session)"
                  : "Đang dùng Deterministic Mock Mode"}
              </p>
              <p className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                Cập nhật: {lastSyncedAt}
              </p>
            </div>
          </div>
        </div>

        {forceMock && (
          <div className="p-gutter-md rounded bg-warning-container text-on-warning-container text-body-sm flex items-start gap-gutter-sm">
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              URL đang có tham số <code className="font-mono">?mock=1</code> nên
              chế độ Mock được khóa cứng để phục vụ demo &amp; Playwright test.
            </span>
          </div>
        )}

        {syncError && (
          <div className="p-gutter-md rounded bg-light-error-container text-light-on-error-container text-body-sm flex items-start gap-gutter-sm">
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{syncError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="bridge-url-input"
              className="font-label text-label-md text-light-on-surface"
            >
              API Base URL (mặc định: same-origin)
            </label>
            <input
              id="bridge-url-input"
              type="text"
              value={bridgeUrl}
              onChange={(e) => setBridgeUrl(e.target.value)}
              placeholder="Để trống để dùng /api/v1/*"
              className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="bridge-token-input"
              className="font-label text-label-md text-light-on-surface"
            >
              Đổi API Token (tùy chọn — tạo phiên HttpOnly mới)
            </label>
            <input
              id="bridge-token-input"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Nhập API_READ_TOKEN hoặc API_WRITE_TOKEN"
              className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => {
                  onSwitchToMock();
                  onClose();
                }}
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-label-lg text-light-on-surface"
              >
                Mock Mode
              </button>
              {onSignOut && !forceMock && (
                <button
                  type="button"
                  data-testid="btn-sign-out"
                  onClick={() => {
                    void onSignOut();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded border border-light-error/30 bg-light-error-container text-light-on-error-container hover:opacity-90 font-label text-label-lg"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đăng xuất</span>
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={isSyncing}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-50"
            >
              {isSyncing ? "Đang đồng bộ..." : "Làm mới Live"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
