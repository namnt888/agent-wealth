import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client";
import { asBool, asNullableString, asNumber, asString, toInt } from "./helpers";

export const SYSTEM_SETTINGS_CONFIG_ID = "system_settings_v1";

export interface DeployConfigInput {
  id?: string;
  type: string;
  personId?: string | null;
  sheetUrl?: string | null;
  spreadsheetUrl?: string | null;
  configJson?: string | null;
}

export interface CreateServiceInput {
  id?: string;
  name: string;
  code?: string | null;
  pricePerCycle: number;
  totalSlots: number;
  accountId?: string | null;
  isActive?: boolean;
}

export interface CreateSubscriptionInput {
  id?: string;
  serviceId: string;
  personId?: string | null;
  accountId?: string | null;
  slotNumber: number;
  nextDue: string;
  prepaidUntil?: string | null;
  isActive?: boolean;
}

export interface DueSubscriptionRow {
  subscriptionId: string;
  slotNumber: number;
  nextDue: string;
  serviceId: string;
  serviceName: string;
  pricePerCycle: number;
  totalSlots: number;
  personId: string | null;
  personName: string | null;
  personLabel: string | null;
  accountName: string;
}

export interface PersonSheetConfigRow {
  personId: string;
  personName: string;
  personLabel: string | null;
  sheetMode: "cycle" | "year";
  gasUrl: string | null;
  spreadsheetUrl: string | null;
  sheetReceiptInfo: string | null;
  sheetShowBankAccount: boolean;
  sheetShowQrImage: boolean;
}

export interface PersonSheetTransactionRow {
  id: string;
  type: string;
  subtype: string | null;
  occurredAt: string;
  notes: string | null;
  amount: number;
  personId: string | null;
  cashbackSharePercent: number;
  cashbackShareFixed: number;
  shopSource: string;
  recon: string;
  cancelledAt: string | null;
  status: string;
  resolvedCycleTag: string;
}

export interface UpsertBankMappingInput {
  bankCode: string;
  shortName?: string | null;
  mbbName?: string | null;
  vibName?: string | null;
  aliases?: string[];
  exportBankType?: string | null;
  exportDisplayName?: string | null;
  exportBankId?: number | null;
}

export interface BankMappingRow {
  bankCode: string;
  shortName: string | null;
  mbbName: string | null;
  vibName: string | null;
  aliases: string[];
  exportDisplayName: string | null;
  exportBankId: number | null;
}

