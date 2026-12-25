import type { AccountBalanceRow, Repositories } from "@agent-wealth/db";
import { normalizeVi, resolveNames } from "../resolvers";

export interface GetBalancesInput {
  type?: string;
  search?: string;
  limit?: number;
}

export async function getBalances(
  repos: Repositories,
  input: GetBalancesInput = {},
): Promise<AccountBalanceRow[]> {
  const allRows = await repos.accounts.listBalances(
    input.type ? { type: input.type } : undefined,
  );
  let rows = allRows;

  if (input.search && input.search.trim() !== "") {
    const aliases = await repos.agentAliases.listAll();
    const matched = resolveNames(
      input.search,
      allRows.map((r) => r.accountName),
      { targetType: "account", aliases },
    );
    const matchedNorms = new Set(matched.map((name) => normalizeVi(name)));
    rows = allRows.filter((r) => matchedNorms.has(normalizeVi(r.accountName)));
  }

  if (input.limit !== undefined && input.limit > 0) {
    return rows.slice(0, Math.floor(input.limit));
  }
  return rows;
}
