import { describe, expect, it } from "vitest";
import { DOMAIN_VERSION, MoneyVndSchema, toVndInt } from "./index";

describe("@agent-wealth/domain", () => {
  it("exports version and rounds VND amounts to integers", () => {
    expect(DOMAIN_VERSION).toBe("0.0.0");
    expect(toVndInt(10000.6)).toBe(10001);
    expect(toVndInt(10000.4)).toBe(10000);
    expect(MoneyVndSchema.parse(1234567)).toBe(1234567);
    expect(MoneyVndSchema.safeParse(123.45).success).toBe(false);
  });
});
