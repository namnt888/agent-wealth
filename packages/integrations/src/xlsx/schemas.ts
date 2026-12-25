import { z } from "zod";

export const SUPPORTED_BATCH_BANKS = ["MBB", "VIB"] as const;
export const BatchBankTypeSchema = z.enum(SUPPORTED_BATCH_BANKS);
export type BatchBankType = z.infer<typeof BatchBankTypeSchema>;

export const BatchColumnFieldSchema = z.enum([
  "index",
  "bank_number",
  "receiver_name",
  "mapped_bank_name",
  "amount",
  "note",
  "bank_id",
]);
export type BatchColumnField = z.infer<typeof BatchColumnFieldSchema>;

export const BatchColumnConfigSchema = z.object({
  col: z.string().regex(/^[A-Z]+$/),
  field: BatchColumnFieldSchema,
  type: z.enum(["string", "number"]),
  style: z.string().optional(),
});
export type BatchColumnConfig = z.infer<typeof BatchColumnConfigSchema>;

export const BatchTemplateSchema = z.object({
  bankType: BatchBankTypeSchema,
  targetSheetXml: z.string().min(1),
  headerRow: z.number().int().positive(),
  startRow: z.number().int().positive(),
  bankNameField: z.enum(["mbb_name", "vib_name"]),
  rowSpans: z.string().min(1),
  columns: z.array(BatchColumnConfigSchema).min(1),
});
export type BatchTemplateSchemaType = z.infer<typeof BatchTemplateSchema>;

export const BatchExportItemSchema = z.object({
  itemId: z.string().optional(),
  receiverName: z.string().optional(),
  bankNumber: z.string().optional(),
  bankCode: z.string().optional(),
  mappedBankName: z.string().optional(),
  bankId: z.number().int().optional(),
  amount: z.number().finite(),
  note: z.string().optional(),
  cardName: z.string().optional(),
  cycleMonth: z.string().optional(),
});
export type BatchExportItem = z.infer<typeof BatchExportItemSchema>;

export interface BankLookupRow {
  bankCode: string;
  shortName?: string | null;
  mbbName?: string | null;
  vibName?: string | null;
  aliases?: string[];
  exportDisplayName?: string | null;
}

export interface GenerateBatchXlsxInput {
  bankType: BatchBankType;
  items: BatchExportItem[];
  templateBuffer?: Uint8Array | Buffer;
  bankMappings?: BankLookupRow[];
  schemaOverride?: BatchTemplateSchemaType;
}

export interface GenerateBatchXlsxResult {
  buffer: Buffer;
  bankType: BatchBankType;
  rowsWritten: number;
  totalAmount: number;
  zeroAmountItemsSkipped: number;
  templateSha256: string;
  outputSha256: string;
}

export interface InspectedSheetPreview {
  nonEmptyRows: number;
  previewRows: Array<{
    row: number;
    cells: Record<string, string>;
    styles: Record<string, string>;
  }>;
}

export interface InspectBatchTemplateResult {
  sheetNames: string[];
  sharedStringsCount: number;
  sheets: Record<string, InspectedSheetPreview>;
  hasDataValidations: boolean;
  hasHyperlinks: boolean;
  detectedSchema: {
    targetSheetXml: string;
    headerRow: number;
    startRow: number;
    existingSampleRows: number[];
    columns: Array<{
      col: string;
      field: string;
      type: "string" | "number";
      style: string;
      header: string;
    }>;
  } | null;
}

export const BUILTIN_BATCH_SCHEMAS: Record<
  BatchBankType,
  BatchTemplateSchemaType
> = {
  MBB: {
    bankType: "MBB",
    targetSheetXml: "xl/worksheets/sheet1.xml",
    headerRow: 2,
    startRow: 3,
    bankNameField: "mbb_name",
    rowSpans: "1:6",
    columns: [
      { col: "A", field: "index", type: "number", style: "3" },
      { col: "B", field: "bank_number", type: "string", style: "3" },
      { col: "C", field: "receiver_name", type: "string", style: "3" },
      { col: "D", field: "mapped_bank_name", type: "string", style: "3" },
      { col: "E", field: "amount", type: "number", style: "4" },
      { col: "F", field: "note", type: "string", style: "3" },
    ],
  },
  VIB: {
    bankType: "VIB",
    targetSheetXml: "xl/worksheets/sheet1.xml",
    headerRow: 4,
    startRow: 5,
    bankNameField: "vib_name",
    rowSpans: "1:7",
    columns: [
      { col: "A", field: "index", type: "number", style: "30" },
      { col: "B", field: "receiver_name", type: "string", style: "32" },
      { col: "C", field: "bank_number", type: "string", style: "31" },
      { col: "D", field: "amount", type: "number", style: "33" },
      { col: "E", field: "note", type: "string", style: "36" },
      { col: "F", field: "mapped_bank_name", type: "string", style: "37" },
    ],
  },
};

export class BatchExportError extends Error {
  readonly code:
    | "NO_POSITIVE_ITEMS"
    | "INCOMPLETE_BENEFICIARY"
    | "MISSING_BANK_MAPPING"
    | "INVALID_TEMPLATE";
  readonly details?: unknown;

  constructor(
    code: BatchExportError["code"],
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "BatchExportError";
    this.code = code;
    this.details = details;
  }
}
