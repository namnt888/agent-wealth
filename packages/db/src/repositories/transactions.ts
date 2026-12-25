import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client";
import {
  asBool,
  asNullableNumber,
  asNullableString,
  asNumber,
  asString,
  toInt,
} from "./helpers";

export type SettlementStage =
  "none" | "disbursed_pending_paid" | "confirmed_paid";

export interface TransactionRow {
  id: string;
  amount: number;
  type: string;
  accountId: string | null;
  categoryId: string | null;
  personId: string | null;
  occurredAt: string;
  notes: string | null;
  rawInput: string | null;
  status: string;
  createdAt: string;
  persistedCycleTag: string | null;
  cashbackSharePercent: number;
  cashbackShareFixed: number;
  shopId: string | null;
  shopSource: string | null;
  subtype: string | null;
  debtCycleTag: string | null;
  fromAccountId: string | null;
  finalPrice: number;
  recon: string | null;
  reconStatus: string;
  reconciledAt: string | null;
  reconciledBy: string | null;
  reconCheckpointId: string | null;
  notCalculateBalance: boolean;
  isSyncSheet: boolean;
  cancelledAt: string | null;
  idempotencyKey: string | null;
  settlementStage: SettlementStage;
  confirmedPaidAt: string | null;
  settlementRef: string | null;
}

export interface TransactionEnrichedRow extends TransactionRow {
  accountName: string | null;
  accountType: string | null;
  personName: string | null;
  personLabel: string | null;
  categoryName: string | null;
  categoryCode: string | null;
  shopName: string | null;
  effectiveDebtCycle: string | null;
  computedSumBack: number;
  totalBack: number;
}

export interface CashbackEntryRow {
  id: string;
  transactionId: string | null;
  accountId: string | null;
  amount: number;
  mode: string;
  createdAt: string;
}

export interface InsertTransactionInput {
  id?: string;
  amount: number;
  type: string;
  accountId: string | null;
  categoryId: string | null;
  personId?: string | null;
  occurredAt?: string;
  notes?: string | null;
  rawInput?: string | null;
  status?: string;
  persistedCycleTag?: string | null;
  cashbackSharePercent?: number;
  cashbackShareFixed?: number;
  shopId?: string | null;
  shopSource?: string | null;
  subtype?: string | null;
  debtCycleTag?: string | null;
  fromAccountId?: string | null;
  finalPrice?: number;
  recon?: string | null;
  reconStatus?: string;
  notCalculateBalance?: boolean;
  isSyncSheet?: boolean;
  cancelledAt?: string | null;
  idempotencyKey?: string | null;
  settlementStage?: SettlementStage;
  confirmedPaidAt?: string | null;
  settlementRef?: string | null;
}

export interface UpdateTransactionInput {
  amount?: number;
  type?: string;
  accountId?: string | null;
  categoryId?: string | null;
  personId?: string | null;
  occurredAt?: string;
  notes?: string | null;
  status?: string;
  persistedCycleTag?: string | null;
  cashbackSharePercent?: number;
  cashbackShareFixed?: number;
  shopId?: string | null;
  shopSource?: string | null;
  subtype?: string | null;
  debtCycleTag?: string | null;
  fromAccountId?: string | null;
  finalPrice?: number;
  recon?: string | null;
  reconStatus?: string;
  reconciledAt?: string | null;
  reconciledBy?: string | null;
  reconCheckpointId?: string | null;
  notCalculateBalance?: boolean;
  isSyncSheet?: boolean;
  cancelledAt?: string | null;
  settlementStage?: SettlementStage;
  confirmedPaidAt?: string | null;
  settlementRef?: string | null;
}

export interface IdempotencyRecord {
  operation: string;
  idempotencyKey: string;
  state: string;
  transactionId: string | null;
  responseJson: string | null;
}

export interface SealCheckpointInput {
  id?: string;
  accountId: string;
  clusterKey?: string | null;
  checkpointAt: string;
  anchorTxnId?: string | null;
  verifiedAvailableBalance?: number | null;
  verifiedUtilizedDebt?: number | null;
  verifiedOwnBalance?: number | null;
  reconciledBy: string;
  isLocked?: boolean;
  notes?: string | null;
}