function parseAliases(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.map((v) => String(v)).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

function mapDueSubscription(row: Row): DueSubscriptionRow {
  return {
    subscriptionId: asString(row.subscription_id),
    slotNumber: toInt(asNumber(row.slot_number, 1)),
    nextDue: asString(row.next_due),
    serviceId: asString(row.service_id),
    serviceName: asString(row.service_name),
    pricePerCycle: toInt(asNumber(row.price_per_cycle)),
    totalSlots: Math.max(1, toInt(asNumber(row.total_slots, 1))),
    personId: asNullableString(row.person_id),
    personName: asNullableString(row.person_name),
    personLabel: asNullableString(row.person_label),
    accountName: asString(row.account_name, "SERVICE_PENDING"),
  };
}

function mapPersonSheetConfig(row: Row): PersonSheetConfigRow {
  const mode = asString(row.sheet_mode, "cycle").trim().toLowerCase();
  return {
    personId: asString(row.person_id),
    personName: asString(row.person_name),
    personLabel: asNullableString(row.person_label),
    sheetMode: mode === "year" ? "year" : "cycle",
    gasUrl: asNullableString(row.gas_url),
    spreadsheetUrl: asNullableString(row.spreadsheet_url),
    sheetReceiptInfo: asNullableString(row.sheet_receipt_info),
    sheetShowBankAccount: asBool(row.sheet_show_bank_account),
    sheetShowQrImage: asBool(row.sheet_show_qr_image),
  };
}

function mapPersonSheetTxn(row: Row): PersonSheetTransactionRow {
  return {
    id: asString(row.id),
    type: asString(row.type),
    subtype: asNullableString(row.subtype),
    occurredAt: asString(row.occurred_at),
    notes: asNullableString(row.notes),
    amount: toInt(asNumber(row.amount)),
    personId: asNullableString(row.person_id),
    cashbackSharePercent: asNumber(row.cashback_share_percent),
    cashbackShareFixed: toInt(asNumber(row.cashback_share_fixed)),
    shopSource: asString(row.shop_source),
    recon: asString(row.recon),
    cancelledAt: asNullableString(row.cancelled_at),
    status: asString(row.status, "posted"),
    resolvedCycleTag: asString(row.resolved_cycle_tag),
  };
}

export class AutomationRepo {
  constructor(private readonly client: Client) {}

  async getSystemSettings(): Promise<string | null> {
    const res = await this.client.execute({
      sql: `SELECT config_json
            FROM deploy_configs
            WHERE id = ? OR type = 'system_settings'
            ORDER BY updated_at DESC
            LIMIT 1`,
      args: [SYSTEM_SETTINGS_CONFIG_ID],
    });
    const row = res.rows[0];
    return row ? asNullableString(row.config_json) : null;
  }

  async saveSystemSettings(configJson: string): Promise<void> {
    await this.client.execute({
      sql: `INSERT INTO deploy_configs (id, type, config_json, updated_at)
            VALUES (?, 'system_settings', ?, datetime('now'))
            ON CONFLICT(id) DO UPDATE SET
              config_json = excluded.config_json,
              updated_at = datetime('now')`,
      args: [SYSTEM_SETTINGS_CONFIG_ID, configJson],
    });
  }

  async upsertDeployConfig(input: DeployConfigInput): Promise<string> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO deploy_configs (
              id, type, person_id, sheet_url, spreadsheet_url, config_json, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(id) DO UPDATE SET
              type = excluded.type,
              person_id = excluded.person_id,
              sheet_url = excluded.sheet_url,
              spreadsheet_url = excluded.spreadsheet_url,
              config_json = excluded.config_json,
              updated_at = datetime('now')`,
      args: [
        id,
        input.type,
        input.personId ?? null,
        input.sheetUrl ?? null,
        input.spreadsheetUrl ?? null,
        input.configJson ?? null,
      ],
    });
    return id;
  }

  async createService(input: CreateServiceInput): Promise<string> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO services (
              id, name, code, price_per_cycle, total_slots, is_active, account_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        input.name,
        input.code ?? null,
        toInt(input.pricePerCycle),
        Math.max(1, toInt(input.totalSlots)),
        input.isActive === false ? 0 : 1,
        input.accountId ?? null,
      ],
    });
    return id;
  }

  async createSubscription(input: CreateSubscriptionInput): Promise<string> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO subscriptions (
              id, service_id, person_id, account_id, slot_number, next_due, prepaid_until, is_active
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        input.serviceId,
        input.personId ?? null,
        input.accountId ?? null,
        Math.max(1, toInt(input.slotNumber)),
        input.nextDue,
        input.prepaidUntil ?? null,
        input.isActive === false ? 0 : 1,
      ],
    });
    return id;
  }

  async listDueSubscriptions(
    asOfDate: string,
    cycleTag: string,
  ): Promise<DueSubscriptionRow[]> {
    const res = await this.client.execute({
      sql: `SELECT
              sub.id AS subscription_id,
              sub.slot_number,
              sub.next_due,
              srv.id AS service_id,
              srv.name AS service_name,
              srv.price_per_cycle,
              srv.total_slots,
              p.id AS person_id,
              p.name AS person_name,
              p.label AS person_label,
              COALESCE(a_srv.name, a_sub.name, 'SERVICE_PENDING') AS account_name
            FROM subscriptions sub
            JOIN services srv ON srv.id = sub.service_id
            LEFT JOIN people p ON p.id = sub.person_id
            LEFT JOIN accounts a_sub ON a_sub.id = sub.account_id
            LEFT JOIN accounts a_srv ON a_srv.id = srv.account_id
            WHERE sub.is_active = 1
              AND srv.is_active = 1
              AND (sub.prepaid_until IS NULL OR substr(sub.prepaid_until, 1, 10) <= ?)
              AND (
                substr(sub.next_due, 1, 10) <= ?
                OR (
                  substr(sub.next_due, 1, 10) = date(?, '+1 month')
                  AND NOT EXISTS (
                    SELECT 1
                    FROM transactions t
                    WHERE t.person_id = sub.person_id
                      AND t.status = 'posted'
                      AND t.subtype = 'lent'
                      AND COALESCE(t.debt_cycle_tag, t.persisted_cycle_tag) = ?
                      AND t.notes = srv.name || ' ' || ? || ' (Slot ' || sub.slot_number || '/' || srv.total_slots || ')'
                  )
                )
              )
            ORDER BY srv.name ASC, sub.slot_number ASC`,
      args: [asOfDate, asOfDate, asOfDate, cycleTag, cycleTag],
    });
    return res.rows.map(mapDueSubscription);
  }

  async advanceSubscriptionNextDue(
    subscriptionId: string,
    asOfDate: string,
  ): Promise<boolean> {
    const res = await this.client.execute({
      sql: `UPDATE subscriptions
            SET next_due = date(substr(next_due, 1, 10), '+1 month'),
                last_synced_at = datetime('now'),
                is_synced = 1
            WHERE id = ?
              AND substr(next_due, 1, 10) <= ?`,
      args: [subscriptionId, asOfDate],
    });
    return res.rowsAffected > 0;
  }

  async hasPostedNoteInMonth(
    notePattern: string,
    cycleMonth: string,
  ): Promise<boolean> {
    const res = await this.client.execute({
      sql: `SELECT COUNT(*) AS cnt
            FROM transactions
            WHERE status = 'posted'
              AND LOWER(COALESCE(notes, '')) LIKE LOWER(?)
              AND substr(occurred_at, 1, 7) = ?`,
      args: [`%${notePattern}%`, cycleMonth],
    });
    return asNumber(res.rows[0]?.cnt) > 0;
  }

  async findPersonSheetConfig(
    personNameOrId: string,
  ): Promise<PersonSheetConfigRow | null> {
    const res = await this.client.execute({
      sql: `SELECT
              p.id AS person_id,
              p.name AS person_name,
              p.label AS person_label,
              COALESCE(p.sheet_mode, 'cycle') AS sheet_mode,
              COALESCE(
                NULLIF(dc.sheet_url, ''),
                CASE WHEN p.sheet_url LIKE 'https://script.google.com/%' THEN p.sheet_url ELSE NULL END
              ) AS gas_url,
              COALESCE(
                NULLIF(dc.spreadsheet_url, ''),
                CASE
                  WHEN LOWER(COALESCE(p.sheet_mode, '')) = 'year'
                  THEN COALESCE(NULLIF(p.sheet_year_url, ''), p.sheet_url)
                  ELSE p.sheet_url
                END
              ) AS spreadsheet_url,
              p.sheet_receipt_info,
              COALESCE(p.sheet_show_bank_account, 0) AS sheet_show_bank_account,
              COALESCE(p.sheet_show_qr_image, 0) AS sheet_show_qr_image
            FROM people p
            LEFT JOIN deploy_configs dc
              ON dc.person_id = p.id AND dc.type = 'people_sync'
            WHERE p.id = ?
               OR LOWER(p.name) = LOWER(TRIM(?))
               OR LOWER(COALESCE(p.label, '')) = LOWER(TRIM(?))
            LIMIT 1`,
      args: [personNameOrId, personNameOrId, personNameOrId],
    });
    const row = res.rows[0];
    return row ? mapPersonSheetConfig(row) : null;
  }

  async listPersonSheetTransactions(
    personId: string,
    cycleTag: string,
    sheetMode: "cycle" | "year" = "cycle",
  ): Promise<PersonSheetTransactionRow[]> {
    const trimmed = cycleTag.trim();
    const yearMatch =
      sheetMode === "year" ? /^(\d{4})(?:-\d{2})?$/.exec(trimmed) : null;
    const targetYear = yearMatch?.[1] ?? null;

    const sql = targetYear
      ? `SELECT
           t.id, t.type, t.subtype, t.occurred_at, t.notes,
           COALESCE(t.amount, 0) AS amount,
           t.person_id,
           COALESCE(t.cashback_share_percent, 0) AS cashback_share_percent,
           COALESCE(t.cashback_share_fixed, 0) AS cashback_share_fixed,
           COALESCE(NULLIF(t.shop_source, ''), NULLIF(s.name, ''), a.name, '') AS shop_source,
           COALESCE(t.recon, '') AS recon,
           t.cancelled_at,
           t.status,
           COALESCE(t.debt_cycle_tag, t.persisted_cycle_tag, '') AS resolved_cycle_tag
         FROM transactions t
         LEFT JOIN accounts a ON a.id = t.account_id
         LEFT JOIN shops s ON s.id = t.shop_id
         WHERE t.person_id = ?
           AND t.status = 'posted'
           AND COALESCE(t.is_sync_sheet, 1) = 1
           AND (
             COALESCE(t.debt_cycle_tag, t.persisted_cycle_tag) = ?
             OR COALESCE(t.debt_cycle_tag, t.persisted_cycle_tag) LIKE ?
           )
         ORDER BY t.occurred_at ASC, t.created_at ASC`
      : `SELECT
           t.id, t.type, t.subtype, t.occurred_at, t.notes,
           COALESCE(t.amount, 0) AS amount,
           t.person_id,
           COALESCE(t.cashback_share_percent, 0) AS cashback_share_percent,
           COALESCE(t.cashback_share_fixed, 0) AS cashback_share_fixed,
           COALESCE(NULLIF(t.shop_source, ''), NULLIF(s.name, ''), a.name, '') AS shop_source,
           COALESCE(t.recon, '') AS recon,
           t.cancelled_at,
           t.status,
           COALESCE(t.debt_cycle_tag, t.persisted_cycle_tag, '') AS resolved_cycle_tag
         FROM transactions t
         LEFT JOIN accounts a ON a.id = t.account_id
         LEFT JOIN shops s ON s.id = t.shop_id
         WHERE t.person_id = ?
           AND t.status = 'posted'
           AND COALESCE(t.is_sync_sheet, 1) = 1
           AND COALESCE(t.debt_cycle_tag, t.persisted_cycle_tag) = ?
         ORDER BY t.occurred_at ASC, t.created_at ASC`;

    const args = targetYear
      ? [personId, targetYear, `${targetYear}-%`]
      : [personId, trimmed];
    const res = await this.client.execute({ sql, args });
    return res.rows.map(mapPersonSheetTxn);
  }

  async upsertBankMapping(input: UpsertBankMappingInput): Promise<void> {
    const code = input.bankCode.trim().toUpperCase();
    await this.client.execute({
      sql: `INSERT INTO bank_mappings (
              bank_code, short_name, mbb_name, vib_name, aliases, updated_at
            ) VALUES (?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(bank_code) DO UPDATE SET
              short_name = excluded.short_name,
              mbb_name = excluded.mbb_name,
              vib_name = excluded.vib_name,
              aliases = excluded.aliases,
              updated_at = datetime('now')`,
      args: [
        code,
        input.shortName ?? null,
        input.mbbName ?? null,
        input.vibName ?? null,
        JSON.stringify(input.aliases ?? []),
      ],
    });

    if (input.exportBankType && input.exportDisplayName) {
      await this.client.execute({
        sql: `INSERT INTO batch_export_bank_mappings (
                export_bank_type, bank_code, display_name, bank_id, updated_at
              ) VALUES (?, ?, ?, ?, datetime('now'))
              ON CONFLICT(export_bank_type, bank_code) DO UPDATE SET
                display_name = excluded.display_name,
                bank_id = excluded.bank_id,
                updated_at = datetime('now')`,
        args: [
          input.exportBankType.trim().toUpperCase(),
          code,
          input.exportDisplayName,
          input.exportBankId ?? null,
        ],
      });
    }
  }

  async listBankMappings(exportBankType?: string): Promise<BankMappingRow[]> {
    const bankType = exportBankType?.trim().toUpperCase();
    const res = bankType
      ? await this.client.execute({
          sql: `SELECT
                  bm.bank_code, bm.short_name, bm.mbb_name, bm.vib_name, bm.aliases,
                  bem.display_name AS export_display_name,
                  bem.bank_id AS export_bank_id
                FROM bank_mappings bm
                LEFT JOIN batch_export_bank_mappings bem
                  ON bem.export_bank_type = ? AND bem.bank_code = bm.bank_code
                ORDER BY bm.bank_code ASC`,
          args: [bankType],
        })
      : await this.client.execute(
          `SELECT
             bank_code, short_name, mbb_name, vib_name, aliases,
             NULL AS export_display_name,
             NULL AS export_bank_id
           FROM bank_mappings
           ORDER BY bank_code ASC`,
        );

    return res.rows.map((row) => ({
      bankCode: asString(row.bank_code),
      shortName: asNullableString(row.short_name),
      mbbName: asNullableString(row.mbb_name),
      vibName: asNullableString(row.vib_name),
      aliases: parseAliases(row.aliases),
      exportDisplayName: asNullableString(row.export_display_name),
      exportBankId:
        row.export_bank_id === null || row.export_bank_id === undefined
          ? null
          : toInt(asNumber(row.export_bank_id)),
    }));
  }
}
