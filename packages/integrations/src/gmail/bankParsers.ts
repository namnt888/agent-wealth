export const SENSITIVE_ALERT_PATTERN =
  /\b(OTP|mã\s*xác\s*thực|ma\s*xac\s*thuc|verification\s*code|CVV|CVC|PIN|mật\s*khẩu|mat\s*khau)\b/i;

export type BankAlertDirection = "expense" | "income";

export interface ParsedBankEmailAlert {
  dropped: boolean;
  reason?: "SENSITIVE_CODE_FILTERED" | "UNRECOGNIZED_FORMAT";
  bank?: "VCB" | "VIB" | "Shinhan" | "VPBank" | "MBB";
  direction?: BankAlertDirection;
  amountVnd?: number;
  merchant?: string;
  occurredAt?: string;
  idempotencyKey: string;
}

function parseVndInteger(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number.parseInt(digits, 10);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function detectBank(
  sender: string,
  subject: string,
  body: string,
): ParsedBankEmailAlert["bank"] | undefined {
  const hay = `${sender} ${subject} ${body}`.toLowerCase();
  if (hay.includes("vietcombank") || hay.includes("vcb")) return "VCB";
  if (hay.includes("vib")) return "VIB";
  if (hay.includes("shinhan")) return "Shinhan";
  if (hay.includes("vpbank")) return "VPBank";
  if (
    hay.includes("mbbank") ||
    hay.includes("mb bank") ||
    hay.includes("mbb")
  ) {
    return "MBB";
  }
  return undefined;
}

function detectDirection(text: string): BankAlertDirection {
  if (
    /(?:\+|nhận\s*tiền|ghi\s*có|hoàn\s*tiền|credit|incoming)/i.test(text) &&
    !/(?:thanh\s*toán|chi\s*tiêu|ghi\s*nợ|mua\s*sắm)/i.test(text)
  ) {
    return "income";
  }
  return "expense";
}

function extractDateIso(text: string): string | undefined {
  const dmy = text.match(/(\d{2})[/-](\d{2})[/-](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  }
  const ymd = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  return ymd ? ymd[0] : undefined;
}

function extractMerchant(text: string): string | undefined {
  const match = text.match(
    /(?:^|\s)(?:tại|tai|at|nội\s*dung|noi\s*dung)\s*[:-]?\s*([A-Za-z0-9\s._&-]{2,48}?)(?=\s+(?:ngày|ngay|on|lúc|luc)\b|[.;,\n]|$)/i,
  );
  const candidate = match?.[1]?.trim();
  return candidate && candidate.length >= 2 ? candidate : undefined;
}

export function parseBankEmailAlert(input: {
  messageId: string;
  sender: string;
  subject: string;
  body: string;
}): ParsedBankEmailAlert {
  const idempotencyKey = `gmail:${input.messageId.trim()}`;
  const combined = `${input.subject}\n${input.body}`.trim();

  if (SENSITIVE_ALERT_PATTERN.test(combined)) {
    return {
      dropped: true,
      reason: "SENSITIVE_CODE_FILTERED",
      idempotencyKey,
    };
  }

  const bank = detectBank(input.sender, input.subject, input.body);
  const amountMatch = combined.match(
    /(?:[+-]\s*)?([\d.,]+)\s*(?:VND|VNĐ|đ|₫)/i,
  );
  const amountVnd = amountMatch?.[1] ? parseVndInteger(amountMatch[1]) : null;

  if (!bank || amountVnd === null) {
    return {
      dropped: true,
      reason: "UNRECOGNIZED_FORMAT",
      idempotencyKey,
    };
  }

  return {
    dropped: false,
    bank,
    direction: detectDirection(combined),
    amountVnd,
    merchant: extractMerchant(combined),
    occurredAt: extractDateIso(combined),
    idempotencyKey,
  };
}
