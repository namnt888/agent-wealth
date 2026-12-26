import type { EntityKind, EntitySelection, NavCatalog } from "../types/finance";

export type RoutePage =
  "overview" | "entity" | "services" | "batches" | "settings";

export type ParsedRoute =
  | { page: "overview" | "services" | "batches" | "settings" }
  | { page: "entity"; kind: EntityKind; slug: string };

/**
 * Convert an entity display name into a clean URL slug (NO UUID).
 * Example: "Vib Max" -> "vib-max", "Vpbank Premier" -> "vpbank-premier", "Như Lê" -> "nhu-le"
 */
export function slugifyEntityName(name: string): string {
  return (name || "")
    .replace(/^@+/, "")
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Compute exact cashback/statement cycle date range `DD.MM–DD.MM`
 * from `(cycleTag: "YYYY-MM", billingDay: 1..31)`.
 * Examples:
 * - ("2026-12", 27) -> "27.11–26.12"
 * - ("2026-05", 11) -> "11.04–10.05"
 * - ("2026-05", 1)  -> "01.05–31.05"
 */
export function computeCycleDateRange(
  cycleTag: string,
  billingDay?: number | null,
): string {
  const cleanTag = (cycleTag || "").trim();
  if (!billingDay || billingDay < 1 || billingDay > 31) return cleanTag;
  const match = cleanTag.match(/^(\d{4})-(\d{2})$/);
  if (!match) return cleanTag;

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return cleanTag;

  const pad2 = (n: number) => String(n).padStart(2, "0");

  if (billingDay === 1) {
    const daysInCurr = new Date(year, month, 0).getDate();
    return `01.${pad2(month)}–${pad2(daysInCurr)}.${pad2(month)}`;
  }

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const daysInPrev = new Date(prevYear, prevMonth, 0).getDate();
  const daysInCurr = new Date(year, month, 0).getDate();

  const startDay = Math.min(billingDay, daysInPrev);
  const endDay = Math.min(billingDay - 1, daysInCurr);

  return `${pad2(startDay)}.${pad2(prevMonth)}–${pad2(endDay)}.${pad2(month)}`;
}

export function buildRoutePath(
  page: RoutePage,
  entity?: Pick<EntitySelection, "kind" | "name"> | null,
): string {
  if (page === "overview") return "/overview";
  if (page === "services") return "/services";
  if (page === "batches") return "/batches";
  if (page === "settings") return "/settings";
  if (entity) {
    const slug = slugifyEntityName(entity.name);
    if (slug) return `/${entity.kind}/${slug}`;
  }
  return "/overview";
}

export function buildFullUrl(path: string, currentSearch?: string): string {
  const search =
    currentSearch !== undefined
      ? currentSearch
      : typeof window !== "undefined"
        ? window.location.search
        : "";
  const params = new URLSearchParams(search);
  const preserved = new URLSearchParams();
  if (params.get("mock") === "1") {
    preserved.set("mock", "1");
  }
  const qs = preserved.toString();
  return qs ? `${path}?${qs}` : path;
}

export function parseRouteFromPathname(pathname: string): ParsedRoute | null {
  const cleaned = (pathname || "/").replace(/\/+$/, "") || "/";
  if (cleaned === "/overview") return { page: "overview" };
  if (cleaned === "/services") return { page: "services" };
  if (cleaned === "/batches") return { page: "batches" };
  if (cleaned === "/settings") return { page: "settings" };

  const match = cleaned.match(/^\/(card|bank|person)\/([^/]+)$/);
  if (match?.[1] && match[2]) {
    const kind = match[1] as EntityKind;
    const slug = decodeURIComponent(match[2]).trim().toLowerCase();
    if (slug) {
      return { page: "entity", kind, slug };
    }
  }
  return null;
}

export function resolveEntityBySlug(
  kind: EntityKind,
  slug: string,
  navCatalog?: NavCatalog,
): EntitySelection | null {
  if (!navCatalog || !slug) return null;
  const list =
    kind === "card"
      ? navCatalog.cards
      : kind === "bank"
        ? navCatalog.banks
        : navCatalog.people;

  const exact = list.find(
    (item) =>
      slugifyEntityName(item.name) === slug || item.id.toLowerCase() === slug,
  );
  if (exact) {
    return {
      kind: exact.kind,
      id: exact.id,
      name:
        exact.kind === "person"
          ? exact.name.replace(/^@+/, "").trim()
          : exact.name,
    };
  }

  // Prefix / substring match within same kind (e.g. /card/sacombank-cashba -> Sacombank Cashback)
  const partial = list.find((item) => {
    const itemSlug = slugifyEntityName(item.name);
    return (
      itemSlug.startsWith(slug) ||
      slug.startsWith(itemSlug) ||
      itemSlug.includes(slug)
    );
  });
  if (partial) {
    return {
      kind: partial.kind,
      id: partial.id,
      name:
        partial.kind === "person"
          ? partial.name.replace(/^@+/, "").trim()
          : partial.name,
    };
  }

  // Fallback: search across all lists in case kind changed (e.g. bank vs card)
  const all = [...navCatalog.cards, ...navCatalog.banks, ...navCatalog.people];
  const fallback = all.find(
    (item) =>
      slugifyEntityName(item.name) === slug || item.id.toLowerCase() === slug,
  );
  if (fallback) {
    return {
      kind: fallback.kind,
      id: fallback.id,
      name:
        fallback.kind === "person"
          ? fallback.name.replace(/^@+/, "").trim()
          : fallback.name,
    };
  }
  return null;
}