function mapTransaction(row: Row): TransactionRow {
  const stage = asString(row.settlement_stage, "none");
  return {
    id: asString(row.id),
    amount: toInt(asNumber(row.amount)),
    type: asString(row.type),
    accountId: asNullableString(row.account_id),
    categoryId: asNullableString(row.category_id),
    personId: asNullableString(row.person_id),
    occurredAt: asString(row.occurred_at),
    notes: asNullableString(row.notes),
    rawInput: asNullableString(row.raw_input),
    status: asString(row.status, "posted"),
    createdAt: asString(row.created_at),
    persistedCycleTag: asNullableString(row.persisted_cycle_tag),
    cashbackSharePercent: asNumber(row.cashback_share_percent),
    cashbackShareFixed: toInt(asNumber(row.cashback_share_fixed)),
    shopId: asNullableString(row.shop_id),
    shopSource: asNullableString(row.shop_source),
    subtype: asNullableString(row.subtype),
    debtCycleTag: asNullableString(row.debt_cycle_tag),
    fromAccountId: asNullableString(row.from_account_id),
    finalPrice: toInt(asNumber(row.final_price ?? row.amount)),
    recon: asNullableString(row.recon),
    reconStatus: asString(row.recon_status, "unreconciled"),
    reconciledAt: asNullableString(row.reconciled_at),
    reconciledBy: asNullableString(row.reconciled_by),
    reconCheckpointId: asNullableString(row.recon_checkpoint_id),
    notCalculateBalance: asBool(row.not_calculate_balance),
    isSyncSheet: asBool(row.is_sync_sheet),
    cancelledAt: asNullableString(row.cancelled_at),
    idempotencyKey: asNullableString(row.idempotency_key),
    settlementStage:
      stage === "disbursed_pending_paid" || stage === "confirmed_paid"
        ? stage
        : "none",
    confirmedPaidAt: asNullableString(row.confirmed_paid_at),
    settlementRef: asNullableString(row.settlement_ref),
  };
}

function mapEnriched(row: Row): TransactionEnrichedRow {
  return {
    ...mapTransaction(row),
    accountName: asNullableString(row.account_name),
    accountType: asNullableString(row.account_type),
    personName: asNullableString(row.person_name),
    personLabel: asNullableString(row.person_label),
    categoryName: asNullableString(row.category_name),
    categoryCode: asNullableString(row.category_code),
    shopName: asNullableString(row.shop_name),
    effectiveDebtCycle: asNullableString(row.effective_debt_cycle),
    computedSumBack: toInt(asNumber(row.computed_sum_back)),
    totalBack: toInt(asNumber(row.total_back)),
  };
}

export class TransactionsRepo {
  constructor(private readonly client: Client) {}

  async findById(id: string): Promise<TransactionRow | null> {
    const res = await this.client.execute({
      sql: "SELECT * FROM transactions WHERE id = ? LIMIT 1",
      args: [id],
    });
    const row = res.rows[0];
    return row ? mapTransaction(row) : null;
  }

  async findByIdempotencyKey(key: string): Promise<TransactionRow | null> {
    const res = await this.client.execute({
      sql: "SELECT * FROM transactions WHERE idempotency_key = ? LIMIT 1",
      args: [key],
    });
    const row = res.rows[0];
    return row ? mapTransaction(row) : null;
  }

  async listRecent(options?: {
    windowDays?: number;
    limit?: number;
  }): Promise<TransactionRow[]> {
    const windowDays = Math.max(1, Math.round(options?.windowDays ?? 180));
    const limit = Math.max(
      1,
      Math.min(1000, Math.round(options?.limit ?? 500)),
    );
    const res = await this.client.execute({
      sql: `SELECT * FROM transactions
            WHERE status = 'posted'
              AND datetime(occurred_at) >= datetime('now', ?)
            ORDER BY datetime(occurred_at) DESC
            LIMIT ?`,
      args: [`-${windowDays} days`, limit],
    });
    return res.rows.map(mapTransaction);
  }

