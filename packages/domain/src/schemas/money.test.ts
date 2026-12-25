import { describe, expect, it } from "vitest";
import { DomainError } from "./errors";
import { MoneyVndSchema, parseMoneyVnd, toVndInt } from "./money";

describe("money schema & parser", () => {
  it("rounds finite numbers to integer VND", () => {
    expect(toVndInt(12345.6)).toBe(12346);
    expect(toVndInt(12345.4)).toBe(12345);
    expect(MoneyVndSchema.parse(69903755)).toBe(69903755);
    expect(MoneyVndSchema.safeParse(12.5).success).toBe(false);
    expect(() => toVndInt(Number.POSITIVE_INFINITY)).toThrow(DomainError);
  });

  it("parses valid formatted VND strings and raw integers", () => {
    expect(parseMoneyVnd(69903755)).toBe(69903755);
    expect(parseMoneyVnd(69903755.4)).toBe(69903755);
    expect(parseMoneyVnd("69,903,755")).toBe(69903755);
    expect(parseMoneyVnd("69.903.755 ₫")).toBe(69903755);
    expect(parseMoneyVnd("-500.000 vnd")).toBe(-500000);
    expect(parseMoneyVnd("1500000")).toBe(1500000);
  });

  it("rejects malformed money grouping like 108,012,81 with MALFORMED_MONEY", () => {
    for (const bad of [
      "108,012,81",
      "1.23,45",
      "abc",
      "",
      "-",
      "12a34",
      true,
      null,
      undefined,
      {},
    ]) {
      let caught: unknown;
      try {
        parseMoneyVnd(bad);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(DomainError);
      expect((caught as DomainError).code).toBe("MALFORMED_MONEY");
    }
  });
});
