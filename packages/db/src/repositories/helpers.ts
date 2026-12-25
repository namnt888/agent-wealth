import type { Row } from "@libsql/client";

type RowCell = Row[string] | undefined;

export function asString(value: RowCell, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }
  return fallback;
}

export function asNullableString(value: RowCell): string | null {
  if (value === null || value === undefined) return null;
  return asString(value);
}

export function asNumber(value: RowCell, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function asNullableNumber(value: RowCell): number | null {
  if (value === null || value === undefined) return null;
  return asNumber(value);
}

export function asBool(value: RowCell): boolean {
  return asNumber(value, 0) !== 0;
}

export function toInt(value: number): number {
  return Math.round(value);
}
