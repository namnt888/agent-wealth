import { useCallback, useEffect, useRef, useState } from "react";
import { getMockVibMaxData } from "../data/mockVibMax";
import {
  type AuthSessionStatus,
  checkAuthSession,
  fetchDashboardForEntity,
  getSavedBridgeConfig,
  isForceMockMode,
  loginAuthSession,
  logoutAuthSession,
  saveBridgeConfig,
} from "../services/financeApi";
import type {
  BridgeConfig,
  CardDashboardData,
  EntitySelection,
  NavCatalog,
} from "../types/finance";
import { parseRouteFromPathname, resolveEntityBySlug } from "../utils/urlSlug";

const DEFAULT_ENTITY: EntitySelection = {
  kind: "card",
  id: "17df3cd5-a04d-4a38-8337-1ec72775cd4e",
  name: "Vib Max",
};

const NAV_CATALOG_CACHE_KEY = "finledger_nav_catalog_cache_v1";

function readCachedNavCatalog(): NavCatalog | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(NAV_CATALOG_CACHE_KEY);
    if (!raw) return undefined;
    return JSON.parse(raw) as NavCatalog;
  } catch {
    return undefined;
  }
}

function writeCachedNavCatalog(catalog?: NavCatalog): void {
  if (typeof window === "undefined" || !catalog) return;
  try {
    window.localStorage.setItem(NAV_CATALOG_CACHE_KEY, JSON.stringify(catalog));
  } catch {
    // Ignore storage quota errors
  }
}

function getInitialEntityFromUrl(): EntitySelection {
  if (typeof window === "undefined") return DEFAULT_ENTITY;
  const parsed = parseRouteFromPathname(window.location.pathname);
  if (parsed && parsed.page === "entity") {
    const cached = readCachedNavCatalog();
    const resolved = resolveEntityBySlug(parsed.kind, parsed.slug, cached);
    if (resolved) return resolved;
  }
  return DEFAULT_ENTITY;
}

export function useFinanceData() {
  const forceMock = isForceMockMode();
  const [cycle, setCycle] = useState<string>("2026-12");
  const [selectedEntity, setSelectedEntity] = useState<EntitySelection>(() =>
    getInitialEntityFromUrl(),
  );
  const [data, setData] = useState<CardDashboardData>(() =>
    getMockVibMaxData("2026-12"),
  );
  const [authChecked, setAuthChecked] = useState<boolean>(forceMock);
  const [session, setSession] = useState<AuthSessionStatus>({
    authenticated: forceMock,
    scope: forceMock ? "read" : null,
  });
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [bridgeConfig, setBridgeConfig] = useState<BridgeConfig>(() =>
    getSavedBridgeConfig(),
  );
  const reqSeqRef = useRef<number>(0);

  const loadData = useCallback(
    async (
      targetEntity: EntitySelection,
      targetCycle: string,
      override?: BridgeConfig,
      forceRefresh = false,
    ) => {
      const seq = ++reqSeqRef.current;
      setIsSyncing(true);
      try {
        const result = await fetchDashboardForEntity(
          targetEntity,
          targetCycle,
          override,
          forceRefresh,
        );
        if (seq !== reqSeqRef.current) return;
        if (result.source === "live" && result.navCatalog) {
          writeCachedNavCatalog(result.navCatalog);
        }
        setData(result);
        setSyncError(null);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        const message =
          err instanceof Error ? err.message : "Lỗi đồng bộ API Gateway";
        setSyncError(message);
        setData((prev) =>
          prev.source === "live" ? prev : getMockVibMaxData(targetCycle),
        );
      } finally {
        if (seq === reqSeqRef.current) {
          setIsSyncing(false);
        }
      }
    },
    [],
  );

  // Check HttpOnly session cookie once on mount (unless ?mock=1)
  useEffect(() => {
    if (forceMock) {
      setAuthChecked(true);
      return;
    }
    let cancelled = false;
    checkAuthSession()
      .then((status) => {
        if (cancelled) return;
        setSession(status);
        setAuthChecked(true);
      })
      .catch(() => {
        if (cancelled) return;
        setSession({ authenticated: false, scope: null });
        setAuthChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [forceMock]);

  useEffect(() => {
    if (!forceMock && (!authChecked || !session.authenticated)) {
      return;
    }
    void loadData(selectedEntity, cycle);
  }, [
    forceMock,
    authChecked,
    session.authenticated,
    selectedEntity,
    cycle,
    loadData,
  ]);

  const connectLiveBridge = useCallback(
    async (nextConfig: BridgeConfig) => {
      saveBridgeConfig(nextConfig);
      setBridgeConfig(nextConfig);

      if (nextConfig.token.trim()) {
        setIsSyncing(true);
        const login = await loginAuthSession(
          nextConfig.token,
          nextConfig.bridgeUrl,
        );
        if (!login.ok) {
          setIsSyncing(false);
          setSyncError(login.message);
          return;
        }
        setSession(login.session);
        setSyncError(null);
        await loadData(selectedEntity, cycle, nextConfig, true);
        return;
      }

      if (session.authenticated) {
        await loadData(selectedEntity, cycle, nextConfig, true);
      }
    },
    [selectedEntity, cycle, loadData, session.authenticated],
  );

  const signOut = useCallback(async () => {
    await logoutAuthSession(bridgeConfig.bridgeUrl);
    setSession({ authenticated: false, scope: null });
    setSyncError(null);
    setData(getMockVibMaxData(cycle));
  }, [bridgeConfig.bridgeUrl, cycle]);

  const switchToMockMode = useCallback(() => {
    setSyncError(null);
    setData(getMockVibMaxData(cycle));
  }, [cycle]);

  return {
    cycle,
    setCycle,
    selectedEntity,
    selectEntity: setSelectedEntity,
    data,
    authChecked,
    isAuthenticated: forceMock || session.authenticated,
    authScope: session.scope,
    isSyncing,
    syncError,
    bridgeConfig,
    forceMock,
    connectLiveBridge,
    signOut,
    switchToMockMode,
    refresh: () => loadData(selectedEntity, cycle, undefined, true),
  };
}
