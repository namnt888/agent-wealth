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

export interface AccountRow {
  id: string;
  name: string;
  type: string;
  initialBalance: number;
  isActive: boolean;
  parentId: string | null;
  creditLimit: number;
  accountNumber: string | null;
  billingDay: number | null;
  paymentDueDay: number | null;
  cashbackType: string | null;
  interestConfig: string | null;
}

export interface AccountBalanceRow {
  accountId: string;
  accountName: string;
  type: string;
  isActive: boolean;
  parentId: string | null;
  familyRootName: string;
  isFamily: boolean;
  accountNumber: string | null;
  billingDay: number | null;
  paymentDueDay: number | null;
  cashbackType: string | null;
  interestConfig: string | null;
  ownCreditLimit: number;
  effectiveCreditLimit: number;
  ownBalance: number;
  availableBalance: number;
}

export interface CreateAccountInput {
  id?: string;
  name: string;
  type: string;
  initialBalance?: number;
  isActive?: boolean;
  parentId?: string | null;
  creditLimit?: number;
  accountNumber?: string | null;
  billingDay?: number | null;
  paymentDueDay?: number | null;
  cashbackType?: string;
  interestConfig?: string | null;
}

function mapAccount(row: Row): AccountRow {
  return {
    id: asString(row.id),
    name: asString(row.name),
    type: asString(row.type),
    initialBalance: toInt(asNumber(row.initial_balance)),
    isActive: asBool(row.is_active),
    parentId: asNullableString(row.parent_id),
    creditLimit: toInt(asNumber(row.credit_limit)),
    accountNumber: asNullableString(row.account_number),
    billingDay: asNullableNumber(row.billing_day),
    paymentDueDay: asNullableNumber(row.payment_due_day),
    cashbackType: asNullableString(row.cashback_type),
    interestConfig: asNullableString(row.interest_config),
  };
}

function mapBalance(row: Row): AccountBalanceRow {
  return {
    accountId: asString(row.account_id),
    accountName: asString(row.account_name),
    type: asString(row.type),
    isActive: asBool(row.is_active),
    parentId: asNullableString(row.parent_id),
    familyRootName: asString(row.family_root_name),
    isFamily: asBool(row.is_family),
    accountNumber: asNullableString(row.account_number),
    billingDay: asNullableNumber(row.billing_day),
    paymentDueDay: asNullableNumber(row.payment_due_day),
    cashbackType: asNullableString(row.cashback_type),
    interestConfig: asNullableString(row.interest_config),
    ownCreditLimit: toInt(asNumber(row.own_credit_limit)),
    effectiveCreditLimit: toInt(asNumber(row.effective_credit_limit)),
    ownBalance: toInt(asNumber(row.own_balance)),
    availableBalance: toInt(asNumber(row.available_balance)),
  };
}

export class AccountsRepo {
  constructor(private readonly client: Client) {}

  async listActive(): Promise<AccountRow[]> {
    const res = await this.client.execute(
      `SELECT id, name, type, initial_balance, is_active, parent_id, credit_limit,
              account_number, billing_day, payment_due_day, cashback_type, interest_config
       FROM accounts
       WHERE is_active = 1
       ORDER BY type ASC, name ASC`,
    );
    return res.rows.map(mapAccount);
  }

  async findById(id: string): Promise<AccountRow | null> {
    const res = await this.client.execute({
      sql: `SELECT id, name, type, initial_balance, is_active, parent_id, credit_limit,
                   account_number, billing_day, payment_due_day, cashback_type, interest_config
            FROM accounts WHERE id = ? LIMIT 1`,
      args: [id],
    });
    const row = res.rows[0];
    return row ? mapAccount(row) : null;
  }

  async findByName(name: string): Promise<AccountRow | null> {
    const res = await this.client.execute({
      sql: `SELECT id, name, type, initial_balance, is_active, parent_id, credit_limit,
                   account_number, billing_day, payment_due_day, cashback_type, interest_config
            FROM accounts
            WHERE LOWER(name) = LOWER(TRIM(?))
            LIMIT 1`,
      args: [name],
    });
    const row = res.rows[0];
    return row ? mapAccount(row) : null;
  }

  async listBalances(options?: {
    type?: string;
    includeInactive?: boolean;
  }): Promise<AccountBalanceRow[]> {
    const conditions: string[] = [];
    const args: Array<string | number> = [];

    if (!options?.includeInactive) {
      conditions.push("is_active = 1");
    }
    if (options?.type) {
      conditions.push("type = ?");
      args.push(options.type);
    }

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const res = await this.client.execute({
      sql: `SELECT account_id, account_name, type, is_active, parent_id, family_root_name,
                   is_family, account_number, billing_day, payment_due_day, cashback_type,
                   interest_config, own_credit_limit, effective_credit_limit,
                   own_balance, available_balance
            FROM v_account_available_balance
            ${where}
            ORDER BY type ASC, account_name ASC`,
      args,
    });
    return res.rows.map(mapBalance);
  }

  async getBalanceById(accountId: string): Promise<AccountBalanceRow | null> {
    const res = await this.client.execute({
      sql: `SELECT account_id, account_name, type, is_active, parent_id, family_root_name,
                   is_family, account_number, billing_day, payment_due_day, cashback_type,
                   interest_config, own_credit_limit, effective_credit_limit,
                   own_balance, available_balance
            FROM v_account_available_balance
            WHERE account_id = ?
            LIMIT 1`,
      args: [accountId],
    });
    const row = res.rows[0];
    return row ? mapBalance(row) : null;
  }

  async getLastPostedByAccount(): Promise<Record<string, string>> {
    const res = await this.client.execute(
      `SELECT aid AS account_id, MAX(datetime(occurred_at)) AS last_at
       FROM (
         SELECT account_id AS aid, occurred_at
         FROM transactions
         WHERE status = 'posted' AND account_id IS NOT NULL
         UNION ALL
         SELECT from_account_id AS aid, occurred_at
         FROM transactions
         WHERE status = 'posted' AND from_account_id IS NOT NULL
       )
       GROUP BY aid`,
    );
    const out: Record<string, string> = {};
    for (const row of res.rows) {
      const id = asString(row.account_id);
      const lastAt = asNullableString(row.last_at);
      if (id && lastAt) out[id] = lastAt;
    }
    return out;
  }

  async create(input: CreateAccountInput): Promise<AccountRow> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO accounts (
              id, name, type, initial_balance, is_active, parent_id, credit_limit,
              account_number, billing_day, payment_due_day, cashback_type, interest_config
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        input.name,
        input.type,
        toInt(input.initialBalance ?? 0),
        input.isActive === false ? 0 : 1,
        input.parentId ?? null,
        toInt(input.creditLimit ?? 0),
        input.accountNumber ?? null,
        input.billingDay ?? null,
        input.paymentDueDay ?? null,
        input.cashbackType ?? "standard",
        input.interestConfig ?? null,
      ],
    });
    const created = await this.findById(id);
    if (!created) {
      throw new Error(`Failed to load created account: ${id}`);
    }
    return created;
  }
}
