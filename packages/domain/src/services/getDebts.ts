import type { PersonCycleDebtRow, Repositories } from "@agent-wealth/db";
import { normalizeVi, resolveNames } from "../resolvers";

export interface GetDebtsInput {
  person?: string;
}

export async function getDebts(
  repos: Repositories,
  input: GetDebtsInput = {},
): Promise<PersonCycleDebtRow[]> {
  if (!input.person || input.person.trim() === "") {
    return repos.people.listCycleDebts();
  }

  const people = await repos.people.listActive();
  const aliases = await repos.agentAliases.listAll();
  const candidates = people.flatMap((p) =>
    p.label && p.label !== p.name ? [p.name, p.label] : [p.name],
  );
  const matched = resolveNames(input.person, candidates, {
    targetType: "person",
    aliases,
  });
  if (matched.length === 0) return [];

  const matchedNorms = new Set(matched.map((name) => normalizeVi(name)));
  const canonicalNames = people
    .filter(
      (p) =>
        matchedNorms.has(normalizeVi(p.name)) ||
        (p.label !== null && matchedNorms.has(normalizeVi(p.label))),
    )
    .map((p) => p.name);

  return repos.people.listCycleDebts({ personNames: canonicalNames });
}
