import type { CardCycleCashbackRow, Repositories } from "@agent-wealth/db";
import { normalizeVi, resolveNames } from "../resolvers";

export interface GetCashbackInput {
  card?: string;
}

export async function getCashback(
  repos: Repositories,
  input: GetCashbackInput = {},
): Promise<CardCycleCashbackRow[]> {
  if (!input.card || input.card.trim() === "") {
    return repos.cashbackCycles.listCardCycleCashback();
  }

  const cards = await repos.accounts.listBalances({ type: "credit_card" });
  const aliases = await repos.agentAliases.listAll();
  const matched = resolveNames(
    input.card,
    cards.map((c) => c.accountName),
    { targetType: "account", aliases },
  );
  if (matched.length === 0) return [];

  const matchedNorms = new Set(matched.map((name) => normalizeVi(name)));
  const accountNames = cards
    .filter((c) => matchedNorms.has(normalizeVi(c.accountName)))
    .map((c) => c.accountName);

  return repos.cashbackCycles.listCardCycleCashback({ accountNames });
}
