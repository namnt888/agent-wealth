import {
  AlertCircle,
  CheckCircle2,
  Keyboard,
  RotateCcw,
  Settings,
  Tag,
} from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  type AliasItem,
  listAliasesApi,
  setAliasApi,
} from "../services/financeApi";

export const SEARCH_SHORTCUT_STORAGE_KEY = "finledger_search_shortcut";
export const SHORTCUT_CHANGE_EVENT = "finledger:shortcut-changed";

export interface SearchShortcutConfig {
  metaOrCtrl: boolean;
  shift?: boolean;
  alt?: boolean;
  key: string;
}

export const DEFAULT_SEARCH_SHORTCUT: SearchShortcutConfig = {
  metaOrCtrl: true,
  shift: false,
  alt: false,
  key: "k",
};

const MODIFIER_ONLY_KEYS = new Set([
  "meta",
  "control",
  "ctrl",
  "shift",
  "alt",
  "option",
  "os",
  "altgraph",
  "capslock",
  "dead",
]);

function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return true;
  return /mac|iphone|ipad|ipod/i.test(
    navigator.platform || navigator.userAgent || "",
  );
}

export function getSavedSearchShortcut(): SearchShortcutConfig {
  if (typeof window === "undefined") return DEFAULT_SEARCH_SHORTCUT;
  try {
    const raw = window.localStorage.getItem(SEARCH_SHORTCUT_STORAGE_KEY);
    if (!raw) return DEFAULT_SEARCH_SHORTCUT;

    const trimmed = raw.trim();
    if (trimmed.startsWith("{")) {
      const parsed = JSON.parse(trimmed) as Partial<SearchShortcutConfig>;
      if (
        parsed &&
        typeof parsed.key === "string" &&
        parsed.key.trim().length > 0 &&
        parsed.metaOrCtrl !== false
      ) {
        return {
          metaOrCtrl: true,
          shift: Boolean(parsed.shift),
          alt: Boolean(parsed.alt),
          key: parsed.key.trim().toLowerCase(),
        };
      }
    } else if (trimmed.includes("+")) {
      const parts = trimmed.split("+").map((p) => p.trim().toLowerCase());
      const key = parts[parts.length - 1];
      if (key && !MODIFIER_ONLY_KEYS.has(key)) {
        return {
          metaOrCtrl:
            parts.includes("cmd") ||
            parts.includes("meta") ||
            parts.includes("ctrl") ||
            true,
          shift: parts.includes("shift"),
          alt: parts.includes("alt") || parts.includes("opt"),
          key,
        };
      }
    }
  } catch {
    // Fallback to default shortcut
  }
  return DEFAULT_SEARCH_SHORTCUT;
}

export function saveSearchShortcut(
  shortcut: SearchShortcutConfig,
): SearchShortcutConfig {
  const normalized: SearchShortcutConfig = {
    metaOrCtrl: true,
    shift: Boolean(shortcut.shift),
    alt: Boolean(shortcut.alt),
    key: shortcut.key.trim().toLowerCase() || "k",
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      SEARCH_SHORTCUT_STORAGE_KEY,
      JSON.stringify(normalized),
    );
    window.dispatchEvent(
      new CustomEvent(SHORTCUT_CHANGE_EVENT, { detail: normalized }),
    );
  }
  return normalized;
}

export function resetSearchShortcut(): SearchShortcutConfig {
  return saveSearchShortcut(DEFAULT_SEARCH_SHORTCUT);
}

export function formatShortcutLabel(shortcut: SearchShortcutConfig): string {
  const mac = isMacPlatform();
  const parts: string[] = [];
  if (shortcut.metaOrCtrl) {
    parts.push(mac ? "⌘" : "Ctrl");
  }
  if (shortcut.shift) {
    parts.push(mac ? "⇧" : "Shift");
  }
  if (shortcut.alt) {
    parts.push(mac ? "⌥" : "Alt");
  }
  const keyDisplay =
    shortcut.key === " "
      ? "Space"
      : shortcut.key.length === 1
        ? shortcut.key.toUpperCase()
        : shortcut.key.charAt(0).toUpperCase() + shortcut.key.slice(1);
  parts.push(keyDisplay);
  return mac ? parts.join("") : parts.join("+");
}

