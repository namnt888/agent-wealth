import {
  ArrowDownLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Headphones,
  Keyboard,
  Layers,
  Lock,
  Plane,
  Refrigerator,
  RotateCcw,
  Send,
  Shirt,
  ShoppingBag,
  UserCheck,
  Utensils,
} from "lucide-react";
import type {
  TimelineStep,
  TransactionIconKey,
  TransactionStatusKey,
} from "../types/finance";

export function TransactionIcon({
  icon,
  className = "w-4 h-4",
}: {
  icon: TransactionIconKey;
  className?: string;
}) {
  switch (icon) {
    case "arrow-down-left":
      return <ArrowDownLeft className={className} aria-hidden="true" />;
    case "shopping-bag":
      return <ShoppingBag className={className} aria-hidden="true" />;
    case "refrigerator":
      return <Refrigerator className={className} aria-hidden="true" />;
    case "headphones":
      return <Headphones className={className} aria-hidden="true" />;
    case "keyboard":
      return <Keyboard className={className} aria-hidden="true" />;
    case "utensils":
      return <Utensils className={className} aria-hidden="true" />;
    case "shirt":
      return <Shirt className={className} aria-hidden="true" />;
    case "plane":
      return <Plane className={className} aria-hidden="true" />;
    case "book-open":
      return <BookOpen className={className} aria-hidden="true" />;
    default:
      return <ShoppingBag className={className} aria-hidden="true" />;
  }
}

export function StatusPill({
  statusKey,
  label,
  compact = false,
}: {
  statusKey: TransactionStatusKey;
  label: string;
  compact?: boolean;
}) {
  const toneClasses: Record<TransactionStatusKey, string> = {
    lent: "bg-info-container text-on-info-container",
    waiting_refund: "bg-warning-container text-on-warning-container",
    pending_batch: "bg-batch-container text-on-batch-container",
    locked: "bg-locked-container text-on-locked-container",
    posted: "bg-success-container text-on-success-container",
  };

  const renderIcon = () => {
    const cls = "w-3.5 h-3.5 shrink-0";
    switch (statusKey) {
      case "lent":
        return <UserCheck className={cls} aria-hidden="true" />;
      case "waiting_refund":
        return <RotateCcw className={cls} aria-hidden="true" />;
      case "pending_batch":
        return <Send className={cls} aria-hidden="true" />;
      case "locked":
        return <Lock className={cls} aria-hidden="true" />;
      case "posted":
        return <CheckCircle2 className={cls} aria-hidden="true" />;
    }
  };

  return (
    <span
      className={`inline-flex items-center justify-center gap-gutter-xs ${
        compact
          ? "min-w-[108px] px-gutter-sm py-0.5"
          : "min-w-[128px] px-gutter-sm py-gutter-xs"
      } rounded-full whitespace-nowrap ${toneClasses[statusKey]}`}
    >
      {!compact && renderIcon()}
      <span className="font-label text-label-sm">{label}</span>
    </span>
  );
}

export function TimelineIconBadge({
  tone,
  icon,
  small = false,
}: {
  tone: TimelineStep["tone"];
  icon: TimelineStep["icon"];
  small?: boolean;
}) {
  const bgMap: Record<TimelineStep["tone"], string> = {
    success: "bg-success-container text-on-success-container",
    info: "bg-info-container text-on-info-container",
    batch: "bg-batch-container text-on-batch-container",
    warning: "bg-warning-container text-on-warning-container",
    locked: "bg-locked-container text-on-locked-container",
  };

  const sizeCls = small ? "w-5 h-5" : "w-6 h-6 mt-0.5";
  const iconCls = small ? "w-3 h-3" : "w-3.5 h-3.5";

  const renderIcon = () => {
    switch (icon) {
      case "check":
        return <Check className={iconCls} aria-hidden="true" />;
      case "user-check":
        return <UserCheck className={iconCls} aria-hidden="true" />;
      case "clock":
        return <Clock className={iconCls} aria-hidden="true" />;
      case "rotate-ccw":
        return <RotateCcw className={iconCls} aria-hidden="true" />;
      case "lock":
        return <Lock className={iconCls} aria-hidden="true" />;
    }
  };

  return (
    <span
      className={`${sizeCls} rounded-full flex items-center justify-center shrink-0 ${bgMap[tone]}`}
    >
      {renderIcon()}
    </span>
  );
}

export function VibMaxCardThumb({ size = "md" }: { size?: "sm" | "md" }) {
  const dim = size === "sm" ? "w-12 h-8" : "w-16 h-10";
  return (
    <div
      className={`${dim} rounded border border-light-outline-variant bg-gradient-to-br from-[#18181B] via-[#27272A] to-[#4338CA] text-white p-1.5 flex flex-col justify-between shrink-0 select-none`}
      role="img"
      aria-label="Thẻ VIB Max"
    >
      <div className="flex items-center justify-between">
        <span className="text-[8px] font-semibold tracking-wider opacity-90">
          VIB
        </span>
        <Layers className="w-2.5 h-2.5 opacity-80" aria-hidden="true" />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[7px] font-mono opacity-75">•••• 3223</span>
        <span className="text-[7px] font-semibold tracking-tight">MAX</span>
      </div>
    </div>
  );
}
