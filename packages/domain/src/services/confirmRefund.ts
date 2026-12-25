import type {
  AccountBalanceRow,
  Repositories,
  TransactionRow,
} from "@agent-wealth/db";
import {
  type ConfirmRefundInput,
  ConfirmRefundInputSchema,
  DomainError,
  parseMoneyVnd,
} from "../schemas";
import { assertNotLocked, ensureCategoryId } from "./helpers";

export interface ConfirmRefundResult {
  originalTransactionId: string;
  refundTransactionId: string;
  originalTransaction: TransactionRow;
  refundTransaction: TransactionRow;
  beforeBalance: AccountBalanceRow | null;
  afterBalance: AccountBalanceRow | null;
  clearedCashbackEntries: number;
}

export async function confirmRefund(
  repos: Repositories,
  rawInput: ConfirmRefundInput,
): Promise<ConfirmRefundResult> {
  const input = ConfirmRefundInputSchema.parse(rawInput);
  const original = await repos.transactions.findById(input.originalTxnId);
  if (!original) {
    throw new DomainError(
      "NOT_FOUND",
      `Original transaction not found: '${input.originalTxnId}'`,
    );
  }
  if (original.type !== "expense") {
    throw new DomainError(
      "INVALID_STATE",
      `Only expense transactions can be refunded, received '${original.type}'`,
    );
  }
  await assertNotLocked(repos, original, false);

  const beforeBalance = original.accountId
    ? await repos.accounts.getBalanceById(original.accountId)
    : null;
  const refundCategoryId = await ensureCategoryId(repos, "Refund");
  const refundAmount =
    input.refundAmount !== undefined
      ? parseMoneyVnd(input.refundAmount)
      : original.amount;
  const confirmedAt = input.occurredAt ?? new Date().toISOString();

  // Clear cashback entries on the original transaction
  const clearedCashbackEntries = await repos.transactions.clearCashbackEntries(
    original.id,
  );

  // Create real income refund transaction with 0 cashback
  const refundTxn = await repos.transactions.insert({
    amount: refundAmount,
    finalPrice: refundAmount,
    type: "income",
    accountId: original.accountId,
    categoryId: refundCategoryId,
    personId: original.personId,
    occurredAt: confirmedAt,
    notes: input.notes ?? `Refund for ${original.notes ?? original.id}`,
    shopSource: original.shopSource,
    subtype: "refunded",
    recon: "refunded",
    persistedCycleTag: original.persistedCycleTag ?? confirmedAt.slice(0, 7),
    debtCycleTag: original.debtCycleTag ?? confirmedAt.slice(0, 7),
    cashbackSharePercent: 0,
    cashbackShareFixed: 0,
    isSyncSheet: false,
    settlementStage: "confirmed_paid",
    confirmedPaidAt: confirmedAt,
    settlementRef: original.id,
    idempotencyKey: input.idempotencyKey ?? null,
  });

  // Mark original transaction refunded/confirmed_paid with 0 cashback & cross-link
  const updatedOriginal = await repos.transactions.update(original.id, {
    subtype: "refunded",
    recon: "refunded",
    cashbackSharePercent: 0,
    cashbackShareFixed: 0,
    finalPrice: original.amount,
    isSyncSheet: false,
    settlementStage: "confirmed_paid",
    confirmedPaidAt: confirmedAt,
    settlementRef: refundTxn.id,
  });
  if (!updatedOriginal) {
    throw new DomainError(
      "NOT_FOUND",
      `Failed to reload refunded original transaction: '${original.id}'`,
    );
  }

  const afterBalance = original.accountId
    ? await repos.accounts.getBalanceById(original.accountId)
    : null;

  return {
    originalTransactionId: updatedOriginal.id,
    refundTransactionId: refundTxn.id,
    originalTransaction: updatedOriginal,
    refundTransaction: refundTxn,
    beforeBalance,
    afterBalance,
    clearedCashbackEntries,
  };
}
