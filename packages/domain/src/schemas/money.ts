import { z } from "zod";
import { DomainError } from "./errors";

export const MoneyVndSchema = z.number().int().finite();

export type MoneyVnd = z.infer<typeof MoneyVndSchema>;

export function toVndInt(value: number): MoneyVnd {
  if (!Number.isFinite(value)) {
    throw new DomainError("MALFORMED_MONEY", `Invalid money value: ${value}`);
  }
  return Math.round(value);
}

/**
 * Parse a user-supplied VND value such as 69903755, '69,903,755', or '69.903.755 ₫'.
 * Rejects malformed thousands grouping like '108,012,81' with MALFORMED_MONEY.
 */
export function parseMoneyVnd(value: unknown): MoneyVnd {
  if (typeof value === "boolean" || value === null || value === undefined) {
    throw new DomainError(
      "MALFORMED_MONEY",
      `Money value must be a number or formatted VND string, received: ${String(value)}`,
    );
  }
  if (typeof value === "number") {
    return toVndInt(value);
  }
  if (typeof value !== "string") {
    throw new DomainError(
      "MALFORMED_MONEY",
      `Unsupported money value type: ${typeof value}`,
    );
  }

  const cleaned = value.replace(/(vnd|đ|₫|\s+)/gi, "");
  if (!cleaned || cleaned === "-") {
    throw new DomainError("MALFORMED_MONEY", `Invalid money value: '${value}'`);
  }

  if (cleaned.includes(",") || cleaned.includes(".")) {
    if (!/^-?\d{1,3}([.,]\d{3})+$/.test(cleaned)) {
      throw new DomainError(
        "MALFORMED_MONEY",
        `Malformed money grouping, ask user to confirm: '${value}'`,
        { rawValue: value },
      );
    }
    return Number.parseInt(cleaned.replace(/[.,]/g, ""), 10);
  }

  if (!/^-?\d+$/.test(cleaned)) {
    throw new DomainError(
      "MALFORMED_MONEY",
      `Malformed money value, ask user to confirm: '${value}'`,
      { rawValue: value },
    );
  }

  return Number.parseInt(cleaned, 10);
}
