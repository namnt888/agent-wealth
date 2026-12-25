import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client";
import { asNullableString, asNumber, asString, toInt } from "./helpers";

export interface CardAutopayCycleRow {
  id: string;
  cycleMonth: string;
  clusterKey: string;
  clusterName: string;
  sourceBankId: string | null;
  paymentDueDay: number;
  dueDate: string;
  status: string;
  totalAmount: number;
  exportBank: string | null;
  notes: string | null;
}

export interface UpsertAutopayCycleInput {
  id?: string;
  cycleMonth: string;
  clusterKey: string;
  clusterName: string;
  sourceBankId?: string | null;
  paymentDueDay: number;
  dueDate: string;
  status?: string;
  totalAmount?: number;
  exportBank?: string | null;
  notes?: string | null;
}

export interface UpsertAutopayItemInput {
  id?: string;
  cycleId: string;
  cardAccountId: string;
  statementAmount: number;
  status?: string;
}

function mapCycle(row: Row): CardAutopayCycleRow {
  return {
    id: asString(row.id),
    cycleMonth: asString(row.cycle_month),
    clusterKey: asString(row.cluster_key),
    clusterName: asString(row.cluster_name),
    sourceBankId: asNullableString(row.source_bank_id),
    paymentDueDay: toInt(asNumber(row.payment_due_day)),
    dueDate: asString(row.due_date),
    status: asString(row.status),
    totalAmount: toInt(asNumber(row.total_amount)),
    exportBank: asNullableString(row.export_bank),
    notes: asNullableString(row.notes),
  };
}

export class CardAutopayCyclesRepo {
  constructor(private readonly client: Client) {}

  async listPending(cycleMonth?: string): Promise<CardAutopayCycleRow[]> {
    const sql = cycleMonth
      ? `SELECT id, cycle_month, cluster_key, cluster_name, source_bank_id,
                payment_due_day, due_date, status, total_amount, export_bank, notes
         FROM card_autopay_cycles
         WHERE cycle_month = ? AND status NOT IN ('completed', 'archived')
         ORDER BY due_date ASC`
      : `SELECT id, cycle_month, cluster_key, cluster_name, source_bank_id,
                payment_due_day, due_date, status, total_amount, export_bank, notes
         FROM card_autopay_cycles
         WHERE status NOT IN ('completed', 'archived')
         ORDER BY due_date ASC`;
    const res = await this.client.execute(
      cycleMonth ? { sql, args: [cycleMonth] } : sql,
    );
    return res.rows.map(mapCycle);
  }

  async findByMonthAndCluster(
    cycleMonth: string,
    clusterKey: string,
  ): Promise<CardAutopayCycleRow | null> {
    const res = await this.client.execute({
      sql: `SELECT id, cycle_month, cluster_key, cluster_name, source_bank_id,
                   payment_due_day, due_date, status, total_amount, export_bank, notes
            FROM card_autopay_cycles
            WHERE cycle_month = ? AND cluster_key = ?
            LIMIT 1`,
      args: [cycleMonth, clusterKey],
    });
    const row = res.rows[0];
    return row ? mapCycle(row) : null;
  }

  async upsertCycle(
    input: UpsertAutopayCycleInput,
  ): Promise<CardAutopayCycleRow> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO card_autopay_cycles (
              id, cycle_month, cluster_key, cluster_name, source_bank_id,
              payment_due_day, due_date, status, total_amount, export_bank, notes, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(cycle_month, cluster_key) DO UPDATE SET
              cluster_name = excluded.cluster_name,
              source_bank_id = excluded.source_bank_id,
              payment_due_day = excluded.payment_due_day,
              due_date = excluded.due_date,
              status = excluded.status,
              total_amount = excluded.total_amount,
              export_bank = excluded.export_bank,
              notes = excluded.notes,
              updated_at = datetime('now')`,
      args: [
        id,
        input.cycleMonth,
        input.clusterKey,
        input.clusterName,
        input.sourceBankId ?? null,
        toInt(input.paymentDueDay),
        input.dueDate,
        input.status ?? "missing_batch",
        toInt(input.totalAmount ?? 0),
        input.exportBank ?? null,
        input.notes ?? null,
      ],
    });
    const saved = await this.findByMonthAndCluster(
      input.cycleMonth,
      input.clusterKey,
    );
    if (!saved) {
      throw new Error(
        `Failed to load autopay cycle: ${input.cycleMonth}/${input.clusterKey}`,
      );
    }
    return saved;
  }

  async upsertItem(input: UpsertAutopayItemInput): Promise<void> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO card_autopay_items (
              id, cycle_id, card_account_id, statement_amount, status
            ) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(cycle_id, card_account_id) DO UPDATE SET
              statement_amount = excluded.statement_amount,
              status = excluded.status`,
      args: [
        id,
        input.cycleId,
        input.cardAccountId,
        toInt(input.statementAmount),
        input.status ?? "pending",
      ],
    });
  }
}
