import type { Repositories, TransactionEnrichedRow } from "@agent-wealth/db";
import { z } from "zod";
import { normalizeVi } from "../resolvers/normalize";

export const ListTxnsInputSchema = z.object({
  accountName: z.string().min(1).optional(),
  personName: z.string().min(1).optional(),
  type: z.enum(["expense", "income", "transfer"]).optional(),
  shopSource: z.string().min(1).optional(),
  keyword: z.string().min(1).optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  limit: z.number().int().positive().max(50).optional(),
});

export type ListTxnsInput = z.infer<typeof ListTxnsInputSchema>;

export async function listTxns(
  repos: Repositories,
  rawInput?: ListTxnsInput,
): Promise<{ transactions: TransactionEnrichedRow[]; count: number }> {
  const input = ListTxnsInputSchema.parse(rawInput ?? {});
  const limit = input.limit ?? 20;
  const rows = await repos.transactions.listEnriched(500);

  const accountFilter = input.accountName ? normalizeVi(input.accountName) : "";
  const personFilter = input.personName ? normalizeVi(input.personName) : "";
  const shopFilter = input.shopSource ? normalizeVi(input.shopSource) : "";
  const kwFilter = input.keyword ? normalizeVi(input.keyword) : "";

  const filtered = rows
    .filter((row) => {
      if (input.type && row.type !== input.type) return false;
      if (
        accountFilter &&
        !normalizeVi(row.accountName ?? "").includes(accountFilter)
      ) {
        return false;
      }
      if (
        personFilter &&
        !normalizeVi(row.personName ?? "").includes(personFilter)
      ) {
        return false;
      }
      if (
        shopFilter &&
        !normalizeVi(row.shopSource ?? row.shopName ?? "").includes(shopFilter)
      ) {
        return false;
      }
      if (kwFilter) {
        const hay = normalizeVi(
          `${row.notes ?? ""} ${row.shopSource ?? ""} ${row.categoryName ?? ""} ${row.accountName ?? ""}`,
        );
        if (!hay.includes(kwFilter)) return false;
      }
      const datePart = row.occurredAt.slice(0, 10);
      if (input.startDate && datePart < input.startDate) return false;
      if (input.endDate && datePart > input.endDate) return false;
      return true;
    })
    .slice(0, limit);

  return { transactions: filtered, count: filtered.length };
}