  async listEnriched(limit = 200): Promise<TransactionEnrichedRow[]> {
    const safeLimit = Math.max(1, Math.min(1000, Math.round(limit)));
    const res = await this.client.execute({
      sql: `WITH cb_entry AS (
              SELECT transaction_id, SUM(amount) AS total_back
              FROM cashback_entries
              GROUP BY transaction_id
            ),
            cb_rule_best AS (
              SELECT
                account_id,
                category_id,
                MAX(rate) AS rate,
                MIN(CASE WHEN COALESCE(is_excluded, 0) != 0 THEN 1 ELSE 0 END) AS is_excluded
              FROM cashback_rules
              WHERE category_id IS NOT NULL
              GROUP BY account_id, category_id
            )
            SELECT
              t.*,
              CASE
                WHEN t.status != 'posted'
                  OR t.cancelled_at IS NOT NULL
                  OR LOWER(COALESCE(t.subtype, '')) IN ('waiting_refund', 'refunded', 'refund', 'cancelled', 'canceled')
                  OR LOWER(COALESCE(t.recon, '')) IN ('waiting_refund', 'refunded', 'cancelled', 'canceled')
                THEN 0
                WHEN COALESCE(ce.total_back, 0) > 0 THEN ce.total_back
                WHEN t.type = 'expense'
                  AND t.account_type = 'credit_card'
                  AND COALESCE(cr.is_excluded, 0) = 0
                THEN ROUND(ABS(t.amount) * COALESCE(cr.rate, 0))
                ELSE 0
              END AS total_back
            FROM v_transactions_enriched t
            LEFT JOIN cb_entry ce ON ce.transaction_id = t.id
            LEFT JOIN cb_rule_best cr
              ON cr.account_id = t.account_id AND cr.category_id = t.category_id
            ORDER BY datetime(t.occurred_at) DESC, t.created_at DESC
            LIMIT ?`,
      args: [safeLimit],
    });
    return res.rows.map(mapEnriched);
  }

  async findDuplicate(params: {
    accountId: string | null;
    type: string;
    amount: number;
    occurredAt: string;
    notes: string | null;
    windowMinutes?: number;
  }): Promise<TransactionRow | null> {
    const windowMinutes = Math.max(1, Math.round(params.windowMinutes ?? 10));
    const res = await this.client.execute({
      sql: `SELECT * FROM transactions
            WHERE status = 'posted'
              AND account_id IS ?
              AND type = ?
              AND ROUND(amount) = ?
              AND substr(occurred_at, 1, 10) = substr(?, 1, 10)
              AND LOWER(TRIM(COALESCE(notes, ''))) = LOWER(TRIM(COALESCE(?, '')))
              AND (
                occurred_at = ?
                OR datetime(created_at) >= datetime('now', ?)
              )
            ORDER BY created_at DESC
            LIMIT 1`,
      args: [
        params.accountId,
        params.type,
        toInt(params.amount),
        params.occurredAt,
        params.notes,
        params.occurredAt,
        `-${windowMinutes} minutes`,
      ],
    });
    const row = res.rows[0];
    return row ? mapTransaction(row) : null;
  }

  async insert(input: InsertTransactionInput): Promise<TransactionRow> {
    const id = input.id ?? randomUUID();
    const amount = toInt(input.amount);
    const finalPrice = toInt(input.finalPrice ?? amount);
    const occurredAt = input.occurredAt ?? new Date().toISOString();
    await this.client.execute({
      sql: `INSERT INTO transactions (
              id, amount, type, account_id, category_id, person_id, occurred_at,
              notes, raw_input, status, persisted_cycle_tag,
              cashback_share_percent, cashback_share_fixed,
              shop_id, shop_source, subtype, debt_cycle_tag, from_account_id,
              final_price, recon, recon_status, not_calculate_balance,
              is_sync_sheet, cancelled_at, idempotency_key,
              settlement_stage, confirmed_paid_at, settlement_ref
            ) VALUES (
              ?, ?, ?, ?, ?, ?, ?,
              ?, ?, ?, ?,
              ?, ?,
              ?, ?, ?, ?, ?,
              ?, ?, ?, ?,
              ?, ?, ?,
              ?, ?, ?
            )`,
      args: [
        id,
        amount,
        input.type,
        input.accountId,
        input.categoryId,
        input.personId ?? null,
        occurredAt,
        input.notes ?? null,
        input.rawInput ?? null,
        input.status ?? "posted",
        input.persistedCycleTag ?? null,
        input.cashbackSharePercent ?? 0,
        toInt(input.cashbackShareFixed ?? 0),
        input.shopId ?? null,
        input.shopSource ?? null,
        input.subtype ?? null,
        input.debtCycleTag ?? null,
        input.fromAccountId ?? null,
        finalPrice,
        input.recon ?? null,
        input.reconStatus ?? "unreconciled",
        input.notCalculateBalance ? 1 : 0,
        input.isSyncSheet === false ? 0 : 1,
        input.cancelledAt ?? null,
        input.idempotencyKey ?? null,
        input.settlementStage ?? "none",
        input.confirmedPaidAt ?? null,
        input.settlementRef ?? null,
      ],
    });
    const inserted = await this.findById(id);
    if (!inserted) {
      throw new Error(`Failed to load inserted transaction: ${id}`);
    }
    return inserted;
  }

