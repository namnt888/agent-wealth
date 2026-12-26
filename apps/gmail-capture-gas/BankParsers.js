/**
 * Deterministic bank email alert parser with strict OTP/CVV/PIN drop guard.
 * Mirror logic is unit-tested in packages/integrations/src/gmail/bankParsers.ts.
 */
var SENSITIVE_ALERT_PATTERN =
  /\b(OTP|mã\s*xác\s*thực|ma\s*xac\s*thuc|verification\s*code|CVV|CVC|PIN|mật\s*khẩu|mat\s*khau)\b/i;

function parseVndInteger_(raw) {
  var digits = String(raw || "").replace(/[^\d]/g, "");
  if (!digits) return null;
  var value = Number.parseInt(digits, 10);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function detectBank_(sender, subject, body) {
  var hay = (sender + " " + subject + " " + body).toLowerCase();
  if (hay.indexOf("vietcombank") !== -1 || hay.indexOf("vcb") !== -1) return "VCB";
  if (hay.indexOf("vib") !== -1) return "VIB";
  if (hay.indexOf("shinhan") !== -1) return "Shinhan";
  if (hay.indexOf("vpbank") !== -1) return "VPBank";
  if (hay.indexOf("mbbank") !== -1 || hay.indexOf("mb bank") !== -1 || hay.indexOf("mbb") !== -1) return "MBB";
  return null;
}

function parseBankEmailAlert_(input) {
  var idempotencyKey = "gmail:" + String(input.messageId || "").trim();
  var combined = String(input.subject || "") + "\n" + String(input.body || "");

  if (SENSITIVE_ALERT_PATTERN.test(combined)) {
    return { dropped: true, reason: "SENSITIVE_CODE_FILTERED", idempotencyKey: idempotencyKey };
  }

  var bank = detectBank_(input.sender || "", input.subject || "", input.body || "");
  var amountMatch = combined.match(/(?:[+-]\s*)?([\d.,]+)\s*(?:VND|VNĐ|đ|₫)/i);
  var amountVnd = amountMatch && amountMatch[1] ? parseVndInteger_(amountMatch[1]) : null;
  if (!bank || amountVnd === null) {
    return { dropped: true, reason: "UNRECOGNIZED_FORMAT", idempotencyKey: idempotencyKey };
  }

  var isIncome =
    /(?:\+|nhận\s*tiền|ghi\s*có|hoàn\s*tiền|credit|incoming)/i.test(combined) &&
    !/(?:thanh\s*toán|chi\s*tiêu|ghi\s*nợ|mua\s*sắm)/i.test(combined);
  var merchantMatch = combined.match(/(?:^|\s)(?:tại|tai|at|nội\s*dung|noi\s*dung)\s*[:-]?\s*([A-Za-z0-9\s._&-]{2,48}?)(?=\s+(?:ngày|ngay|on|lúc|luc)\b|[.;,\n]|$)/i);
  var dmy = combined.match(/(\d{2})[/-](\d{2})[/-](\d{4})/);
  var ymd = combined.match(/(\d{4})-(\d{2})-(\d{2})/);
  var occurredAt = dmy ? dmy[3] + "-" + dmy[2] + "-" + dmy[1] : ymd ? ymd[0] : null;

  return {
    dropped: false,
    bank: bank,
    direction: isIncome ? "income" : "expense",
    amountVnd: amountVnd,
    merchant: merchantMatch && merchantMatch[1] ? merchantMatch[1].trim() : "",
    occurredAt: occurredAt,
    idempotencyKey: idempotencyKey,
  };
}
