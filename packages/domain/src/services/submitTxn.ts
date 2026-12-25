import type {
  AccountBalanceRow,
  Repositories,
  TransactionRow,
} from "@agent-wealth/db";
import { resolveMerchantCategory } from "../resolvers";
import {
  DomainError,
  parseMoneyVnd,
  type SubmitTxnInput,
  SubmitTxnInputSchema,
  toVndInt,
} from "../schemas";
import {
  computeFinalPrice,
  ensureCategoryId,
  isRefundOrCancelled,
  resolveSingleAccountId,
  resolveSinglePersonId,
} from "./helpers";

export interface SubmitTxnResult {
  id: string;
  replayed: boolean;
  transaction: TransactionRow;
  updatedAccount: AccountBalanceRow | null;
}

export async function submitTxn(
  repos: Repositories,
  rawInput: SubmitTxnInput,
): Promise<SubmitTxnResult> {
  const input = SubmitTxnInputSchema.parse(rawInput);

  if (input.idempotencyKey) {
    const existingRecord = await repos.transactions.getIdempotency(
      "submit_txn",
      input.idempotencyKey,
    );
    if (existingRecord?.responseJson) {
      const parsed = JSON.parse(existingRecord.responseJson) as SubmitTxnResult;
      return { ...parsed, replayed: true };
    }
    const existingTxn = await repos.transactions.findByIdempotencyKey(
      input.idempotencyKey,
    );
    if (existingTxn) {
      const updatedAccount = existingTxn.accountId
        ? await repos.accounts.getBalanceById(existingTxn.accountId)
        : null;
      return {
        id: existingTxn.id,
        replayed: true,
        transaction: existingTxn,
        updatedAccount,
      };
    }
  }

  const amount = parseMoneyVnd(input.amount);
  const accountId = await resolveSingleAccountId(repos, input.account);
  const personId = input.person
    ? await resolveSinglePersonId(repos, input.person)
    : null;
  const inferredCategory =
    input.category ??
    resolveMerchantCategory({
      shopSource: input.shopSource,
      notes: input.notes,
    }) ??
    (input.type === "income" ? "Income" : "Uncategorized");
  const categoryId = await ensureCategoryId(repos, inferredCategory);
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  const notes = input.notes ?? null;

  if (!input.allowDuplicate) {
    const duplicate = await repos.transactions.findDuplicate({
      accountId,
      type: input.type,
      amount,
      occurredAt,
      notes,
      windowMinutes: 10,
    });
    if (duplicate) {
      throw new DomainError(
        "DUPLICATE_TRANSACTION",
        `Duplicate transaction detected matching '${duplicate.id}'`,
        { existingTransactionId: duplicate.id },
      );
    }
  }

  const zeroCashback = isRefundOrCancelled({
    subtype: input.subtype,
    recon: input.recon,
    cancelledAt: input.cancelledAt,
  });
  const cashbackSharePercent = zeroCashback
    ? 0
    : (input.cashbackSharePercent ?? 0);
  const cashbackShareFixed = zeroCashback
    ? 0
    : toVndInt(input.cashbackShareFixed ?? 0);
  const finalPrice = computeFinalPrice(
    amount,
    cashbackSharePercent,
    cashbackShareFixed,
    zeroCashback,
  );

  const transaction = await repos.transactions.insert({
    amount,
    finalPrice,
    type: input.type,
    accountId,
    categoryId,
    personId,
    occurredAt,
    notes,
    rawInput: input.rawInput ?? null,
    shopSource: input.shopSource ?? null,
    subtype: input.subtype ?? null,
    recon: input.recon ?? null,
    persistedCycleTag: input.persistedCycleTag ?? occurredAt.slice(0, 7),
    debtCycleTag: input.debtCycleTag ?? occurredAt.slice(0, 7),
    cashbackSharePercent,
    cashbackShareFixed,
    cancelledAt: input.cancelledAt ?? null,
    idempotencyKey: input.idempotencyKey ?? null,
  });

  const updatedAccount = await repos.accounts.getBalanceById(accountId);
  const result: SubmitTxnResult = {
    id: transaction.id,
    replayed: false,
    transaction,
    updatedAccount,
  };

  if (input.idempotencyKey) {
    await repos.transactions.saveIdempotency({
      operation: "submit_txn",
      idempotencyKey: input.idempotencyKey,
      state: "completed",
      transactionId: transaction.id,
      responseJson: JSON.stringify(result),
    });
  }

  return result;
}
