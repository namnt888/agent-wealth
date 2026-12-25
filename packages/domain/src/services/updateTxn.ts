import type {
  AccountBalanceRow,
  Repositories,
  TransactionRow,
} from "@agent-wealth/db";
import {
  DomainError,
  parseMoneyVnd,
  toVndInt,
  type UpdateTxnInput,
  UpdateTxnInputSchema,
} from "../schemas";
import {
  assertNotLocked,
  computeFinalPrice,
  ensureCategoryId,
  isRefundOrCancelled,
} from "./helpers";

export interface UpdateTxnResult {
  id: string;
  transaction: TransactionRow;
  updatedAccount: AccountBalanceRow | null;
}

export async function updateTxn(
  repos: Repositories,
  rawInput: UpdateTxnInput,
): Promise<UpdateTxnResult> {
  const input = UpdateTxnInputSchema.parse(rawInput);
  const existing = await repos.transactions.findById(input.txnId);
  if (!existing) {
    throw new DomainError(
      "NOT_FOUND",
      `Transaction not found: '${input.txnId}'`,
    );
  }
  await assertNotLocked(repos, existing, input.overrideLock);

  const amount =
    input.amount !== undefined ? parseMoneyVnd(input.amount) : existing.amount;
  const nextSubtype =
    input.subtype !== undefined ? input.subtype : existing.subtype;
  const nextRecon = input.recon !== undefined ? input.recon : existing.recon;
  const nextCancelledAt =
    input.cancelledAt !== undefined ? input.cancelledAt : existing.cancelledAt;

  const zeroCashback = isRefundOrCancelled({
    status: existing.status,
    subtype: nextSubtype,
    recon: nextRecon,
    cancelledAt: nextCancelledAt,
  });

  const cashbackSharePercent = zeroCashback
    ? 0
    : (input.cashbackSharePercent ?? existing.cashbackSharePercent);
  const cashbackShareFixed = zeroCashback
    ? 0
    : toVndInt(input.cashbackShareFixed ?? existing.cashbackShareFixed);
  const finalPrice = computeFinalPrice(
    amount,
    cashbackSharePercent,
    cashbackShareFixed,
    zeroCashback,
  );
  const categoryId = input.category
    ? await ensureCategoryId(repos, input.category)
    : undefined;

  if (zeroCashback) {
    await repos.transactions.clearCashbackEntries(existing.id);
  }

  const updated = await repos.transactions.update(existing.id, {
    amount,
    type: input.type,
    notes: input.notes,
    categoryId,
    shopSource: input.shopSource,
    subtype: input.subtype,
    recon: input.recon,
    cancelledAt: input.cancelledAt,
    cashbackSharePercent,
    cashbackShareFixed,
    finalPrice,
  });
  if (!updated) {
    throw new DomainError(
      "NOT_FOUND",
      `Failed to reload updated transaction: '${existing.id}'`,
    );
  }

  const updatedAccount = updated.accountId
    ? await repos.accounts.getBalanceById(updated.accountId)
    : null;
  return { id: updated.id, transaction: updated, updatedAccount };
}
