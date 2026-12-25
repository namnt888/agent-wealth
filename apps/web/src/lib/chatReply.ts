import type { CommandResult } from "@agent-wealth/llm";

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")} ₫`;
}

interface BalanceSummaryRow {
  accountName: string;
  type: string;
  ownBalance: number;
  availableBalance: number;
}

interface DebtSummaryRow {
  personLabel: string;
  debtCycleTag: string;
  totalOriginal: number;
  totalCashback: number;
  totalFinalPrice: number;
  totalRepaid: number;
  netDebt: number;
}

interface CashbackSummaryRow {
  accountName: string;
  cycleTag: string;
  estCashback: number;
  remainingCbCap: number;
}

/**
 * Format a deterministic `@agent-wealth/llm` CommandResult into compact Vietnamese Markdown.
 * Zero mental arithmetic — displays DB/domain values verbatim.
 */
export function formatCommandReply(result: CommandResult): string {
  if (result.status === "clarify") {
    const candidates = result.clarify?.candidates?.length
      ? `\nCác lựa chọn: ${result.clarify.candidates.join(", ")}`
      : "";
    return `❓ ${result.clarify?.question ?? "Bạn nói rõ hơn giúp mình nhé?"}${candidates}`;
  }

  if (result.status === "forbidden") {
    return `⛔ ${result.message ?? "Không đủ quyền thực hiện thao tác này."}`;
  }

  if (result.status === "dry_run") {
    return `📝 Preview (${result.intent.intent}) — chưa ghi DB. Vui lòng xác nhận để thực thi.`;
  }

  if (result.intent.intent === "get_balances" && Array.isArray(result.data)) {
    const rows = result.data as BalanceSummaryRow[];
    if (rows.length === 0) return "Không tìm thấy tài khoản khớp yêu cầu.";
    const lines = rows.slice(0, 12).map((row) => {
      if (row.type === "credit_card") {
        return `• ${row.accountName}: Khả dụng ${formatVnd(row.availableBalance)}`;
      }
      return `• ${row.accountName}: Riêng ${formatVnd(row.ownBalance)} | Khả dụng ${formatVnd(row.availableBalance)}`;
    });
    return `💰 Số dư (${rows.length}):\n${lines.join("\n")}`;
  }

  if (result.intent.intent === "get_debts" && Array.isArray(result.data)) {
    const rows = result.data as DebtSummaryRow[];
    if (rows.length === 0) return "Không có công nợ nào.";
    const lines = rows
      .slice(0, 12)
      .map(
        (row) =>
          `• ${row.personLabel} (${row.debtCycleTag}): Gốc ${formatVnd(row.totalOriginal)} | CB ${formatVnd(row.totalCashback)} | Còn ${formatVnd(row.netDebt)}`,
      );
    return `📒 Công nợ (${rows.length}):\n${lines.join("\n")}`;
  }

  if (result.intent.intent === "get_cashback" && Array.isArray(result.data)) {
    const rows = result.data as CashbackSummaryRow[];
    if (rows.length === 0) return "Không có dữ liệu cashback.";
    const lines = rows
      .slice(0, 12)
      .map(
        (row) =>
          `• ${row.accountName} (${row.cycleTag}): Est ${formatVnd(row.estCashback)} | Còn cap ${formatVnd(row.remainingCbCap)}`,
      );
    return `🎁 Cashback (${rows.length}):\n${lines.join("\n")}`;
  }

  return `✅ Đã xử lý (${result.intent.intent}).`;
}
