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

export interface CardCycleCashbackRow {
  accountId: string;
  accountName: string;
  billingDay: number | null;
  cashbackType: string | null;
  cycleTag: string;
  spentAmount: number;
  minSpendRequired: number;
  isMinSpendMet: boolean;
  minSpendNeeded: number;
  estCashback: number;
  maxCashbackCap: number;
  remainingCbCap: number;
  sharedCashback: number;
  netVolProfit: number;
  realAwarded: number;
}

export interface UpsertCashbackCycleInput {
  id?: string;
  accountId: string;
  cycleTag: string;
  spentAmount?: number;
  virtualProfit?: number;
  realAwarded?: number;
  status?: string;
  cbMinSpend?: number;
  cbMaxBudget?: number;
}

function mapCashbackRow(row: Row): CardCycleCashbackRow {
  return {
    accountId: asString(row.account_id),
    accountName: asString(row.account_name),
    billingDay: asNullableNumber(row.billing_day),
    cashbackType: asNullableString(row.cashback_type),
    cycleTag: asString(row.cycle_tag),
    spentAmount: toInt(asNumber(row.spent_amount)),
    minSpendRequired: toInt(asNumber(row.min_spend_required)),
    isMinSpendMet: asBool(row.is_min_spend_met),
    minSpendNeeded: toInt(asNumber(row.min_spend_needed)),
    estCashback: toInt(asNumber(row.est_cashback)),
    maxCashbackCap: toInt(asNumber(row.max_cashback_cap)),
    remainingCbCap: toInt(asNumber(row.remaining_cb_cap)),
    sharedCashback: toInt(asNumber(row.shared_cashback)),
    netVolProfit: toInt(asNumber(row.net_vol_profit)),
    realAwarded: toInt(asNumber(row.real_awarded)),
  };
}

export class CashbackCyclesRepo {
  constructor(private readonly client: Client) {}

  async listCardCycleCashback(options?: {
    accountNames?: string[];
  }): Promise<CardCycleCashbackRow[]> {
    const names = options?.accountNames;
    if (names && names.length === 0) return [];

    let sql = `SELECT account_id, account_name, billing_day, cashback_type, cycle_tag,
                      spent_amount, min_spend_required, is_min_spend_met,
                      min_spend_needed, est_cashback, max_cashback_cap,
                      remaining_cb_cap, shared_cashback, net_vol_profit, real_awarded
               FROM v_card_cycle_cashback`;
    const args: string[] = [];

    if (names && names.length > 0) {
      const placeholders = names.map(() => "?").join(", ");
      sql += ` WHERE account_name IN (${placeholders})`;
      args.push(...names);
    }

    sql +=
      " ORDER BY CASE WHEN cycle_tag IS NULL THEN 1 ELSE 0 END ASC, cycle_tag DESC, account_name ASC";
    const res = await this.client.execute({ sql, args });
    return res.rows.map(mapCashbackRow);
  }

  async upsertCycle(input: UpsertCashbackCycleInput): Promise<string> {
    const existing = await this.client.execute({
      sql: `SELECT id FROM cashback_cycles
            WHERE account_id = ? AND cycle_tag = ? LIMIT 1`,
      args: [input.accountId, input.cycleTag],
    });
    const existingId = existing.rows[0]
      ? asString(existing.rows[0].id)
      : undefined;

    if (existingId) {
      await this.client.execute({
        sql: `UPDATE cashback_cycles
              SET spent_amount = ?, virtual_profit = ?, real_awarded = ?,
                  status = ?, cb_min_spend = ?, cb_max_budget = ?
              WHERE id = ?`,
        args: [
          toInt(input.spentAmount ?? 0),
          toInt(input.virtualProfit ?? 0),
          toInt(input.realAwarded ?? 0),
          input.status ?? "open",
          toInt(input.cbMinSpend ?? 0),
          toInt(input.cbMaxBudget ?? 0),
          existingId,
        ],
      });
      return existingId;
    }

    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO cashback_cycles (
              id, account_id, cycle_tag, spent_amount, virtual_profit,
              real_awarded, status, cb_min_spend, cb_max_budget
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        input.accountId,
        input.cycleTag,
        toInt(input.spentAmount ?? 0),
        toInt(input.virtualProfit ?? 0),
        toInt(input.realAwarded ?? 0),
        input.status ?? "open",
        toInt(input.cbMinSpend ?? 0),
        toInt(input.cbMaxBudget ?? 0),
      ],
    });
    return id;
  }
}
