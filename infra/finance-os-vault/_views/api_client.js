/**
 * Finance OS v2 — Obsidian Vault Live API Client (_views/api_client.js)
 * Fetches live `/api/v1/views/bootstrap` using a read-scoped Bearer token
 * and falls back to localStorage offline cache with a visible badge.
 */
(function initFinanceOsApiClient(globalScope) {
  const CACHE_KEY = "finance_os_bootstrap_cache_v1";
  const BASE_URL_KEY = "FINANCE_OS_API_BASE";
  const READ_TOKEN_KEY = "FINANCE_OS_READ_TOKEN";

  function getStorage(options) {
    if (options && options.storage) return options.storage;
    if (typeof localStorage !== "undefined") return localStorage;
    return null;
  }

  function formatBadgeTimestamp(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso || "unknown");
    return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
  }

  function mountOfflineBadge(container, badgeText) {
    if (!container || typeof document === "undefined") return;
    let el = container.querySelector(".fin-offline-badge");
    if (!el) {
      el = document.createElement("div");
      el.className = "fin-offline-badge";
      el.style.cssText =
        "display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;background:#fffbeb;color:#92400e;border:1px solid #f59e0b;margin-bottom:8px;";
      container.prepend(el);
    }
    el.textContent = badgeText;
  }

  async function fetchViewsBootstrap(options) {
    const opts = options || {};
    const storage = getStorage(opts);
    const fetchImpl = opts.fetch || globalScope.fetch;
    const apiBase = String(
      opts.apiBase || (storage ? storage.getItem(BASE_URL_KEY) : "") || "",
    )
      .trim()
      .replace(/\/+$/, "");
    const token = String(
      opts.token || (storage ? storage.getItem(READ_TOKEN_KEY) : "") || "",
    ).trim();

    if (!apiBase) {
      throw new Error(
        `Missing API base URL. Set localStorage['${BASE_URL_KEY}'] to your Vercel domain.`,
      );
    }

    try {
      const res = await fetchImpl(`${apiBase}/api/v1/views/bootstrap`, {
        method: "GET",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      const data = json && json.ok && json.data ? json.data : json;
      const savedAt = (data && data.generatedAt) || new Date().toISOString();
      if (storage) {
        storage.setItem(CACHE_KEY, JSON.stringify({ savedAt, data }));
      }
      return { data, fromCache: false, cachedAt: savedAt, badgeText: null };
    } catch (networkErr) {
      const raw = storage ? storage.getItem(CACHE_KEY) : null;
      if (raw) {
        const cached = JSON.parse(raw);
        const badgeText = `Offline cache — ${formatBadgeTimestamp(cached.savedAt)}`;
        mountOfflineBadge(opts.container, badgeText);
        return {
          data: cached.data,
          fromCache: true,
          cachedAt: cached.savedAt,
          badgeText,
        };
      }
      const msg = networkErr instanceof Error ? networkErr.message : String(networkErr);
      throw new Error(`Finance OS API unreachable and no offline cache exists: ${msg}`);
    }
  }

  const api = { CACHE_KEY, BASE_URL_KEY, READ_TOKEN_KEY, fetchViewsBootstrap };
  globalScope.FinanceOsApiClient = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
