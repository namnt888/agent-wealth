import { normalizeVi } from "./normalize";

export interface AliasEntry {
  alias: string;
  targetType: string;
  targetName: string;
}

export interface ResolveNamesOptions {
  targetType?: string;
  aliases?: AliasEntry[];
}

/**
 * 4-tier deterministic name resolver:
 * 1) exact normalized name
 * 2) exact normalized alias in agent_aliases
 * 3) all-words-prefix match
 * 4) substring match
 *
 * Returns the first non-empty tier.
 */
export function resolveNames(
  token: string,
  candidates: string[],
  options?: ResolveNamesOptions,
): string[] {
  const normToken = normalizeVi(token);
  if (!normToken) return [];

  const uniqueCandidates: string[] = [];
  const seen = new Set<string>();
  for (const name of candidates) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    uniqueCandidates.push(name);
  }
  const candidateNorms = uniqueCandidates.map((name) => ({
    name,
    norm: normalizeVi(name),
  }));

  // Tier 1: exact normalized name
  const exact = candidateNorms
    .filter((entry) => entry.norm === normToken)
    .map((entry) => entry.name);
  if (exact.length > 0) return exact;

  // Tier 2: exact normalized alias match
  const targetType = (options?.targetType ?? "account").toLowerCase();
  const aliasTargets: string[] = [];
  for (const row of options?.aliases ?? []) {
    if ((row.targetType || "account").toLowerCase() !== targetType) continue;
    if (normalizeVi(row.alias) === normToken) {
      const target = row.targetName.trim();
      if (target && !aliasTargets.includes(target)) {
        aliasTargets.push(target);
      }
    }
  }
  if (aliasTargets.length > 0) {
    const aliasNorms = new Set(aliasTargets.map((t) => normalizeVi(t)));
    const matched = candidateNorms
      .filter((entry) => aliasNorms.has(entry.norm))
      .map((entry) => entry.name);
    return matched.length > 0 ? matched : aliasTargets;
  }

  // Tier 3: all-words-prefix match
  const tokenWords = normToken.split(" ");
  const prefixHits = candidateNorms
    .filter((entry) => {
      const candWords = entry.norm.split(" ");
      return tokenWords.every((tw) =>
        candWords.some((cw) => cw.startsWith(tw)),
      );
    })
    .map((entry) => entry.name);
  if (prefixHits.length > 0) return prefixHits;

  // Tier 4: substring match
  return candidateNorms
    .filter((entry) => entry.norm.includes(normToken))
    .map((entry) => entry.name);
}
