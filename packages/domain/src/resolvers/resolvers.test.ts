import { describe, expect, it } from "vitest";
import { resolveMerchantCategory } from "./merchantCategory";
import { normalizeVi } from "./normalize";
import { resolveNames } from "./resolveNames";

describe("Vietnamese normalizer & 4-tier resolver", () => {
  it("normalizes Vietnamese diacritics and đ → d", () => {
    expect(normalizeVi("Đỗ Hoàng Tuấn")).toBe("do hoang tuan");
    expect(normalizeVi("VCB   Visa-Signature!!")).toBe("vcb visa signature");
    expect(normalizeVi(null)).toBe("");
    expect(normalizeVi("")).toBe("");
  });

  it("resolves exact → alias → prefix → substring tiers in strict order", () => {
    const candidates = [
      "VCB Visa Signature",
      "VCB Salad",
      "VPBank Diamond Travel",
      "VPBank Diamond Cashback",
      "VIB Max",
    ];
    const aliases = [
      {
        alias: "vcb sig",
        targetType: "account",
        targetName: "VCB Visa Signature",
      },
      {
        alias: "ignored person",
        targetType: "person",
        targetName: "VCB Salad",
      },
    ];

    expect(resolveNames("", candidates, { aliases })).toEqual([]);
    // Tier 1: exact
    expect(resolveNames("VCB Salad", candidates, { aliases })).toEqual([
      "VCB Salad",
    ]);
    // Tier 2: alias
    expect(resolveNames("vcb sig", candidates, { aliases })).toEqual([
      "VCB Visa Signature",
    ]);
    // Tier 3: prefix ambiguity
    expect(resolveNames("vpbank diamond", candidates, { aliases })).toEqual([
      "VPBank Diamond Travel",
      "VPBank Diamond Cashback",
    ]);
    // Tier 4: substring fallback
    expect(resolveNames("avel", candidates, { aliases })).toEqual([
      "VPBank Diamond Travel",
    ]);
    // Deduplicates duplicate candidates and handles missing target in candidates
    expect(
      resolveNames("ghost", ["VCB Salad", "VCB Salad", ""], {
        aliases: [
          { alias: "ghost", targetType: "account", targetName: "Ghost Card" },
        ],
      }),
    ).toEqual(["Ghost Card"]);
  });

  it("maps online shopping merchants deterministically", () => {
    expect(resolveMerchantCategory({ shopSource: "Shopee" })).toBe(
      "Online Shopping",
    );
    expect(resolveMerchantCategory({ notes: "Mua hàng Lazada" })).toBe(
      "Online Shopping",
    );
    expect(resolveMerchantCategory({ shopSource: "TikTok Shop" })).toBe(
      "Online Shopping",
    );
    expect(resolveMerchantCategory({ shopSource: "Tiki" })).toBe(
      "Online Shopping",
    );
    expect(resolveMerchantCategory({ notes: "Bún bò Huế" })).toBeNull();
    expect(resolveMerchantCategory({})).toBeNull();
  });
});
