import { Building2, CreditCard, ShoppingBag, User } from "lucide-react";
import { useEffect, useState } from "react";
import { resolveBrandOrCategoryIcon } from "../../utils/brandIcons";

export interface EntityAvatarProps {
  src?: string | null;
  alt: string;
  fallbackText?: string;
  category?: string;
  size?: "xs" | "sm" | "md";
  kind?: "bank" | "card" | "shop" | "person";
  className?: string;
}

const SIZE_CLASSES: Record<"xs" | "sm" | "md", { box: string; icon: string }> =
  {
    xs: { box: "w-5 h-5", icon: "w-3 h-3" },
    sm: { box: "w-7 h-7", icon: "w-3.5 h-3.5" },
    md: { box: "w-10 h-10", icon: "w-5 h-5" },
  };

const KIND_TONES: Record<"bank" | "card" | "shop" | "person", string> = {
  bank: "bg-info-container text-on-info-container",
  card: "bg-batch-container text-on-batch-container",
  shop: "bg-warning-container text-on-warning-container",
  person: "bg-success-container text-on-success-container",
};

export function EntityAvatar({
  src,
  alt,
  fallbackText,
  category,
  size = "sm",
  kind = "bank",
  className = "",
}: EntityAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const trimmedSrc = typeof src === "string" ? src.trim() : "";
  const showImage = Boolean(trimmedSrc) && !failed;
  const dims = SIZE_CLASSES[size];
  const resolvedName =
    alt && alt.trim() && alt.trim() !== "—" && alt.trim() !== "-"
      ? alt
      : fallbackText;

  // 1. Real image (original unrounded, borderless proportions)
  if (showImage) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center ${dims.box} ${className}`}
      >
        <img
          src={trimmedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-contain"
        />
      </span>
    );
  }

  // 2. Merchant brand vector badge or semantic category Lucide tile
  if (kind !== "person") {
    const resolved = resolveBrandOrCategoryIcon({
      name: resolvedName,
      category,
      size,
      className: `!border-0 !shadow-none !rounded-none ${className}`.trim(),
    });
    if (resolved) {
      return <>{resolved}</>;
    }
  }

  // 3. Clean generic Lucide fallback (never ugly initials, crisp unrounded borderless look)
  const tone = KIND_TONES[kind];
  const Icon =
    kind === "card"
      ? CreditCard
      : kind === "shop"
        ? ShoppingBag
        : kind === "person"
          ? User
          : Building2;

  return (
    <span
      role="img"
      aria-label={alt}
      className={`inline-flex shrink-0 items-center justify-center ${dims.box} ${tone} ${className}`}
    >
      <Icon className={dims.icon} aria-hidden="true" />
    </span>
  );
}