export function matchesShortcutEvent(
  e: KeyboardEvent,
  shortcut: SearchShortcutConfig,
): boolean {
  const hasMetaOrCtrl = e.metaKey || e.ctrlKey;
  if (shortcut.metaOrCtrl && !hasMetaOrCtrl) return false;
  if (Boolean(shortcut.shift) !== e.shiftKey) return false;
  if (Boolean(shortcut.alt) !== e.altKey) return false;
  return e.key.toLowerCase() === shortcut.key.toLowerCase();
}

export interface SettingsViewProps {
  onShortcutChange?: (shortcut: SearchShortcutConfig) => void;
  accountNames?: string[];
  personNames?: string[];
}

export function SettingsView({
  onShortcutChange,
  accountNames = [],
  personNames = [],
}: SettingsViewProps) {
  const [shortcut, setShortcut] = useState<SearchShortcutConfig>(() =>
    getSavedSearchShortcut(),
  );
  const [isRecording, setIsRecording] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Alias Manager state
  const [aliases, setAliases] = useState<AliasItem[]>([]);
  const [aliasInput, setAliasInput] = useState("");
  const [aliasTargetType, setAliasTargetType] = useState<"account" | "person">(
    "account",
  );
  const [aliasTargetName, setAliasTargetName] = useState("");
  const [aliasLoading, setAliasLoading] = useState(false);
  const [aliasError, setAliasError] = useState<string | null>(null);
  const [aliasNotice, setAliasNotice] = useState<string | null>(null);

  const loadAliases = useCallback(async () => {
    setAliasLoading(true);
    try {
      const list = await listAliasesApi();
      setAliases(list);
      setAliasError(null);
    } catch (err) {
      setAliasError(
        err instanceof Error ? err.message : "Không thể tải danh sách alias",
      );
    } finally {
      setAliasLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAliases();
  }, [loadAliases]);

  const handleSaveAlias = async (e: FormEvent) => {
    e.preventDefault();
    const alias = aliasInput.trim();
    const targetName = aliasTargetName.trim();
    if (!alias || !targetName) {
      setAliasError("Vui lòng nhập tên viết tắt và tên chuẩn.");
      return;
    }
    setAliasLoading(true);
    setAliasError(null);
    setAliasNotice(null);
    try {
      const res = await setAliasApi({
        alias,
        targetName,
        targetType: aliasTargetType,
      });
      if (!res.ok) {
        setAliasError(res.message);
        return;
      }
      setAliasInput("");
      setAliasTargetName("");
      setAliasNotice(
        `Đã lưu alias "${res.data.alias}" → "${res.data.targetName}"`,
      );
      await loadAliases();
    } catch (err) {
      setAliasError(err instanceof Error ? err.message : "Không thể lưu alias");
    } finally {
      setAliasLoading(false);
    }
  };

  const targetSuggestions =
    aliasTargetType === "person" ? personNames : accountNames;

  useEffect(() => {
    if (!isRecording) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setIsRecording(false);
        setErrorMsg(null);
        return;
      }

      const keyLower = (e.key || "").toLowerCase();
      if (!keyLower || MODIFIER_ONLY_KEYS.has(keyLower)) {
        return;
      }

      if (!e.metaKey && !e.ctrlKey) {
        setErrorMsg(
          "Phím tắt bắt buộc phải có Cmd (⌘) hoặc Ctrl kết hợp với một phím khác (VD: Cmd+K, Ctrl+Shift+P).",
        );
        return;
      }

      const next = saveSearchShortcut({
        metaOrCtrl: true,
        shift: e.shiftKey,
        alt: e.altKey,
        key: keyLower,
      });
      setShortcut(next);
      onShortcutChange?.(next);
      setIsRecording(false);
      setErrorMsg(null);
      setSavedNotice(`Đã lưu phím tắt mới: ${formatShortcutLabel(next)}`);
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isRecording, onShortcutChange]);

  const handleReset = () => {
    const next = resetSearchShortcut();
    setShortcut(next);
    onShortcutChange?.(next);
    setIsRecording(false);
    setErrorMsg(null);
    setSavedNotice(
      `Đã đặt lại phím tắt mặc định: ${formatShortcutLabel(next)}`,
    );
  };

  return (
    <section
      data-testid="settings-page"
      className="flex flex-col gap-gutter-lg max-w-3xl w-full min-w-0"
    >
      {/* Page Header */}
      <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex items-center gap-gutter-md">
        <span className="w-10 h-10 rounded-md bg-light-surface-container flex items-center justify-center text-light-on-surface shrink-0">
          <Settings className="w-5 h-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="font-title text-title-lg text-light-on-surface">
            Cài đặt hệ thống
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Tùy chỉnh phím tắt tìm kiếm nhanh và trải nghiệm làm việc trên
            FinLedger
          </p>
        </div>
      </div>

      {/* Keyboard Shortcut Recorder Card */}
      <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex items-start gap-gutter-md">
            <span className="w-9 h-9 rounded bg-batch-container text-on-batch-container flex items-center justify-center shrink-0 mt-0.5">
              <Keyboard className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-title text-title-md text-light-on-surface">
                Phím tắt Tìm kiếm nhanh (Global Quick Search)
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                Mở nhanh hộp tìm kiếm Ngân hàng, Thẻ, Thành viên công nợ và UUID
                giao dịch từ mọi trang. Bắt buộc dùng tổ hợp{" "}
                <strong className="text-light-on-surface">Cmd</strong> hoặc{" "}
                <strong className="text-light-on-surface">Ctrl</strong> + phím
                bất kỳ.
              </p>
            </div>
          </div>

          <div
            data-testid="current-shortcut-badge"
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-md bg-light-surface-container border border-light-outline-variant font-mono text-title-sm text-light-on-surface shrink-0"
          >
            {formatShortcutLabel(shortcut)}
          </div>
        </div>

        {/* Recording Box */}
        <div
          className={`p-gutter-lg rounded-md border flex flex-wrap items-center justify-between gap-gutter-md transition-colors ${
            isRecording
              ? "bg-info-container/40 border-info"
              : "bg-light-surface-container-low border-light-outline-variant"
          }`}
        >
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface">
              {isRecording
                ? "Đang lắng nghe tổ hợp phím..."
                : 'Nhấn "Đổi phím tắt" rồi bấm tổ hợp phím mong muốn'}
            </span>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              {isRecording
                ? "Hãy bấm Cmd/Ctrl + phím (VD: Cmd+K hoặc Ctrl+Shift+F). Bấm Esc để hủy."
                : `Mặc định: Cmd/Ctrl + K • Lưu cục bộ (${SEARCH_SHORTCUT_STORAGE_KEY})`}
            </span>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              data-testid="btn-record-shortcut"
              onClick={() => {
                setErrorMsg(null);
                setSavedNotice(null);
                setIsRecording((prev) => !prev);
              }}
              className={`h-9 px-gutter-md rounded-md font-label text-label-md transition-colors ${
                isRecording
                  ? "bg-light-error-container text-light-on-error-container hover:opacity-90"
                  : "bg-light-primary text-light-on-primary hover:opacity-95"
              }`}
            >
              {isRecording ? "Hủy ghi phím" : "Đổi phím tắt"}
            </button>

            <button
              type="button"
              data-testid="btn-reset-shortcut"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 h-9 px-gutter-md rounded-md border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-md transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đặt lại mặc định</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            data-testid="shortcut-error"
            role="alert"
            className="p-gutter-md rounded bg-light-error-container text-light-on-error-container font-body text-body-sm flex items-start gap-gutter-sm"
          >
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{errorMsg}</span>
          </div>
        )}

        {savedNotice && !errorMsg && (
          <div
            data-testid="shortcut-saved-notice"
            className="p-gutter-md rounded bg-success-container text-on-success-container font-body text-body-sm flex items-center gap-gutter-sm"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{savedNotice}</span>
          </div>
        )}
      </div>

      {/* Alias Manager Card */}
      <div
        data-testid="alias-manager"
        className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg"
      >
        <div className="flex items-start gap-gutter-md">
          <span className="w-9 h-9 rounded bg-info-container text-on-info-container flex items-center justify-center shrink-0 mt-0.5">
            <Tag className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-title text-title-md text-light-on-surface">
              Quản lý Alias (Tên viết tắt)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
              Ánh xạ từ viết tắt sang tên chuẩn tài khoản hoặc thành viên thông
              qua <code className="font-mono">/api/v1/aliases</code>.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSaveAlias(e)}
          className="grid grid-cols-1 sm:grid-cols-4 gap-gutter-sm items-end"
        >
          <div className="flex flex-col gap-1">
            <label
              htmlFor="alias-input"
              className="font-label text-label-sm text-light-on-surface"
            >
              Alias
            </label>
            <input
              id="alias-input"
              data-testid="alias-input"
              type="text"
              value={aliasInput}
              onChange={(e) => setAliasInput(e.target.value)}
              placeholder="VD: salad"
              className="h-9 px-3 rounded-md bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="alias-target-type"
              className="font-label text-label-sm text-light-on-surface"
            >
              Loại
            </label>
            <select
              id="alias-target-type"
              data-testid="alias-target-type"
              value={aliasTargetType}
              onChange={(e) =>
                setAliasTargetType(e.target.value as "account" | "person")
              }
              className="h-9 px-2.5 rounded-md bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            >
              <option value="account">Tài khoản</option>
              <option value="person">Thành viên</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="alias-target-name"
              className="font-label text-label-sm text-light-on-surface"
            >
              Tên chuẩn
            </label>
            <input
              id="alias-target-name"
              data-testid="alias-target-name"
              type="text"
              list="alias-target-suggestions"
              value={aliasTargetName}
              onChange={(e) => setAliasTargetName(e.target.value)}
              placeholder="VD: VCB Salad"
              className="h-9 px-3 rounded-md bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            <datalist id="alias-target-suggestions">
              {targetSuggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <button
            type="submit"
            data-testid="btn-save-alias"
            disabled={aliasLoading}
            className="h-9 px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-95 disabled:opacity-50 transition-opacity"
          >
            {aliasLoading ? "Đang lưu..." : "Lưu alias"}
          </button>
        </form>

        {aliasError && (
          <div
            role="alert"
            data-testid="alias-error"
            className="p-gutter-md rounded bg-light-error-container text-light-on-error-container font-body text-body-sm flex items-start gap-gutter-sm"
          >
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{aliasError}</span>
          </div>
        )}

        {aliasNotice && !aliasError && (
          <div
            data-testid="alias-saved-notice"
            className="p-gutter-md rounded bg-success-container text-on-success-container font-body text-body-sm flex items-center gap-gutter-sm"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{aliasNotice}</span>
          </div>
        )}

        <div className="border border-light-outline-variant rounded-md overflow-hidden">
          <table
            data-testid="alias-list"
            className="w-full text-left text-body-sm"
          >
            <thead className="bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm">
              <tr>
                <th className="px-3 py-2">Alias</th>
                <th className="px-3 py-2">Loại</th>
                <th className="px-3 py-2">Tên chuẩn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {aliases.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="px-3 py-4 text-center text-light-on-surface-variant text-label-sm"
                  >
                    Chưa có alias nào
                  </td>
                </tr>
              ) : (
                aliases.map((item) => (
                  <tr key={`${item.targetType}:${item.alias}`}>
                    <td className="px-3 py-2 font-mono text-mono-sm text-light-on-surface">
                      {item.alias}
                    </td>
                    <td className="px-3 py-2 text-light-on-surface-variant">
                      {item.targetType === "person"
                        ? "Thành viên"
                        : "Tài khoản"}
                    </td>
                    <td className="px-3 py-2 font-label text-label-sm text-light-on-surface">
                      {item.targetName}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
