import type { Repositories, TransactionRow } from "@agent-wealth/db";
import { normalizeVi, resolveNames } from "../resolvers";
import { DomainError, toVndInt } from "../schemas";

export function isRefundOrCancelled(input: {
  status?: string | null;
  subtype?: string | null;
  recon?: string | null;
  cancelledAt?: string | null;
}): boolean {
  if (input.status && input.status !== "posted") return true;
  if (input.cancelledAt) return true;
  const subtype = (input.subtype ?? "").toLowerCase();
  const recon = (input.recon ?? "").toLowerCase();
  return (
    subtype === "waiting_refund" ||
    subtype === "refunded" ||
    recon === "waiting_refund" ||
    recon === "refunded"
  );
}

export function computeCashbackAmount(
  amount: number,
  percent: number,
  fixed: number,
): number {
  return toVndInt((amount * percent) / 100) + toVndInt(fixed);
}

export function computeFinalPrice(
  amount: number,
  percent: number,
  fixed: number,
  zeroCashback: boolean,
): number {
  if (zeroCashback) return toVndInt(amount);
  const cb = computeCashbackAmount(amount, percent, fixed);
  return Math.max(0, toVndInt(amount) - cb);
}

export async function resolveSingleAccountId(
  repos: Repositories,
  token: string,
): Promise<string> {
  const accounts = await repos.accounts.listActive();
  const aliases = await repos.agentAliases.listAll();
  const matchedNames = resolveNames(
    token,
    accounts.map((a) => a.name),
    { targetType: "account", aliases },
  );
  if (matchedNames.length === 0) {
    throw new DomainError("NOT_FOUND", `Account not found: '${token}'`, {
      query: token,
    });
  }
  const matchedNorms = new Set(matchedNames.map((n) => normalizeVi(n)));
  const hits = accounts.filter((a) => matchedNorms.has(normalizeVi(a.name)));
  if (hits.length > 1) {
    throw new DomainError(
      "AMBIGUOUS_MATCH",
      `Ambiguous account '${token}' matched: ${hits.map((h) => h.name).join(", ")}`,
      { query: token, candidates: hits.map((h) => h.name).sort() },
    );
  }
  const hit = hits[0];
  if (!hit) {
    throw new DomainError("NOT_FOUND", `Account not found: '${token}'`, {
      query: token,
    });
  }
  return hit.id;
}

export async function resolveSinglePersonId(
  repos: Repositories,
  token: string,
): Promise<string> {
  const people = await repos.people.listActive();
  const aliases = await repos.agentAliases.listAll();
  const candidates = people.flatMap((p) =>
    p.label && p.label !== p.name ? [p.name, p.label] : [p.name],
  );
  const matchedNames = resolveNames(token, candidates, {
    targetType: "person",
    aliases,
  });
  if (matchedNames.length === 0) {
    throw new DomainError("NOT_FOUND", `Person not found: '${token}'`, {
      query: token,
    });
  }
  const matchedNorms = new Set(matchedNames.map((n) => normalizeVi(n)));
  const hits = people.filter(
    (p) =>
      matchedNorms.has(normalizeVi(p.name)) ||
      (p.label !== null && matchedNorms.has(normalizeVi(p.label))),
  );
  if (hits.length > 1) {
    throw new DomainError(
      "AMBIGUOUS_MATCH",
      `Ambiguous person '${token}' matched: ${hits.map((h) => h.name).join(", ")}`,
      { query: token, candidates: hits.map((h) => h.name).sort() },
    );
  }
  const hit = hits[0];
  if (!hit) {
    throw new DomainError("NOT_FOUND", `Person not found: '${token}'`, {
      query: token,
    });
  }
  return hit.id;
}

export async function ensureCategoryId(
  repos: Repositories,
  name: string,
): Promise<string> {
  const existing = await repos.categories.findByName(name);
  if (existing) return existing.id;
  const code = normalizeVi(name).replaceAll(" ", "_");
  const created = await repos.categories.create({
    name,
    code,
    type: name.toLowerCase() === "refund" ? "income" : "expense",
  });
  return created.id;
}

export async function assertNotLocked(
  repos: Repositories,
  txn: TransactionRow,
  overrideLock?: boolean,
): Promise<void> {
  if (overrideLock) return;
  const locked = await repos.transactions.isLockedByReconciliation(txn);
  if (locked) {
    throw new DomainError(
      "RECONCILIATION_LOCKED",
      `Transaction '${txn.id}' is locked by a reconciliation checkpoint`,
      { txnId: txn.id },
    );
  }
}
