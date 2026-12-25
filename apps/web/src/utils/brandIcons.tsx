import {
  ArrowLeftRight,
  Award,
  BadgeDollarSign,
  Banknote,
  Car,
  CreditCard,
  Dumbbell,
  Film,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Store,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
} from "lucide-react";
import type { ReactNode } from "react";

export type AvatarSize = "xs" | "sm" | "md";

const ICON_SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: "w-3 h-3",
  sm: "w-4 h-4",
  md: "w-5 h-5",
};

const BOX_SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: "w-5 h-5",
  sm: "w-7 h-7",
  md: "w-10 h-10",
};

interface BrandMatch {
  bgClass: string;
  renderSvg: (iconClass: string) => ReactNode;
}

function normalize(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchKnownBrand(rawName?: string | null): BrandMatch | null {
  const n = normalize(rawName);
  if (!n) return null;

  // Shopee Food (check before Shopee)
  if (
    n.includes("shopee food") ||
    n.includes("shopeefood") ||
    n.includes("nowfood")
  ) {
    return {
      bgClass: "bg-[#EE4D2D] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M7 4v6a3 3 0 0 0 3 3v7M10 4v5M13 4v6M17 4v16M17 4c1.8 1.5 2.5 3.8 2.5 6.5H17"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    };
  }

  // Shopee / ShopeePay
  if (n.includes("shopee")) {
    return {
      bgClass: "bg-[#EE4D2D] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M5.5 8.5h13l-1 11a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5l-1-11Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M9 8.5V7a3 3 0 0 1 6 0v1.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M14.2 12.2c-.6-.6-1.4-.9-2.3-.9-1.2 0-2 .6-2 1.5 0 .9.8 1.3 2.1 1.6 1.3.3 2.1.8 2.1 1.8 0 1-.9 1.7-2.2 1.7-1 0-1.9-.4-2.5-1"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      ),
    };
  }

  // TikTok
  if (n.includes("tiktok") || n.includes("tik tok")) {
    return {
      bgClass: "bg-[#111827] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M14.5 5v9.2a3.5 3.5 0 1 1-2.5-3.35"
            stroke="#25F4EE"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            transform="translate(-0.7 -0.5)"
          />
          <path
            d="M14.5 5c.9 1.9 2.5 3.2 4.5 3.5"
            stroke="#FE2C55"
            strokeWidth="2.1"
            strokeLinecap="round"
            transform="translate(0.7 0.4)"
          />
          <path
            d="M14.5 5v9.2a3.5 3.5 0 1 1-2.5-3.35M14.5 5c.9 1.9 2.5 3.2 4.5 3.5"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    };
  }

  // Lazada
  if (n.includes("lazada")) {
    return {
      bgClass:
        "bg-gradient-to-br from-[#0F146D] via-[#8B2FC9] to-[#F53D96] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M12 20.2c-.3 0-.6-.1-.8-.3C7.2 16.7 4 13.8 4 9.8 4 7.2 6 5.2 8.4 5.2c1.5 0 2.8.8 3.6 2 .8-1.2 2.1-2 3.6-2 2.4 0 4.4 2 4.4 4.6 0 4-3.2 6.9-7.2 10.1-.2.2-.5.3-.8.3Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 9.5v5h4.8"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    };
  }

  // Tiki
  if (/\btiki\b/.test(n) || n.includes("tiki.vn")) {
    return {
      bgClass: "bg-[#1A94FF] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M5 7h14M12 7v11M8 14.5c1.1 1.4 2.5 2 4 2s2.9-.6 4-2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    };
  }

  // YouTube
  if (n.includes("youtube")) {
    return {
      bgClass: "bg-[#FF0000] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <rect
            x="2.5"
            y="5.5"
            width="19"
            height="13"
            rx="3.5"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path d="M10 9.5l5.5 2.5L10 14.5v-5Z" fill="currentColor" />
        </svg>
      ),
    };
  }

  // Google One / Google
  if (n.includes("google")) {
    return {
      bgClass: "bg-white border border-slate-200",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M20.6 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h4.8c-.2 1.1-.9 2.1-1.9 2.7v2.3h3c1.8-1.6 2.7-4 2.7-6.7Z"
            fill="#4285F4"
          />
          <path
            d="M12 21c2.4 0 4.5-.8 6-2.1l-3-2.3c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H3.9v2.4C5.4 19.1 8.5 21 12 21Z"
            fill="#34A853"
          />
          <path
            d="M7 13.8c-.2-.5-.3-1.2-.3-1.8s.1-1.3.3-1.8V7.8H3.9A9 9 0 0 0 3 12c0 1.5.4 2.9.9 4.2l3.1-2.4Z"
            fill="#FBBC05"
          />
          <path
            d="M12 6.5c1.3 0 2.5.5 3.4 1.3l2.6-2.6C16.5 3.8 14.4 3 12 3 8.5 3 5.4 4.9 3.9 7.8l3.1 2.4c.7-2.1 2.7-3.7 5-3.7Z"
            fill="#EA4335"
          />
        </svg>
      ),
    };
  }

  // iCloud / Apple
  if (n.includes("icloud") || n.includes("apple")) {
    return {
      bgClass: "bg-[#1C1C1E] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          {n.includes("icloud") ? (
            <path
              d="M7.5 18h9.2a3.8 3.8 0 0 0 .6-7.55A5.2 5.2 0 0 0 7.1 9.4 4.2 4.2 0 0 0 7.5 18Z"
              fill="#38BDF8"
              fillOpacity="0.28"
              stroke="#7DD3FC"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
          ) : (
            <path
              d="M15.2 6.2c.6-.8 1-1.8.9-2.7-.9.1-2 .6-2.6 1.4-.6.7-1 1.7-.9 2.7 1 .1 2-.5 2.6-1.4Zm2.4 10.6c-.5 1.1-1.1 2.2-2 2.2-.9 0-1.2-.5-2.2-.5-1 0-1.4.5-2.2.5-.9 0-1.6-1.1-2.1-2.2-1.1-2.3-1.2-5.1-.1-6.7.8-1.1 2-1.8 3.2-1.8 1 0 1.8.6 2.4.6.6 0 1.6-.7 2.8-.6.5 0 1.8.2 2.7 1.4-2.3 1.3-1.9 4.5.3 5.4-.3.7-.5 1.2-.8 1.7Z"
              fill="currentColor"
            />
          )}
        </svg>
      ),
    };
  }

  // VNPAY
  if (n.includes("vnpay")) {
    return {
      bgClass: "bg-[#005BAA] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <rect
            x="4"
            y="4"
            width="6"
            height="6"
            rx="1"
            stroke="currentColor"
            strokeWidth="2"
          />
          <rect
            x="14"
            y="4"
            width="6"
            height="6"
            rx="1"
            stroke="#EF4444"
            strokeWidth="2"
          />
          <rect
            x="4"
            y="14"
            width="6"
            height="6"
            rx="1"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M14 14h2v2h-2v-2Zm4 0h2v2h-2v-2Zm-2 2h2v2h-2v-2Zm2 2h2v2h-2v-2Zm-4 0h2v2h-2v-2Z"
            fill="currentColor"
          />
        </svg>
      ),
    };
  }

  // Grab
  if (n.includes("grab")) {
    return {
      bgClass: "bg-[#00B14F] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M17.5 10.5A5.8 5.8 0 1 0 18 13h-5.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="17.5" cy="13" r="1.2" fill="currentColor" />
        </svg>
      ),
    };
  }

  // Highlands Coffee
  if (n.includes("highlands")) {
    return {
      bgClass: "bg-[#991B1B] text-[#FDE68A]",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M5 10h11v4a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5v-4Zm11 1h2a2 2 0 0 1 0 4h-2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 6.5c0-1 .8-1.5.8-2.5M12.5 6.5c0-1 .8-1.5.8-2.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      ),
    };
  }

  // Generali
  if (n.includes("generali")) {
    return {
      bgClass: "bg-[#C21B17] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M12 3.5 5 6.5v5.3c0 4.4 3 8.1 7 9.2 4-1.1 7-4.8 7-9.2V6.5l-7-3Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 12.2 11.3 14l3.5-3.8"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    };
  }

  // PVI Insurance
  if (/\bpvi\b/.test(n) || n.includes("bao hiem pvi")) {
    return {
      bgClass: "bg-[#0B3C7D] text-[#FBBF24]",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M12 3.5 5 6.5v5.3c0 4.4 3 8.1 7 9.2 4-1.1 7-4.8 7-9.2V6.5l-7-3Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M12 8v8M8.5 12h7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      ),
    };
  }

  // MoMo
  if (n.includes("momo")) {
    return {
      bgClass: "bg-[#A50064] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <circle
            cx="8.5"
            cy="9"
            r="2.2"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle
            cx="15.5"
            cy="9"
            r="2.2"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle
            cx="8.5"
            cy="15.5"
            r="2.2"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle
            cx="15.5"
            cy="15.5"
            r="2.2"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
      ),
    };
  }

  // Netflix
  if (n.includes("netflix")) {
    return {
      bgClass: "bg-[#141414] text-[#E50914]",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M7 19V5l10 14V5"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    };
  }

  // Spotify
  if (n.includes("spotify")) {
    return {
      bgClass: "bg-[#1DB954] text-white",
      renderSvg: (cls) => (
        <svg viewBox="0 0 24 24" fill="none" className={cls} aria-hidden="true">
          <path
            d="M6.5 9.5c3.5-1 7.5-.7 11 .9M7.5 13c3-.8 6.2-.5 9 .8M8.5 16.3c2.3-.6 4.8-.4 7 .6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      ),
    };
  }

  return null;
}

interface CategoryStyle {
  toneClass: string;
  renderIcon: (cls: string) => ReactNode;
}

function matchCategoryStyle(rawCategory?: string | null): CategoryStyle | null {
  const c = normalize(rawCategory);
  if (!c) return null;

  if (
    c.includes("online shopping") ||
    c.includes("e-commerce") ||
    c.includes("mua sam online")
  ) {
    return {
      toneClass: "bg-orange-50 text-orange-600 border border-orange-200/80",
      renderIcon: (cls) => <ShoppingBag className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("supermarket") ||
    c.includes("grocery") ||
    c.includes("sieu thi") ||
    c.includes("tap hoa")
  ) {
    return {
      toneClass: "bg-emerald-50 text-emerald-600 border border-emerald-200/80",
      renderIcon: (cls) => <ShoppingCart className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("food") ||
    c.includes("dining") ||
    c.includes("an uong") ||
    c.includes("cafe") ||
    c.includes("coffee")
  ) {
    return {
      toneClass: "bg-amber-50 text-amber-600 border border-amber-200/80",
      renderIcon: (cls) => <Utensils className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("bill") ||
    c.includes("utilit") ||
    c.includes("hoa don") ||
    c.includes("dien") ||
    c.includes("nuoc") ||
    c.includes("internet")
  ) {
    return {
      toneClass: "bg-sky-50 text-sky-600 border border-sky-200/80",
      renderIcon: (cls) => <Zap className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("travel") ||
    c.includes("flight") ||
    c.includes("hotel") ||
    c.includes("du lich")
  ) {
    return {
      toneClass: "bg-cyan-50 text-cyan-700 border border-cyan-200/80",
      renderIcon: (cls) => <Plane className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("insurance") || c.includes("bao hiem")) {
    return {
      toneClass: "bg-rose-50 text-rose-600 border border-rose-200/80",
      renderIcon: (cls) => <ShieldCheck className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("credit pay") ||
    c.includes("tra the") ||
    c.includes("batch")
  ) {
    return {
      toneClass: "bg-indigo-50 text-indigo-600 border border-indigo-200/80",
      renderIcon: (cls) => <CreditCard className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("bank fee") ||
    c.includes("foreign currency") ||
    c.includes("phi") ||
    c.includes("interest")
  ) {
    return {
      toneClass: "bg-slate-100 text-slate-600 border border-slate-200",
      renderIcon: (cls) => <Receipt className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("internal transfer") ||
    c.includes("transfer") ||
    c.includes("chuyen khoan")
  ) {
    return {
      toneClass: "bg-blue-50 text-blue-600 border border-blue-200/80",
      renderIcon: (cls) => (
        <ArrowLeftRight className={cls} aria-hidden="true" />
      ),
    };
  }
  if (c.includes("salary") || c.includes("luong") || c.includes("income")) {
    return {
      toneClass: "bg-emerald-50 text-emerald-700 border border-emerald-200/80",
      renderIcon: (cls) => <Banknote className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("cashback") ||
    c.includes("hoan tien") ||
    c.includes("reward")
  ) {
    return {
      toneClass: "bg-teal-50 text-teal-600 border border-teal-200/80",
      renderIcon: (cls) => <Award className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("saving") || c.includes("tiet kiem") || c.includes("yield")) {
    return {
      toneClass: "bg-violet-50 text-violet-600 border border-violet-200/80",
      renderIcon: (cls) => <PiggyBank className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("invest") ||
    c.includes("gold") ||
    c.includes("vang") ||
    c.includes("dau tu")
  ) {
    return {
      toneClass: "bg-yellow-50 text-yellow-700 border border-yellow-200/80",
      renderIcon: (cls) => <TrendingUp className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("health") ||
    c.includes("medical") ||
    c.includes("suc khoe") ||
    c.includes("y te")
  ) {
    return {
      toneClass: "bg-red-50 text-red-600 border border-red-200/80",
      renderIcon: (cls) => <HeartPulse className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("entertain") ||
    c.includes("movie") ||
    c.includes("game") ||
    c.includes("giai tri")
  ) {
    return {
      toneClass: "bg-fuchsia-50 text-fuchsia-600 border border-fuchsia-200/80",
      renderIcon: (cls) => <Film className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("fuel") || c.includes("gas") || c.includes("xang")) {
    return {
      toneClass: "bg-amber-50 text-amber-700 border border-amber-200/80",
      renderIcon: (cls) => <Fuel className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("transport") ||
    c.includes("taxi") ||
    c.includes("di chuyen") ||
    c.includes("xe")
  ) {
    return {
      toneClass: "bg-lime-50 text-lime-700 border border-lime-200/80",
      renderIcon: (cls) => <Car className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("education") || c.includes("hoc") || c.includes("book")) {
    return {
      toneClass: "bg-blue-50 text-blue-700 border border-blue-200/80",
      renderIcon: (cls) => <GraduationCap className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("fashion") ||
    c.includes("cloth") ||
    c.includes("thoi trang")
  ) {
    return {
      toneClass: "bg-pink-50 text-pink-600 border border-pink-200/80",
      renderIcon: (cls) => <Shirt className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("electronic") ||
    c.includes("tech") ||
    c.includes("dien tu") ||
    c.includes("cong nghe")
  ) {
    return {
      toneClass: "bg-slate-100 text-slate-700 border border-slate-200",
      renderIcon: (cls) => <Laptop className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("telecom") ||
    c.includes("mobile") ||
    c.includes("phone") ||
    c.includes("vien thong")
  ) {
    return {
      toneClass: "bg-sky-50 text-sky-700 border border-sky-200/80",
      renderIcon: (cls) => <Smartphone className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("home") ||
    c.includes("rent") ||
    c.includes("nha") ||
    c.includes("living")
  ) {
    return {
      toneClass: "bg-stone-100 text-stone-700 border border-stone-200",
      renderIcon: (cls) => <Home className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("subscription") ||
    c.includes("service") ||
    c.includes("dich vu")
  ) {
    return {
      toneClass: "bg-purple-50 text-purple-600 border border-purple-200/80",
      renderIcon: (cls) => <Repeat className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("repayment") ||
    c.includes("tra no") ||
    c.includes("thu no") ||
    c.includes("debt")
  ) {
    return {
      toneClass: "bg-emerald-50 text-emerald-600 border border-emerald-200/80",
      renderIcon: (cls) => (
        <BadgeDollarSign className={cls} aria-hidden="true" />
      ),
    };
  }
  if (c.includes("refund") || c.includes("hoan")) {
    return {
      toneClass: "bg-amber-50 text-amber-600 border border-amber-200/80",
      renderIcon: (cls) => <RotateCcw className={cls} aria-hidden="true" />,
    };
  }
  if (
    c.includes("balance adjustment") ||
    c.includes("create initial") ||
    c.includes("dieu chinh")
  ) {
    return {
      toneClass: "bg-slate-100 text-slate-600 border border-slate-200",
      renderIcon: (cls) => (
        <SlidersHorizontal className={cls} aria-hidden="true" />
      ),
    };
  }
  if (c.includes("withdraw") || c.includes("rut tien")) {
    return {
      toneClass: "bg-slate-100 text-slate-700 border border-slate-200",
      renderIcon: (cls) => <Wallet className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("gift") || c.includes("qua")) {
    return {
      toneClass: "bg-pink-50 text-pink-600 border border-pink-200/80",
      renderIcon: (cls) => <Gift className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("pet") || c.includes("thu cung")) {
    return {
      toneClass: "bg-orange-50 text-orange-600 border border-orange-200/80",
      renderIcon: (cls) => <PawPrint className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("beauty") || c.includes("spa") || c.includes("lam dep")) {
    return {
      toneClass: "bg-rose-50 text-rose-500 border border-rose-200/80",
      renderIcon: (cls) => <Sparkles className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("sport") || c.includes("gym") || c.includes("the thao")) {
    return {
      toneClass: "bg-indigo-50 text-indigo-600 border border-indigo-200/80",
      renderIcon: (cls) => <Dumbbell className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("shopping") || c.includes("mua sam") || c.includes("retail")) {
    return {
      toneClass: "bg-orange-50 text-orange-600 border border-orange-200/80",
      renderIcon: (cls) => <Store className={cls} aria-hidden="true" />,
    };
  }
  if (c.includes("bank") || c.includes("ngan hang")) {
    return {
      toneClass: "bg-blue-50 text-blue-600 border border-blue-200/80",
      renderIcon: (cls) => <Landmark className={cls} aria-hidden="true" />,
    };
  }

  return null;
}

export interface BrandIconResolverOptions {
  name?: string | null;
  category?: string | null;
  size?: AvatarSize;
  className?: string;
}

/**
 * Resolves a crisp branded merchant SVG badge or semantic category Lucide tile.
 * Returns null if neither a known merchant nor a mapped category matches.
 */
export function resolveBrandOrCategoryIcon({
  name,
  category,
  size = "sm",
  className = "",
}: BrandIconResolverOptions): ReactNode | null {
  const boxCls = BOX_SIZE_CLASSES[size];
  const iconCls = ICON_SIZE_CLASSES[size];

  // 1. Check known merchant brands (by name first, then category text)
  const brand = matchKnownBrand(name) || matchKnownBrand(category);
  if (brand) {
    return (
      <span
        role="img"
        aria-label={name || category || "Merchant"}
        className={`inline-flex shrink-0 items-center justify-center ${boxCls} ${brand.bgClass} ${className}`}
      >
        {brand.renderSvg(iconCls)}
      </span>
    );
  }

  // 2. Check semantic category icon (by category first, then name as fallback)
  const catStyle = matchCategoryStyle(category) || matchCategoryStyle(name);
  if (catStyle) {
    return (
      <span
        role="img"
        aria-label={category || name || "Category"}
        className={`inline-flex shrink-0 items-center justify-center ${boxCls} ${catStyle.toneClass} ${className}`}
      >
        {catStyle.renderIcon(iconCls)}
      </span>
    );
  }

  return null;
}
