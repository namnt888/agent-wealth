import { z } from "zod";

export const GasHealthResponseSchema = z.object({
  status: z.string().optional(),
  version: z.number().int().optional(),
  service: z.string().optional(),
  features: z.array(z.string()).optional(),
});
export type GasHealthResponse = z.infer<typeof GasHealthResponseSchema>;

export const GasPersonSyncRecordSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  subtype: z.string().nullable().optional(),
  occurred_at: z.string().min(1),
  notes: z.string(),
  amount: z.number().int(),
  cashback_share_percent: z.union([z.number(), z.literal("")]),
  cashback_share_fixed: z.union([z.number().int(), z.literal("")]),
  shop_source: z.string(),
  recon: z.string(),
  cycle_tag: z.string().min(1),
});
export type GasPersonSyncRecord = z.infer<typeof GasPersonSyncRecordSchema>;

export interface GasPersonTxnSource {
  id: string;
  type: string;
  subtype?: string | null;
  occurredAt: string;
  notes?: string | null;
  amount: number;
  cashbackSharePercent?: number;
  cashbackShareFixed?: number;
  shopSource?: string | null;
  recon?: string | null;
  cancelledAt?: string | null;
  status?: string;
  resolvedCycleTag: string;
}

export interface GasPersonSyncInput {
  personName: string;
  cycleTag: string;
  sheetMode?: "cycle" | "year";
  records: GasPersonSyncRecord[];
  sheetBankInfo?: string;
  sheetFullImg?: string;
  sheetShowBankAccount?: boolean;
  sheetShowQrImage?: boolean;
}

export interface GasBatchSyncRecord {
  cycle_id: string;
  cluster_key: string;
  cycle_month: string;
  item_id: string;
  card_account_id: string;
  cluster_name: string;
  source_bank_name: string;
  card_name: string;
  receiver_name: string;
  account_number: string;
  bank_name: string;
  mapped_bank_name: string;
  bank_id?: number | string;
  amount: number;
  memo: string;
  status: string;
  paid_in_month: number;
  item_status: string;
  txn_uuid?: string;
  row_key: string;
}

export interface GasBatchSyncInput {
  cycleMonth: string;
  targetSheetTab: string;
  exportBank?: string;
  totalAmount: number;
  records: GasBatchSyncRecord[];
  removeRecords?: GasBatchSyncRecord[];
  pruneOnly?: boolean;
  previewOnly?: boolean;
  expectedBefore?: unknown;
  expectedBeforeHash?: string;
  idempotencyKey?: string;
}

export interface GasSyncResult {
  status: "ok" | "error" | "timeout";
  httpStatus?: number;
  targetTab?: string;
  matchedCount?: number;
  syncedCount?: number;
  error?: string;
  gasVersion?: number;
  gas?: Record<string, unknown>;
}
