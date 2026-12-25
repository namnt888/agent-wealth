import type { AccountBalanceRow, Repositories } from "@agent-wealth/db";
import { normalizeVi, resolveNames } from "../resolvers";
import {
  type AuditBalancesInput,
  AuditBalancesInputSchema,
  type BalanceAuditClaim,
  DomainError,
  parseMoneyVnd,
  toVndInt,
} from "../schemas";

export interface AuditBalanceResult {
  label: string;
  real: number;
  db: number;
  delta: number;
  dbField: "own_balance" | "available_balance" | "available_balance(sum)";
  accounts: string[];
  lastPostedAt: string | null;
  hint: string | null;
}

function selectClaimRows(
  accounts: AccountBalanceRow[],
  aliases: Awaited<ReturnType<Repositories["agentAliases"]["listAll"]>>,
  claim: BalanceAuditClaim,
): AccountBalanceRow[] {
  const token = (
    claim.accountId ??
    claim.account ??
    claim.family ??
    claim.label ??
    ""
  ).trim();
  if (!token) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Balance audit claim requires label, account, family, or accountId",
    );
  }

  const low = token.toLowerCase();
  if (claim.accountId) {
    const hit = accounts.filter((a) => a.accountId === token);
    if (hit.length === 0) {
      throw new DomainError("NOT_FOUND", `accountId not found: '${token}'`);
    }
    return hit;
  }
  if (claim.account) {
    const hit = accounts.filter((a) => a.accountName.toLowerCase() === low);
    if (hit.length === 0) {
      throw new DomainError("NOT_FOUND", `account not found: '${token}'`);
    }
    return hit;
  }
  if (claim.family) {
    const hit = accounts.filter((a) => a.familyRootName.toLowerCase() === low);
    if (hit.length === 0) {
      throw new DomainError("NOT_FOUND", `family not found: '${token}'`);
    }
    return hit;
  }

  const exactAccount = accounts.filter(
    (a) => a.accountName.toLowerCase() === low,
  );
  if (exactAccount.length > 0) return exactAccount;

  const exactFamily = accounts.filter(
    (a) => a.familyRootName.toLowerCase() === low,
  );
  if (exactFamily.length > 0) return exactFamily;

  const resolvedNames = resolveNames(
    token,
    accounts.map((a) => a.accountName),
    { targetType: "account", aliases },
  );
  let hits: AccountBalanceRow[] = [];
  if (resolvedNames.length > 0) {
    const normSet = new Set(resolvedNames.map((n) => normalizeVi(n)));
    hits = accounts.filter((a) => normSet.has(normalizeVi(a.accountName)));
  } else {
    const resolvedFamilies = resolveNames(
      token,
      accounts.map((a) => a.familyRootName),
      { targetType: "account", aliases },
    );
    if (resolvedFamilies.length > 0) {
      const famSet = new Set(resolvedFamilies.map((n) => normalizeVi(n)));
      hits = accounts.filter((a) => famSet.has(normalizeVi(a.familyRootName)));
    }
  }

  if (hits.length === 1) return hits;
  if (hits.length > 1) {
    const candidates = Array.from(
      new Set(hits.map((r) => r.accountName)),
    ).sort();
    throw new DomainError(
      "AMBIGUOUS_MATCH",
      `Ambiguous balance claim '${token}' matched: ${candidates.join(", ")}`,
      { query: token, candidates },
    );
  }

  throw new DomainError(
    "NOT_FOUND",
    `No account or family matches '${token}'`,
    { query: token },
  );
}

function resolveDbValue(rows: AccountBalanceRow[]): {
  db: number;
  dbField: AuditBalanceResult["dbField"];
} {
  if (rows.some((r) => r.type === "credit_card")) {
    const values = rows.map((r) => toVndInt(r.availableBalance));
    const uniqueValues = new Set(values);
    if (uniqueValues.size === 1) {
      return { db: values[0] ?? 0, dbField: "available_balance" };
    }
    return {
      db: values.reduce((acc, v) => acc + v, 0),
      dbField: "available_balance(sum)",
    };
  }
  return {
    db: rows.reduce((acc, r) => acc + toVndInt(r.ownBalance), 0),
    dbField: "own_balance",
  };
}

export async function auditBalances(
  repos: Repositories,
  rawInput: AuditBalancesInput,
): Promise<AuditBalanceResult[]> {
  const input = AuditBalancesInputSchema.parse(rawInput);
  const accounts = await repos.accounts.listBalances();
  const aliases = await repos.agentAliases.listAll();
  const lastByAccount = await repos.accounts.getLastPostedByAccount();
  const recentTxns = await repos.transactions.listRecent({
    windowDays: input.windowDays,
    limit: 500,
  });

  const results: AuditBalanceResult[] = [];
  for (const claim of input.claims) {
    const label = claim.label ?? claim.account ?? claim.family ?? "?";
    const real = parseMoneyVnd(claim.real);
    const rows = selectClaimRows(accounts, aliases, claim);
    const { db, dbField } = resolveDbValue(rows);
    const delta = real - db;
    const ids = new Set(rows.map((r) => r.accountId));

    const lastTimes = rows
      .map((r) => lastByAccount[r.accountId])
      .filter((t): t is string => Boolean(t))
      .sort();
    const lastPostedAt = lastTimes.at(-1) ?? null;

    let hint: string | null = null;
    if (delta !== 0) {
      const target = Math.abs(delta);
      const match = recentTxns.find(
        (t) =>
          Math.abs(toVndInt(t.amount)) === target &&
          ((t.accountId !== null && ids.has(t.accountId)) ||
            (t.fromAccountId !== null && ids.has(t.fromAccountId))),
      );
      if (match) {
        hint = `${match.notes ?? "—"} · ${toVndInt(match.amount)} · ${match.occurredAt}`;
      }
    }

    results.push({
      label,
      real,
      db,
      delta,
      dbField,
      accounts: rows.map((r) => r.accountName).sort(),
      lastPostedAt,
      hint,
    });
  }

  return results;
}