  async update(
    id: string,
    patch: UpdateTransactionInput,
  ): Promise<TransactionRow | null> {
    const sets: string[] = [];
    const args: Array<string | number | null> = [];

    const pushField = (col: string, val: string | number | null) => {
      sets.push(`${col} = ?`);
      args.push(val);
    };

    if (patch.amount !== undefined) pushField("amount", toInt(patch.amount));
    if (patch.type !== undefined) pushField("type", patch.type);
    if (patch.accountId !== undefined) pushField("account_id", patch.accountId);
    if (patch.categoryId !== undefined) {
      pushField("category_id", patch.categoryId);
    }
    if (patch.personId !== undefined) pushField("person_id", patch.personId);
    if (patch.occurredAt !== undefined) {
      pushField("occurred_at", patch.occurredAt);
    }
    if (patch.notes !== undefined) pushField("notes", patch.notes);
    if (patch.status !== undefined) pushField("status", patch.status);
    if (patch.persistedCycleTag !== undefined) {
      pushField("persisted_cycle_tag", patch.persistedCycleTag);
    }
    if (patch.cashbackSharePercent !== undefined) {
      pushField("cashback_share_percent", patch.cashbackSharePercent);
    }
    if (patch.cashbackShareFixed !== undefined) {
      pushField("cashback_share_fixed", toInt(patch.cashbackShareFixed));
    }
    if (patch.shopId !== undefined) pushField("shop_id", patch.shopId);
    if (patch.shopSource !== undefined) {
      pushField("shop_source", patch.shopSource);
    }
    if (patch.subtype !== undefined) pushField("subtype", patch.subtype);
    if (patch.debtCycleTag !== undefined) {
      pushField("debt_cycle_tag", patch.debtCycleTag);
    }
    if (patch.fromAccountId !== undefined) {
      pushField("from_account_id", patch.fromAccountId);
    }
    if (patch.finalPrice !== undefined) {
      pushField("final_price", toInt(patch.finalPrice));
    }
    if (patch.recon !== undefined) pushField("recon", patch.recon);
    if (patch.reconStatus !== undefined) {
      pushField("recon_status", patch.reconStatus);
    }
    if (patch.reconciledAt !== undefined) {
      pushField("reconciled_at", patch.reconciledAt);
    }
    if (patch.reconciledBy !== undefined) {
      pushField("reconciled_by", patch.reconciledBy);
    }
    if (patch.reconCheckpointId !== undefined) {
      pushField("recon_checkpoint_id", patch.reconCheckpointId);
    }
    if (patch.notCalculateBalance !== undefined) {
      pushField("not_calculate_balance", patch.notCalculateBalance ? 1 : 0);
    }
    if (patch.isSyncSheet !== undefined) {
      pushField("is_sync_sheet", patch.isSyncSheet ? 1 : 0);
    }
    if (patch.cancelledAt !== undefined) {
      pushField("cancelled_at", patch.cancelledAt);
    }
    if (patch.settlementStage !== undefined) {
      pushField("settlement_stage", patch.settlementStage);
    }
    if (patch.confirmedPaidAt !== undefined) {
      pushField("confirmed_paid_at", patch.confirmedPaidAt);
    }
    if (patch.settlementRef !== undefined) {
      pushField("settlement_ref", patch.settlementRef);
    }

    if (sets.length === 0) {
      return this.findById(id);
    }

    args.push(id);
    await this.client.execute({
      sql: `UPDATE transactions SET ${sets.join(", ")} WHERE id = ?`,
      args,
    });
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.client.execute({
      sql: "DELETE FROM transactions WHERE id = ?",
      args: [id],
    });
    return res.rowsAffected > 0;
  }

