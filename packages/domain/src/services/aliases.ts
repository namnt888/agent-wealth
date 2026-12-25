import type { AgentAliasRow, Repositories } from "@agent-wealth/db";
import { normalizeVi, resolveNames } from "../resolvers";
import {
  DomainError,
  type ResolveAliasInput,
  ResolveAliasInputSchema,
  type SetAliasInput,
  SetAliasInputSchema,
} from "../schemas";

export interface ResolveAliasResult {
  query: string;
  targetType: "account" | "person";
  matches: string[];
}

export async function listAliases(
  repos: Repositories,
): Promise<AgentAliasRow[]> {
  return repos.agentAliases.listAll();
}

export async function resolveAlias(
  repos: Repositories,
  rawInput: ResolveAliasInput,
): Promise<ResolveAliasResult> {
  const input = ResolveAliasInputSchema.parse(rawInput);
  const aliases = await repos.agentAliases.listAll();
  const candidates =
    input.targetType === "person"
      ? (await repos.people.listActive()).map((p) => p.name)
      : (await repos.accounts.listActive()).map((a) => a.name);

  const matches = resolveNames(input.query, candidates, {
    targetType: input.targetType,
    aliases,
  });
  return { query: input.query, targetType: input.targetType, matches };
}

export async function setAlias(
  repos: Repositories,
  rawInput: SetAliasInput,
): Promise<AgentAliasRow> {
  const input = SetAliasInputSchema.parse(rawInput);
  const aliasKey = input.alias.trim().toLowerCase().replace(/\s+/g, " ");
  const normTarget = normalizeVi(input.targetName);

  let canonicalName: string | undefined;
  if (input.targetType === "person") {
    const people = await repos.people.listActive();
    canonicalName = people.find(
      (p) =>
        normalizeVi(p.name) === normTarget ||
        (p.label !== null && normalizeVi(p.label) === normTarget),
    )?.name;
  } else {
    const accounts = await repos.accounts.listActive();
    canonicalName = accounts.find(
      (a) => normalizeVi(a.name) === normTarget,
    )?.name;
  }

  if (!canonicalName) {
    throw new DomainError(
      "NOT_FOUND",
      `Target '${input.targetName}' not found in active ${input.targetType}s`,
    );
  }

  return repos.agentAliases.upsert({
    alias: aliasKey,
    targetType: input.targetType,
    targetName: canonicalName,
    notes: input.notes ?? null,
  });
}
