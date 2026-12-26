import {
  type BankLookupRow,
  type BatchBankType,
  BatchExportError,
  type BatchExportItem,
} from "./schemas";

/**
 * Build a case-insensitive bank code/shortName/alias -> display name map.
 */
export function buildBankLookupMap(
  rows: BankLookupRow[],
  bankNameField: "mbb_name" | "vib_name",
): Map<string, string> {
  const lookup = new Map<string, string>();
  for (const row of rows) {
    const fallbackName =
      bankNameField === "vib_name" ? row.vibName : row.mbbName;
    const targetName =
      row.exportDisplayName?.trim() ||
      fallbackName?.trim() ||
      row.mbbName?.trim() ||
      row.shortName?.trim() ||
      "";
    if (!targetName) continue;

    for (const candidate of [
      row.bankCode,
      row.shortName,
      ...(row.aliases ?? []),
    ]) {
      const key = candidate?.trim().toUpperCase();
      if (key) {
        lookup.set(key, targetName);
      }
    }
  }
  return lookup;
}

/**
 * Resolve mapped bank name for a single batch export item.
 */
export function resolveMappedBankName(
  item: BatchExportItem,
  lookup: Map<string, string>,
  bankType: BatchBankType,
): string {
  const explicit = item.mappedBankName?.trim();
  if (explicit) return explicit;

  const rawCode = item.bankCode?.trim().toUpperCase() ?? "";
  if (rawCode) {
    const mapped = lookup.get(rawCode);
    if (mapped) return mapped;
  }

  throw new BatchExportError(
    "MISSING_BANK_MAPPING",
    `Missing bank mapping for '${rawCode || "(empty bankCode)"}' in ${bankType} export profile`,
    { itemId: item.itemId ?? null, bankCode: rawCode || null, bankType },
  );
}
