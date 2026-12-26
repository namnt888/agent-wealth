import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

const CLIENT_PATH = resolve(
  process.cwd(),
  "../../infra/finance-os-vault/_views/api_client.js",
);

const require = createRequire(import.meta.url);
const vaultClient = require(CLIENT_PATH) as {
  CACHE_KEY: string;
  BASE_URL_KEY: string;
  READ_TOKEN_KEY: string;
  fetchViewsBootstrap: (options: {
    apiBase?: string;
    token?: string;
    storage: {
      getItem: (k: string) => string | null;
      setItem: (k: string, v: string) => void;
    };
    fetch: typeof fetch;
    container?: {
      querySelector: (s: string) => { textContent: string } | null;
      prepend: (el: { className: string; textContent: string }) => void;
    };
  }) => Promise<{
    data: unknown;
    fromCache: boolean;
    cachedAt: string;
    badgeText: string | null;
  }>;
};

function createMemoryStorage(initial?: Record<string, string>) {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe("Obsidian vault _views/api_client.js", () => {
  it("contains zero references to neon_snapshot.json", () => {
    const src = readFileSync(CLIENT_PATH, "utf8");
    expect(src).not.toContain("neon_snapshot.json");
    expect(src).not.toContain("sync_snapshot.py");
  });

  it("fetches live bootstrap with Bearer token and caches payload in localStorage", async () => {
    const storage = createMemoryStorage({
      [vaultClient.BASE_URL_KEY]: "https://finance.example.com",
      [vaultClient.READ_TOKEN_KEY]: "obs-read-tok",
    });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          data: {
            generatedAt: "2026-12-25T10:00:00.000Z",
            accounts: [{ accountName: "VCB Salad" }],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const res = await vaultClient.fetchViewsBootstrap({
      storage,
      fetch: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://finance.example.com/api/v1/views/bootstrap",
      {
        method: "GET",
        headers: { Authorization: "Bearer obs-read-tok" },
      },
    );
    expect(res.fromCache).toBe(false);
    expect(res.badgeText).toBeNull();
    expect(storage.getItem(vaultClient.CACHE_KEY)).toContain("VCB Salad");
  });

  it("falls back to localStorage cache with Offline cache badge when offline", async () => {
    const storage = createMemoryStorage({
      [vaultClient.BASE_URL_KEY]: "https://finance.example.com",
      [vaultClient.CACHE_KEY]: JSON.stringify({
        savedAt: "2026-12-24T08:30:00.000Z",
        data: { accounts: [{ accountName: "Vib Max" }] },
      }),
    });
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("Network down"));

    const res = await vaultClient.fetchViewsBootstrap({
      storage,
      fetch: fetchMock,
    });

    expect(res.fromCache).toBe(true);
    expect(res.badgeText).toContain("Offline cache —");
    expect(res.badgeText).toContain("2026-12-24 08:30:00 UTC");
    expect(res.data).toEqual({ accounts: [{ accountName: "Vib Max" }] });
  });

  it("throws explicit error when offline and no cache exists", async () => {
    const storage = createMemoryStorage({
      [vaultClient.BASE_URL_KEY]: "https://finance.example.com",
    });
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("ECONNREFUSED"));

    await expect(
      vaultClient.fetchViewsBootstrap({ storage, fetch: fetchMock }),
    ).rejects.toThrow("no offline cache exists");
  });
});