  async insertCashbackEntry(input: {
    id?: string;
    transactionId: string;
    accountId: string | null;
    amount: number;
    mode?: string;
  }): Promise<CashbackEntryRow> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO cashback_entries (id, transaction_id, account_id, amount, mode)
            VALUES (?, ?, ?, ?, ?)`,
      args: [
        id,
        input.transactionId,
        input.accountId,
        toInt(input.amount),
        input.mode ?? "virtual",
      ],
    });
    return {
      id,
      transactionId: input.transactionId,
      accountId: input.accountId,
      amount: toInt(input.amount),
      mode: input.mode ?? "virtual",
      createdAt: new Date().toISOString(),
    };
  }

  async listCashbackEntries(
    transactionId: string,
  ): Promise<CashbackEntryRow[]> {
    const res = await this.client.execute({
      sql: `SELECT id, transaction_id, account_id, amount, mode, created_at
            FROM cashback_entries
            WHERE transaction_id = ?
            ORDER BY created_at ASC`,
      args: [transactionId],
    });
    return res.rows.map((row) => ({
      id: asString(row.id),
      transactionId: asNullableString(row.transaction_id),
      accountId: asNullableString(row.account_id),
      amount: toInt(asNumber(row.amount)),
      mode: asString(row.mode, "unknown"),
      createdAt: asString(row.created_at),
    }));
  }

  async clearCashbackEntries(transactionId: string): Promise<number> {
    const res = await this.client.execute({
      sql: "DELETE FROM cashback_entries WHERE transaction_id = ?",
      args: [transactionId],
    });
    return res.rowsAffected;
  }

  async sealReconciliationCheckpoint(
    input: SealCheckpointInput,
  ): Promise<string> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO reconciliation_checkpoints (
              id, account_id, cluster_key, checkpoint_at, anchor_txn_id,
              verified_available_balance, verified_utilized_debt,
              verified_own_balance, reconciled_by, is_locked, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        input.accountId,
        input.clusterKey ?? null,
        input.checkpointAt,
        input.anchorTxnId ?? null,
        input.verifiedAvailableBalance ?? null,
        input.verifiedUtilizedDebt ?? null,
        input.verifiedOwnBalance ?? null,
        input.reconciledBy,
        input.isLocked === false ? 0 : 1,
        input.notes ?? null,
      ],
    });
    return id;
  }

  async isLockedByReconciliation(txn: TransactionRow): Promise<boolean> {
    if (txn.reconStatus === "locked") return true;
    if (txn.reconCheckpointId) {
      const cp = await this.client.execute({
        sql: "SELECT is_locked FROM reconciliation_checkpoints WHERE id = ? LIMIT 1",
        args: [txn.reconCheckpointId],
      });
      if (cp.rows[0] && asBool(cp.rows[0].is_locked)) return true;
    }
    if (txn.accountId) {
      const res = await this.client.execute({
        sql: `SELECT id FROM reconciliation_checkpoints
              WHERE account_id = ?
                AND is_locked = 1
                AND datetime(checkpoint_at) >= datetime(?)
              LIMIT 1`,
        args: [txn.accountId, txn.occurredAt],
      });
      if (res.rows.length > 0) return true;
    }
    return false;
  }

  async getIdempotency(
    operation: string,
    idempotencyKey: string,
  ): Promise<IdempotencyRecord | null> {
    const res = await this.client.execute({
      sql: `SELECT operation, idempotency_key, state, transaction_id, response_json
            FROM finance_idempotency
            WHERE operation = ? AND idempotency_key = ?
            LIMIT 1`,
      args: [operation, idempotencyKey],
    });
    const row = res.rows[0];
    if (!row) return null;
    return {
      operation: asString(row.operation),
      idempotencyKey: asString(row.idempotency_key),
      state: asString(row.state),
      transactionId: asNullableString(row.transaction_id),
      responseJson: asNullableString(row.response_json),
    };
  }

  async saveIdempotency(input: {
    operation: string;
    idempotencyKey: string;
    state: string;
    transactionId?: string | null;
    responseJson?: string | null;
  }): Promise<void> {
    await this.client.execute({
      sql: `INSERT INTO finance_idempotency (
              operation, idempotency_key, state, transaction_id, response_json, completed_at
            ) VALUES (?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(operation, idempotency_key) DO UPDATE SET
              state = excluded.state,
              transaction_id = excluded.transaction_id,
              response_json = excluded.response_json,
              completed_at = datetime('now')`,
      args: [
        input.operation,
        input.idempotencyKey,
        input.state,
        input.transactionId ?? null,
        input.responseJson ?? null,
      ],
    });
  }
}

export { asNullableNumber };
