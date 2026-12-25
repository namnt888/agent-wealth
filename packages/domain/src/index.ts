import { z } from "zod";

export const DOMAIN_VERSION = "0.0.0";

export const MoneyVndSchema = z.number().int();

export type MoneyVnd = z.infer<typeof MoneyVndSchema>;

export function toVndInt(value: number): MoneyVnd {
  return Math.round(value);
}
