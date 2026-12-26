import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Layers,
  Search,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { buildEntityUrl } from "../services/financeApi";
import type { ServiceItem, SubscriptionItem } from "../types/finance";
import { formatVnd } from "../utils/format";
import { EntityAvatar } from "./ui/EntityAvatar";
import { SelectDropdown } from "./ui/SelectDropdown";

export type EnrichedServiceItem = ServiceItem & {
  accountImageUrl?: string | null;
};

export type EnrichedSubscriptionItem = SubscriptionItem & {
  memberImageUrl?: string | null;
  memberPersonId?: string | null;
};

export interface ServicesViewProps {
  services: EnrichedServiceItem[];
  subscriptions: EnrichedSubscriptionItem[];
  onSelectPerson?: (name: string) => void;
  onSelectAccount?: (name: string) => void;
}

function cleanName(raw?: string | null): string {
  return (raw || "").replace(/^@+/, "").trim();
}

export function ServicesView({
  services,
  subscriptions,
  onSelectPerson,
  onSelectAccount,
}: ServicesViewProps) {
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const subsByServiceId = useMemo(() => {
    const map = new Map<string, EnrichedSubscriptionItem[]>();
    for (const sub of subscriptions) {
      const list = map.get(sub.serviceId) || [];
      list.push(sub);
      map.set(sub.serviceId, list);
    }
    return map;
  }, [subscriptions]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services.filter((srv) => {
      if (statusFilter === "active" && !srv.isActive) return false;
      if (statusFilter === "inactive" && srv.isActive) return false;
      if (!q) return true;
      const srvSubs = subsByServiceId.get(srv.id) || [];
      const memberMatch = srvSubs.some((s) =>
        (s.personName || "").toLowerCase().includes(q),
      );
      return (
        srv.name.toLowerCase().includes(q) ||
        srv.code.toLowerCase().includes(q) ||
        (srv.accountName || "").toLowerCase().includes(q) ||
        memberMatch
      );
    });
  }, [services, statusFilter, searchQuery, subsByServiceId]);

  const stats = useMemo(() => {
    const activeServices = services.filter((s) => s.isActive);
    const monthlyTotal = activeServices.reduce(
      (sum, s) => sum + s.pricePerCycle,
      0,
    );
    const totalSlots = activeServices.reduce((sum, s) => sum + s.totalSlots, 0);
    const activeSubs = subscriptions.filter((sub) => sub.isActive).length;
    const holdingBanks = new Set(
      activeServices.map((s) => s.accountName).filter(Boolean),
    ).size;
    return {
      activeCount: activeServices.length,
      monthlyTotal,
      totalSlots,
      activeSubs,
      holdingBanks,
    };
  }, [services, subscriptions]);

  const handleCopy = (id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(id);
    }
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  return (
    <section
      data-testid="services-page"
      className="flex flex-col gap-gutter-lg min-w-0"
    >
      {/* Header & Controls */}
      <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div>
            <h1 className="text-headline-md text-light-on-surface">
              Dịch vụ &amp; Subscriptions
            </h1>
            <p className="text-body-sm text-light-on-surface-variant mt-0.5">
              Quản lý các gói dịch vụ định kỳ (Google One, YouTube, iCloud…),
              tài khoản giữ tiền và slot thành viên.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm dịch vụ, thành viên..."
                className="h-9 pl-8 pr-3 rounded-md border border-light-outline-variant bg-light-surface text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-tertiary/30 w-52"
              />
            </div>
            <SelectDropdown
              testId="services-status-filter"
              value={statusFilter}
              onChange={(val) =>
                setStatusFilter(val as "all" | "active" | "inactive")
              }
              options={[
                {
                  value: "active",
                  label: "Đang hoạt động",
                  badge: String(stats.activeCount),
                },
                {
                  value: "all",
                  label: "Tất cả dịch vụ",
                  badge: String(services.length),
                },
                {
                  value: "inactive",
                  label: "Đã dừng",
                  badge: String(services.length - stats.activeCount),
                },
              ]}
            />
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
            <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              Gói đang chạy
            </div>
            <div className="text-headline-md text-light-on-surface mt-1 font-mono">
              {stats.activeCount}
              <span className="text-body-sm font-sans text-light-on-surface-variant ml-1">
                / {services.length} gói
              </span>
            </div>
          </div>

          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
            <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              Tổng chi mỗi kỳ
            </div>
            <div className="text-headline-md text-light-on-surface mt-1 font-mono">
              {formatVnd(stats.monthlyTotal)}
            </div>
          </div>

          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
            <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              Slot thành viên
            </div>
            <div className="text-headline-md text-light-on-surface mt-1 font-mono">
              {stats.activeSubs}
              <span className="text-body-sm font-sans text-light-on-surface-variant ml-1">
                / {stats.totalSlots} slot
              </span>
            </div>
          </div>

          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md">
            <div className="text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              Tài khoản thanh toán
            </div>
            <div className="text-headline-md text-light-on-surface mt-1 font-mono">
              {stats.holdingBanks}
              <span className="text-body-sm font-sans text-light-on-surface-variant ml-1">
                tài khoản
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Services Grid */}
      {filteredServices.length === 0 ? (
        <div className="bg-light-surface border border-light-outline-variant rounded-md p-10 text-center">
          <p className="text-title-sm text-light-on-surface">
            Chưa có dịch vụ nào phù hợp
          </p>
          <p className="text-body-sm text-light-on-surface-variant mt-1">
            Kết nối Live Bridge hoặc đổi bộ lọc để xem danh sách dịch vụ từ VPS
            sqld.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg">
          {filteredServices.map((srv) => {
            const srvSubs = subsByServiceId.get(srv.id) || [];
            const activeSubs = srvSubs.filter((s) => s.isActive);
            const usedSlots = activeSubs.length;
            const slotPct =
              srv.totalSlots > 0
                ? Math.min(100, Math.round((usedSlots / srv.totalSlots) * 100))
                : 0;
            const perSlotPrice =
              srv.totalSlots > 0
                ? Math.round(srv.pricePerCycle / srv.totalSlots)
                : srv.pricePerCycle;

            return (
              <article
                key={srv.id}
                data-testid={`service-card-${srv.code || srv.id}`}
                className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
              >
                {/* Card Top */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <EntityAvatar
                      alt={srv.name}
                      fallbackText={srv.code || srv.name}
                      kind="shop"
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-title-md text-light-on-surface truncate">
                          {srv.name}
                        </h2>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            srv.isActive
                              ? "bg-success-container text-on-success-container"
                              : "bg-locked-container text-on-locked-container"
                          }`}
                        >
                          {srv.isActive ? "Đang chạy" : "Tạm dừng"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-body-sm text-light-on-surface-variant mt-0.5 flex-wrap">
                        {srv.accountName ? (
                          <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-light-surface-container-low border border-light-outline-variant/70">
                            <button
                              type="button"
                              onClick={() =>
                                onSelectAccount?.(srv.accountName!)
                              }
                              className="inline-flex items-center gap-1.5 text-light-on-surface hover:text-light-tertiary transition-colors"
                              title={`Xem tài khoản ${srv.accountName}`}
                            >
                              <EntityAvatar
                                src={srv.accountImageUrl}
                                alt={srv.accountName}
                                kind="bank"
                                size="xs"
                              />
                              <span className="font-medium">
                                {srv.accountName}
                              </span>
                            </button>
                            <a
                              href={buildEntityUrl(
                                "bank",
                                srv.accountId || srv.accountName,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="Mở tab mới"
                              aria-label={`Mở ${srv.accountName} trong tab mới`}
                              className="inline-flex items-center text-light-on-surface-variant hover:text-light-tertiary transition-colors ml-0.5"
                            >
                              <ExternalLink
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                            </a>
                          </span>
                        ) : null}
                        {srv.code ? (
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            • {srv.code}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleCopy(srv.id)}
                          title={`Copy ID: ${srv.id}`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-light-surface-container hover:bg-light-surface-container-high text-[11px] font-mono text-light-on-surface-variant transition-colors"
                        >
                          {copiedId === srv.id ? (
                            <>
                              <Check
                                className="w-3 h-3 text-success"
                                aria-hidden="true"
                              />
                              Đã copy
                            </>
                          ) : (
                            <>
                              {srv.id.slice(0, 6)}
                              <Copy className="w-3 h-3" aria-hidden="true" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-title-md font-mono text-light-on-surface">
                      {formatVnd(srv.pricePerCycle)}
                    </div>
                    <div className="text-[11px] text-light-on-surface-variant">
                      {srv.totalSlots > 0
                        ? `${formatVnd(perSlotPrice)} / slot`
                        : "mỗi kỳ"}
                    </div>
                  </div>
                </div>

                {/* Slot Progress */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-label-sm">
                    <span className="text-light-on-surface-variant">
                      Sử dụng slot:{" "}
                      <strong className="text-light-on-surface">
                        {usedSlots}/{srv.totalSlots || "—"}
                      </strong>
                    </span>
                    <span className="font-mono text-light-on-surface-variant">
                      {slotPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full rounded-full bg-light-tertiary transition-all"
                      style={{ width: `${slotPct}%` }}
                    />
                  </div>
                </div>

                {/* Member Subscriptions */}
                <div className="border-t border-light-outline-variant pt-3 flex flex-col gap-2">
                  <div className="text-label-sm text-light-on-surface-variant">
                    Thành viên đăng ký ({srvSubs.length})
                  </div>
                  {srvSubs.length === 0 ? (
                    <div className="text-body-sm text-light-on-surface-variant italic">
                      Chưa phân bổ thành viên nào.
                    </div>
                  ) : (
                    <div className="divide-y divide-light-outline-variant/60 rounded-md border border-light-outline-variant/70 bg-light-surface-container-low">
                      {srvSubs.map((sub) => {
                        const memberName = cleanName(sub.personName);
                        const memberEntityId =
                          sub.memberPersonId || sub.personId || memberName;
                        return (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-body-sm"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="shrink-0 w-5 h-5 rounded-full bg-light-surface border border-light-outline-variant text-[11px] font-mono inline-flex items-center justify-center text-light-on-surface-variant">
                                {sub.slotNumber || "•"}
                              </span>
                              <EntityAvatar
                                src={sub.memberImageUrl}
                                alt={memberName || "Thành viên"}
                                fallbackText={memberName || undefined}
                                kind="person"
                                size="xs"
                              />
                              {memberName ? (
                                <span className="inline-flex items-center gap-1 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => onSelectPerson?.(memberName)}
                                    className="font-medium text-light-on-surface hover:text-light-tertiary transition-colors truncate"
                                    title={`Xem công nợ ${memberName}`}
                                  >
                                    {memberName}
                                  </button>
                                  <a
                                    href={buildEntityUrl(
                                      "person",
                                      memberEntityId,
                                    )}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title="Mở tab mới"
                                    aria-label={`Mở ${memberName} trong tab mới`}
                                    className="inline-flex items-center shrink-0 text-light-on-surface-variant hover:text-light-tertiary transition-colors"
                                  >
                                    <ExternalLink
                                      className="w-3 h-3"
                                      aria-hidden="true"
                                    />
                                  </a>
                                </span>
                              ) : (
                                <span className="font-medium text-light-on-surface-variant truncate">
                                  Chưa gán
                                </span>
                              )}
                              {!sub.isActive ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-locked-container text-on-locked-container">
                                  Off
                                </span>
                              ) : null}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 text-[12px] text-light-on-surface-variant">
                              {sub.prepaidUntil ? (
                                <span
                                  title="Trả trước đến"
                                  className="px-1.5 py-0.5 rounded bg-info-container text-on-info-container font-mono text-[11px]"
                                >
                                  Trả trước: {sub.prepaidUntil}
                                </span>
                              ) : sub.nextDue ? (
                                <span
                                  title="Hạn kế tiếp"
                                  className="inline-flex items-center gap-1 font-mono text-[11px]"
                                >
                                  <Clock
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                  {sub.nextDue}
                                </span>
                              ) : null}
                              {sub.isSynced ? (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-success shrink-0"
                                  aria-label="Đã đồng bộ"
                                />
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
