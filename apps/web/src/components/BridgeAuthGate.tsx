import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { BridgeConfig } from "../types/finance";

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
        ready?: () => void;
        expand?: () => void;
      };
    };
  }
}

interface BridgeAuthGateProps {
  defaultUrl: string;
  isSyncing: boolean;
  syncError: string | null;
  onUnlock: (config: BridgeConfig) => Promise<void>;
}

export function BridgeAuthGate({
  defaultUrl,
  isSyncing,
  syncError,
  onUnlock,
}: BridgeAuthGateProps) {
  const [url, setUrl] = useState(defaultUrl || "");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [miniAppChecking, setMiniAppChecking] = useState(false);

  useEffect(() => {
    const webApp = window.Telegram?.WebApp;
    const initData = webApp?.initData?.trim();
    if (!initData) return;

    webApp?.ready?.();
    webApp?.expand?.();
    setMiniAppChecking(true);

    void fetch("/api/v1/auth/telegram-miniapp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ initData }),
    })
      .then((res) => {
        if (res.ok) {
          window.location.reload();
        } else {
          setLocalError("Không thể tự đăng nhập Telegram Mini App.");
        }
      })
      .catch(() => {
        setLocalError("Lỗi mạng khi xác thực Telegram Mini App.");
      })
      .finally(() => {
        setMiniAppChecking(false);
      });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedToken = token.trim();
    const trimmedUrl = url.trim();
    if (!trimmedToken) {
      setLocalError("Vui lòng nhập API Token để mở khóa Finance OS v2.");
      return;
    }
    setLocalError(null);
    await onUnlock({ bridgeUrl: trimmedUrl, token: trimmedToken });
  };

  const displayError = localError || syncError;

  return (
    <div
      data-testid="bridge-auth-gate"
      className="min-h-screen bg-light-background flex items-center justify-center p-gutter-xl"
    >
      <div className="w-full max-w-md bg-light-surface border border-light-outline-variant rounded-lg shadow-sm p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Đăng nhập FinLedger Live
            </h1>
            <p className="text-body-sm text-light-on-surface-variant">
              Xác thực API Token để tạo phiên HttpOnly bảo mật.
            </p>
          </div>
        </div>

        {displayError && (
          <div
            role="alert"
            data-testid="auth-error-banner"
            className="rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30 px-3 py-2.5 text-body-sm flex items-start gap-2"
          >
            <AlertTriangle
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{displayError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="bridge-token-input"
              className="font-label text-label-md text-light-on-surface"
            >
              API Token
            </label>
            <div className="relative flex items-center">
              <KeyRound
                className="w-4 h-4 text-light-on-surface-variant absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="bridge-token-input"
                data-testid="auth-token-input"
                type={showToken ? "text" : "password"}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Nhập BRIDGE_API_TOKEN (hoặc API_READ_TOKEN)..."
                autoComplete="current-password"
                className="w-full h-10 pl-9 pr-10 rounded-md bg-light-surface border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
              <button
                type="button"
                aria-label={showToken ? "Ẩn token" : "Hiện token"}
                onClick={() => setShowToken((prev) => !prev)}
                className="absolute right-2.5 p-1 rounded text-light-on-surface-variant hover:text-light-on-surface"
              >
                {showToken ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <details className="text-body-sm text-light-on-surface-variant">
            <summary className="cursor-pointer select-none hover:text-light-on-surface">
              Cấu hình API Base URL nâng cao
            </summary>
            <div className="mt-2">
              <input
                type="text"
                data-testid="auth-url-input"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Để trống để dùng same-origin /api/v1/*"
                className="w-full h-9 px-3 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </div>
          </details>

          <button
            type="submit"
            data-testid="btn-auth-unlock"
            disabled={isSyncing || miniAppChecking}
            className="w-full h-10 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 disabled:opacity-60 transition-opacity inline-flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>
              {miniAppChecking
                ? "Đang xác thực Telegram..."
                : isSyncing
                  ? "Đang xác thực..."
                  : "Mở khóa Live DB"}
            </span>
          </button>
        </form>

        <p className="text-[12px] text-light-on-surface-variant text-center">
          Token chỉ gửi một lần để thiết lập cookie{" "}
          <code className="font-mono">HttpOnly</code> — không lưu trên{" "}
          <code className="font-mono">localStorage</code>.
        </p>
      </div>
    </div>
  );
}
