/**
 * Format an integer VND amount as `1.234.567 ₫`.
 */
export function formatVnd(value: unknown): string {
  const num = typeof value === "number" ? value : Number(value ?? 0);
  if (!Number.isFinite(num)) return "0 ₫";
  const rounded = Math.round(num);
  const sign = rounded < 0 ? "-" : "";
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${formatted} ₫`;
}

export function formatBalancesTable(
  rows: Array<Record<string, unknown>>,
): string {
  if (rows.length === 0) return "No matching accounts.";

  const banks = rows.filter((r) => r.type !== "credit_card");
  const cards = rows.filter((r) => r.type === "credit_card");
  const sections: string[] = [];

  if (banks.length > 0) {
    sections.push(
      [
        "| Tài khoản | Số dư riêng | Tổng khả dụng |",
        "| --- | ---: | ---: |",
        ...banks.map(
          (r) =>
            `| ${String(r.accountName)} | ${formatVnd(r.ownBalance)} | ${formatVnd(r.availableBalance)} |`,
        ),
      ].join("\n"),
    );
  }

  if (cards.length > 0) {
    sections.push(
      [
        "| Thẻ tín dụng | Khả dụng | Hạn mức |",
        "| --- | ---: | ---: |",
        ...cards.map(
          (r) =>
            `| ${String(r.accountName)} | ${formatVnd(r.availableBalance)} | ${formatVnd(r.effectiveCreditLimit)} |`,
        ),
      ].join("\n"),
    );
  }

  return sections.join("\n\n");
}

export function formatAuditTable(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return "No audit results.";
  return [
    "| Nhãn | Real | DB | Lệch (Real - DB) | Gợi ý |",
    "| --- | ---: | ---: | ---: | --- |",
    ...rows.map(
      (r) =>
        `| ${String(r.label)} | ${formatVnd(r.real)} | ${formatVnd(r.db)} | ${formatVnd(r.delta)} | ${r.hint ? String(r.hint) : "—"} |`,
    ),
  ].join("\n");
}

export function formatDebtsTable(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return "No matching debts.";
  return [
    "| Người | Kỳ | Gốc | CB Share | Final | Đã trả | Còn lại |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ...rows.map(
      (r) =>
        `| ${String(r.personLabel ?? r.personName)} | ${String(r.cycleTag ?? "—")} | ${formatVnd(r.totalOriginal ?? r.grossDebt)} | ${formatVnd(r.totalCashback)} | ${formatVnd(r.totalFinal ?? r.finalDebt)} | ${formatVnd(r.totalPaid ?? r.paidAmount)} | ${formatVnd(r.netDebt)} |`,
    ),
  ].join("\n");
}

export function formatCashbackTable(
  rows: Array<Record<string, unknown>>,
): string {
  if (rows.length === 0) return "No matching cashback cycles.";
  return [
    "| Thẻ | Kỳ | Cap tối đa | Đã dùng | Còn lại |",
    "| --- | --- | ---: | ---: | ---: |",
    ...rows.map(
      (r) =>
        `| ${String(r.accountName)} | ${String(r.cycleTag)} | ${formatVnd(r.cbMaxBudget)} | ${formatVnd(r.virtualProfit)} | ${formatVnd(r.remainingCbCap)} |`,
    ),
  ].join("\n");
}
