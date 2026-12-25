import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client";
import { asBool, asNullableString, asNumber, asString, toInt } from "./helpers";

export interface PersonRow {
  id: string;
  name: string;
  label: string | null;
  isActive: boolean;
  sheetUrl: string | null;
  repayAccountId: string | null;
}

export interface PersonCycleDebtRow {
  personId: string;
  personName: string;
  personLabel: string;
  debtCycleTag: string;
  totalOriginal: number;
  totalCashback: number;
  totalFinalPrice: number;
  totalRepaid: number;
  netDebt: number;
  txnCount: number;
  sheetUrl: string | null;
}

export interface CreatePersonInput {
  id?: string;
  name: string;
  label?: string | null;
  isActive?: boolean;
  sheetUrl?: string | null;
  repayAccountId?: string | null;
}

function mapPerson(row: Row): PersonRow {
  return {
    id: asString(row.id),
    name: asString(row.name),
    label: asNullableString(row.label),
    isActive: asBool(row.is_active),
    sheetUrl: asNullableString(row.sheet_url),
    repayAccountId: asNullableString(row.repay_account_id),
  };
}

function mapDebt(row: Row): PersonCycleDebtRow {
  return {
    personId: asString(row.person_id),
    personName: asString(row.person_name),
    personLabel: asString(row.person_label),
    debtCycleTag: asString(row.debt_cycle_tag),
    totalOriginal: toInt(asNumber(row.total_original)),
    totalCashback: toInt(asNumber(row.total_cashback)),
    totalFinalPrice: toInt(asNumber(row.total_final_price)),
    totalRepaid: toInt(asNumber(row.total_repaid)),
    netDebt: toInt(asNumber(row.net_debt)),
    txnCount: toInt(asNumber(row.txn_count)),
    sheetUrl: asNullableString(row.sheet_url),
  };
}

export class PeopleRepo {
  constructor(private readonly client: Client) {}

  async listActive(): Promise<PersonRow[]> {
    const res = await this.client.execute(
      `SELECT id, name, label, is_active, sheet_url, repay_account_id
       FROM people
       WHERE is_active = 1
       ORDER BY name ASC`,
    );
    return res.rows.map(mapPerson);
  }

  async findById(id: string): Promise<PersonRow | null> {
    const res = await this.client.execute({
      sql: `SELECT id, name, label, is_active, sheet_url, repay_account_id
            FROM people WHERE id = ? LIMIT 1`,
      args: [id],
    });
    const row = res.rows[0];
    return row ? mapPerson(row) : null;
  }

  async findByNameOrLabel(value: string): Promise<PersonRow | null> {
    const res = await this.client.execute({
      sql: `SELECT id, name, label, is_active, sheet_url, repay_account_id
            FROM people
            WHERE LOWER(name) = LOWER(TRIM(?))
               OR LOWER(COALESCE(label, '')) = LOWER(TRIM(?))
            LIMIT 1`,
      args: [value, value],
    });
    const row = res.rows[0];
    return row ? mapPerson(row) : null;
  }

  async listCycleDebts(options?: {
    personNames?: string[];
  }): Promise<PersonCycleDebtRow[]> {
    const names = options?.personNames;
    if (names && names.length === 0) return [];

    let sql = `SELECT person_id, person_name, person_label, debt_cycle_tag,
                      total_original, total_cashback, total_final_price,
                      total_repaid, net_debt, txn_count, sheet_url
               FROM v_person_cycle_debt`;
    const args: string[] = [];

    if (names && names.length > 0) {
      const placeholders = names.map(() => "?").join(", ");
      sql += ` WHERE person_name IN (${placeholders}) OR person_label IN (${placeholders})`;
      args.push(...names, ...names);
    }

    sql += " ORDER BY debt_cycle_tag DESC, net_debt DESC";
    const res = await this.client.execute({ sql, args });
    return res.rows.map(mapDebt);
  }

  async create(input: CreatePersonInput): Promise<PersonRow> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO people (id, name, label, is_active, sheet_url, repay_account_id)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        input.name,
        input.label ?? null,
        input.isActive === false ? 0 : 1,
        input.sheetUrl ?? null,
        input.repayAccountId ?? null,
      ],
    });
    const created = await this.findById(id);
    if (!created) {
      throw new Error(`Failed to load created person: ${id}`);
    }
    return created;
  }
}
