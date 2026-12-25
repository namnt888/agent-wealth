import { normalizeVi } from "./normalize";

const ONLINE_SHOPPING_MERCHANTS = ["shopee", "lazada", "tiktok", "tiki"];

export function resolveMerchantCategory(input: {
  shopSource?: string | null;
  notes?: string | null;
}): string | null {
  const haystack = normalizeVi(
    `${input.shopSource ?? ""} ${input.notes ?? ""}`,
  );
  if (!haystack) return null;

  for (const merchant of ONLINE_SHOPPING_MERCHANTS) {
    if (haystack.includes(merchant)) {
      return "Online Shopping";
    }
  }

  return null;
}
