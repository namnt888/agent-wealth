import type {
  AccountBalanceRow,
  Repositories,
  TransactionRow,
} from "@agent-wealth/db";
import {
  type DeleteTxnInput,
  DeleteTxnInputSchema,
  DomainError,
} from "../schemas";
import { assertNotLocked } from "./helpers";

export interface DeleteTxnResult {
  deleted: TransactionRow;
  updatedAccount: AccountBalanceRow | null;
}

export async function deleteTxn(
  repos: Repositories,
  rawInput: DeleteTxnInput,
): Promise<DeleteTxnResult> {
  const input = DeleteTxnInputSchema.parse(rawInput);
  const existing = await repos.transactions.findById(input.txnId);
  if (!existing) {
    throw new DomainError(
      "NOT_FOUND",
      `Transaction not found: '${input.txnId}'`,
    );
  }
  await assertNotLocked(repos, existing, input.overrideLock);

  await repos.transactions.clearCashbackEntries(existing.id);
  await repos.transactions.delete(existing.id);

  const updatedAccount = existing.accountId
    ? await repos.accounts.getBalanceById(existing.accountId)
    : null;
  return { deleted: existing, updatedAccount };
}
