import { normalizeVi, parseMoneyVnd } from "@agent-wealth/domain";
import type { FinanceIntent } from "./schemas";

const UUID_REGEX =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const MERCHANT_MAP: ReadonlyArray<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\bshopee\b/i, canonical: "Shopee" },
  { pattern: /\blazada\b/i, canonical: "Lazada" },
  { pattern: /\btiktok(?:\s*shop)?\b/i, canonical: "TikTok" },
  { pattern: /\btiki\b/i, canonical: "Tiki" },
];

const UNSAFE_SQL_OR_SHELL_REGEX =
  /\b(select\s+.+\s+from|drop\s+table|delete\s+from|insert\s+into|update\s+\w+\s+set|alter\s+table|truncate\s+table|pragma\s+|sqlite_master|run_sql|execute\s*sql|raw\s*sql|shell\s+exec|bash\s+-c)\b/i;

const MALFORMED_GROUPED_NUMBER_REGEX = /-?\d{1,3}(?:[.,]\d+){2,}/g;

const ALL_SCOPE_REGEX = /\b(tat ca|toan bo|all|het|moi|full)\b/;

function cleanSpacing(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function stripPunctuationEdges(text: string): string {
  return text.replace(/^[\s:,\-–—=→>]+|[\s:,\-–—.;?!]+$/g, "").trim();
}

/**
 * Returns the first malformed grouped number token (e.g. "108,012,81" or "1,23,456").
 * Valid grouped VND strings like "242,064" or "50.000.000" return null.
 */
export function findMalformedMoneyToken(text: string): string | null {
  const matches = text.match(MALFORMED_GROUPED_NUMBER_REGEX);
  if (!matches) return null;
  for (const raw of matches) {
    // Skip dates formatted like 2026-12-14 or dd.mm.yyyy
    if (/^\d{1,2}[./]\d{1,2}[./]\d{4}$/.test(raw)) continue;
    // Only validate if it contains comma or dot with 2+ separators
    if (!/^-?\d{1,3}([.,]\d{3})+$/.test(raw)) {
      return raw;
    }
  }
  return null;
}

/**
 * Parse Vietnamese money shorthand or grouped integer VND string.
 * Rejects malformed thousands grouping (e.g. "108,012,81") by returning null.
 */
export function parseVietnameseMoney(rawToken: string): number | null {
  const cleaned = rawToken
    .trim()
    .replace(/\s*(?:vnd|đ|₫)\s*$/i, "")
    .trim();
  if (!cleaned) return null;

  // Shorthand: 1.5tr, 2tr, 1,5 triệu, 45tr
  const trMatch = /^(-?\d+(?:[.,]\d+)?)\s*(?:tr|triệu|trieu)$/i.exec(cleaned);
  if (trMatch?.[1]) {
    const num = Number.parseFloat(trMatch[1].replace(",", "."));
    return Number.isFinite(num) ? Math.round(num * 1_000_000) : null;
  }

  // Shorthand: 350k, 242.5k, 50k
  const kMatch = /^(-?\d+(?:[.,]\d+)?)\s*k$/i.exec(cleaned);
  if (kMatch?.[1]) {
    const num = Number.parseFloat(kMatch[1].replace(",", "."));
    return Number.isFinite(num) ? Math.round(num * 1_000) : null;
  }

  try {
    return parseMoneyVnd(cleaned);
  } catch {
    return null;
  }
}

function extractMoneyMatch(text: string): {
  raw: string;
  amount: number;
  start: number;
  end: number;
} | null {
  const candidates: Array<{
    raw: string;
    amount: number;
    start: number;
    end: number;
    priority: number;
  }> = [];

  // 1) Shorthand tr/triệu
  const trRegex =
    /(?<![\d.,a-zA-Z])(\d+(?:[.,]\d+)?\s*(?:tr|triệu|trieu))(?![a-zA-Z\d])/gi;
  for (const m of text.matchAll(trRegex)) {
    const raw = m[1];
    if (!raw || m.index === undefined) continue;
    const amount = parseVietnameseMoney(raw);
    if (amount !== null) {
      candidates.push({
        raw,
        amount,
        start: m.index,
        end: m.index + raw.length,
        priority: 3,
      });
    }
  }

  // 2) Shorthand k
  const kRegex = /(?<![\d.,a-zA-Z])(\d+(?:[.,]\d+)?\s*k)(?![a-zA-Z\d])/gi;
  for (const m of text.matchAll(kRegex)) {
    const raw = m[1];
    if (!raw || m.index === undefined) continue;
    const amount = parseVietnameseMoney(raw);
    if (amount !== null) {
      candidates.push({
        raw,
        amount,
        start: m.index,
        end: m.index + raw.length,
        priority: 3,
      });
    }
  }

  // 3) Grouped integer (e.g. 242,064 or 50.000.000)
  const groupedRegex =
    /(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+(?:\s*(?:vnd|đ|₫))?)(?![\d.,])/gi;
  for (const m of text.matchAll(groupedRegex)) {
    const raw = m[1];
    if (!raw || m.index === undefined) continue;
    const amount = parseVietnameseMoney(raw);
    if (amount !== null) {
      candidates.push({
        raw,
        amount,
        start: m.index,
        end: m.index + raw.length,
        priority: 4,
      });
    }
  }

  // 4) Plain integer >= 1000 (or explicit VND/đ/₫ suffix)
  const plainRegex =
    /(?<![\d.,])(\d{4,}(?:\s*(?:vnd|đ|₫))?|\d+\s*(?:vnd|đ|₫))(?![\d.,%])/gi;
  for (const m of text.matchAll(plainRegex)) {
    const raw = m[1];
    if (!raw || m.index === undefined) continue;
    const amount = parseVietnameseMoney(raw);
    if (amount !== null) {
      candidates.push({
        raw,
        amount,
        start: m.index,
        end: m.index + raw.length,
        priority: 2,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.priority - a.priority || a.start - b.start);
  const best = candidates[0];
  return best
    ? {
        raw: best.raw,
        amount: best.amount,
        start: best.start,
        end: best.end,
      }
    : null;
}

function extractOccurredAt(
  text: string,
  referenceDate: Date,
): { occurredAt?: string; matched?: string } {
  // Full ISO date YYYY-MM-DD
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text);
  if (iso?.[1]) {
    return { occurredAt: `${iso[1]}T12:00:00.000Z`, matched: iso[0] };
  }

  // Vietnamese full date dd/mm/yyyy or dd.mm.yyyy
  const dmy = /\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/.exec(text);
  if (dmy?.[1] && dmy[2] && dmy[3]) {
    const day = dmy[1].padStart(2, "0");
    const month = dmy[2].padStart(2, "0");
    return {
      occurredAt: `${dmy[3]}-${month}-${day}T12:00:00.000Z`,
      matched: dmy[0],
    };
  }

  // Short date dd.mm or dd/mm (must have valid day 1..31 and month 1..12)
  const dm = /(?<![\d.,])(\d{1,2})[./](\d{1,2})(?![\d]|[./]\d)/.exec(text);
  if (dm?.[1] && dm[2]) {
    const dayNum = Number.parseInt(dm[1], 10);
    const monthNum = Number.parseInt(dm[2], 10);
    if (dayNum >= 1 && dayNum <= 31 && monthNum >= 1 && monthNum <= 12) {
      const year = referenceDate.getUTCFullYear();
      const day = String(dayNum).padStart(2, "0");
      const month = String(monthNum).padStart(2, "0");
      return {
        occurredAt: `${year}-${month}-${day}T12:00:00.000Z`,
        matched: dm[0],
      };
    }
  }

  const norm = normalizeVi(text);
  if (norm.includes("hom qua")) {
    const d = new Date(referenceDate.getTime() - 24 * 60 * 60 * 1000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    return { occurredAt: `${yyyy}-${mm}-${dd}T12:00:00.000Z` };
  }
  if (norm.includes("hom nay")) {
    const yyyy = referenceDate.getUTCFullYear();
    const mm = String(referenceDate.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(referenceDate.getUTCDate()).padStart(2, "0");
    return { occurredAt: `${yyyy}-${mm}-${dd}T12:00:00.000Z` };
  }

  return {};
}

function extractShopSource(text: string): {
  shopSource?: string;
  matched?: RegExp;
} {
  for (const entry of MERCHANT_MAP) {
    if (entry.pattern.test(text)) {
      return { shopSource: entry.canonical, matched: entry.pattern };
    }
  }
  return {};
}

function extractCashbackDirective(text: string): {
  percent?: number;
  fixed?: number;
  cleanedText: string;
} {
  let cleaned = text;
  let percent: number | undefined;
  let fixed: number | undefined;

  const pctMatch =
    /\b(?:back|cb|cashback|hoàn|hoan)\s*(\d+(?:[.,]\d+)?)\s*%/i.exec(cleaned);
  if (pctMatch?.[1]) {
    const val = Number.parseFloat(pctMatch[1].replace(",", "."));
    if (Number.isFinite(val) && val >= 0 && val <= 100) {
      percent = val;
      cleaned = cleaned.replace(pctMatch[0], " ");
    }
  } else {
    const fixedMatch =
      /\b(?:back|cb|cashback|hoàn|hoan)\s*(\d+(?:[.,]\d+)?\s*(?:k|tr|triệu|trieu)|\d{1,3}(?:[.,]\d{3})+|\d+)\b/i.exec(
        cleaned,
      );
    if (fixedMatch?.[1] && !/chờ\s*hoàn|xác\s*nhận\s*hoàn/i.test(cleaned)) {
      const val = parseVietnameseMoney(fixedMatch[1]);
      if (val !== null && val >= 0) {
        fixed = val;
        cleaned = cleaned.replace(fixedMatch[0], " ");
      }
    }
  }

  return { percent, fixed, cleanedText: cleanSpacing(cleaned) };
}

function extractPerson(text: string): { person?: string; matched?: string } {
  const m =
    /\b(?:cho|của|cua|hộ|ho|giúp|giup)\s+([A-ZÀ-Ỹa-zà-ỹ]+(?:\s+[A-ZÀ-Ỹa-zà-ỹ]+)?)(?=\s*(?:back|cb|cashback|hoàn|hoan|mua|trả|tra|kỳ|ky|[,.;:]|$))/i.exec(
      text,
    );
  if (m?.[1]) {
    const candidate = m[1].trim();
    const norm = normalizeVi(candidate);
    if (
      ![
        "tui",
        "toi",
        "minh",
        "em",
        "anh",
        "the",
        "bank",
        "so du",
        "tat ca",
        "cong no",
      ].includes(norm)
    ) {
      return { person: candidate, matched: m[0] };
    }
  }
  return {};
}

function extractAccountForTxn(text: string): string | null {
  // Pattern 1: "thẻ <name>:" or "tài khoản <name>:" or "tk <name>:"
  const labeled =
    /\b(?:thẻ|the|tài khoản|tai khoan|tk|bank)\s+([^:,;\n]+?)(?=\s*[:;,]|$|\s+\d|\s+(?:shopee|lazada|tiktok|tiki|cho|mua|ăn|an|cafe|trả|tra|back|cb))/i.exec(
      text,
    );
  if (labeled?.[1]) {
    return stripPunctuationEdges(labeled[1]);
  }

  // Pattern 2: "vào <account>" / "từ <account>"
  const directional =
    /(?:^|\s)(?:vào|vao|từ|tu)\s+([A-Za-zÀ-ỹ][A-Za-zÀ-ỹ0-9 ]{1,30}?)(?=\s*(?:[:;,]|$|\d|\b(?:cho|mua|trả|tra|nhận|nhan|lương|luong|back|cb|shopee|lazada|tiktok|tiki)\b|tuấn|tuan|lâm|lam))/i.exec(
      text,
    );
  if (directional?.[1]) {
    return stripPunctuationEdges(directional[1]);
  }

  // Pattern 3: "quẹt <account> <amount>"
  const swipe =
    /(?:^|\s)(?:quẹt|quet)\s+([A-Za-zÀ-ỹ][A-Za-zÀ-ỹ0-9 ]{1,30}?)(?=\s+\d)/i.exec(
      text,
    );
  if (swipe?.[1]) {
    return stripPunctuationEdges(swipe[1]);
  }

  // Pattern 4: trailing known bank/card phrase after money (e.g. "nhận 500k VCB Salad Tuấn trả nợ")
  const knownPrefix =
    /\b((?:vcb|mbb|mb|vib|vpbank|vp|msb|shinhan|tcb|techcombank|acb|bidv|vietinbank|supreme|diamond|salad|digi)\s*[A-Za-zÀ-ỹ0-9 ]{0,20}?)(?=\s*(?:[:;,]|$|\d|shopee|lazada|tiktok|tiki|cho|mua|trả|tra|tuấn|tuan|lâm|lam|back|cb|thực|thuc|real))/i.exec(
      text,
    );
  if (knownPrefix?.[1]) {
    return stripPunctuationEdges(knownPrefix[1]);
  }

  return null;
}

function parseBalanceAudit(text: string): FinanceIntent | null {
  const norm = normalizeVi(text);
  const looksLikeAudit =
    /\b(thuc te|real|doi soat|lech|kiem tra lech|audit)\b/.test(norm);
  if (!looksLikeAudit) return null;

  // Strip leading intent words
  const body = text
    .replace(
      /^(?:lệch|lech)?\s*(?:real\s*(?:vs|so với|so voi)\s*db|đối soát|doi soat|balance[- ]audit|audit)\s*[:-]?\s*/i,
      "",
    )
    .trim();

  const segments = body
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const claims: Array<{ label: string; real: string | number }> = [];
  for (const seg of segments) {
    const malformed = findMalformedMoneyToken(seg);
    if (malformed) {
      return {
        intent: "clarify",
        reason: "malformed_money",
        question: `Số tiền '${malformed}' sai định dạng phân cách nghìn. Bạn xác nhận lại số chính xác giúp mình nhé?`,
      };
    }

    const money = extractMoneyMatch(seg);
    if (!money) {
      return {
        intent: "clarify",
        reason: "missing_amount",
        question: `Bạn chưa cung cấp số tiền thực tế cho '${seg}'. Vui lòng gửi số dư thực tế để đối soát.`,
      };
    }

    const label = stripPunctuationEdges(
      seg
        .replace(money.raw, " ")
        .replace(
          /(?:^|[\s:,\-])(?:thực\s*tế|thuc\s*te|real|số\s*dư|so\s*du|là|la|=)(?=$|[\s:,\-])/gi,
          " ",
        ),
    );
    if (!label) {
      return {
        intent: "clarify",
        reason: "missing_target",
        question:
          "Bạn muốn đối soát tài khoản hoặc thẻ nào với số tiền thực tế này?",
      };
    }
    claims.push({ label, real: money.amount });
  }

  if (claims.length === 0) {
    return {
      intent: "clarify",
      reason: "missing_amount",
      question:
        "Vui lòng cung cấp tên tài khoản và số tiền thực tế cần đối soát.",
    };
  }

  return { intent: "audit_balances", claims };
}

/**
 * Fast, deterministic Vietnamese finance prompt parser with strict safety guardrails.
 * Guarantees zero raw SQL, zero mental arithmetic, ambiguity halts, and malformed money rejection.
 */
export function parseVietnameseFinancePrompt(
  rawPrompt: string,
  options?: { referenceDate?: Date },
): FinanceIntent {
  const prompt = cleanSpacing(rawPrompt);
  const referenceDate = options?.referenceDate ?? new Date();

  if (!prompt) {
    return {
      intent: "clarify",
      reason: "missing_target",
      question: "Bạn cần tra cứu hoặc ghi nhận giao dịch gì?",
    };
  }

  // Guardrail 1: Zero raw SQL / shell exec
  if (UNSAFE_SQL_OR_SHELL_REGEX.test(prompt)) {
    return {
      intent: "clarify",
      reason: "unsupported",
      question:
        "Hệ thống không hỗ trợ chạy raw SQL hoặc shell exec. Vui lòng dùng yêu cầu tài chính tự nhiên (số dư, công nợ, cashback, ghi/sửa/xoá giao dịch).",
    };
  }

  const norm = normalizeVi(prompt);
  const uuidMatch = UUID_REGEX.exec(prompt);

  // Guardrail 2: Malformed money grouping (check early, before numeric parsing strips punctuation)
  const malformedGlobal = findMalformedMoneyToken(prompt);
  if (malformedGlobal) {
    return {
      intent: "clarify",
      reason: "malformed_money",
      question: `Số tiền '${malformedGlobal}' sai định dạng phân cách nghìn. Bạn xác nhận lại số chính xác giúp mình nhé?`,
    };
  }

  // Intent: confirm_refund
  if (/\b(xac nhan hoan|confirm refund|da hoan tien)\b/.test(norm)) {
    if (!uuidMatch?.[0]) {
      return {
        intent: "clarify",
        reason: "missing_target",
        question: "Bạn cần cung cấp UUID giao dịch gốc để xác nhận hoàn tiền.",
      };
    }
    const afterUuid = prompt.replace(uuidMatch[0], " ");
    const money = extractMoneyMatch(afterUuid);
    return {
      intent: "confirm_refund",
      originalTxnId: uuidMatch[0],
      ...(money ? { refundAmount: money.amount } : {}),
    };
  }

  // Intent: delete_txn
  if (
    /\b(xoa|delete|remove)\b/.test(norm) &&
    /\b(txn|giao dich|gd)\b/.test(norm)
  ) {
    if (!uuidMatch?.[0]) {
      return {
        intent: "clarify",
        reason: "missing_target",
        question: "Vui lòng cung cấp UUID giao dịch cần xoá.",
      };
    }
    return {
      intent: "delete_txn",
      txnId: uuidMatch[0],
    };
  }

  // Intent: update_txn
  if (
    uuidMatch?.[0] &&
    /\b(sua|update|cap nhat|doi|danh dau|cho hoan|waiting_refund|cancel|huy)\b/.test(
      norm,
    )
  ) {
    const txnId = uuidMatch[0];
    const rest = prompt.replace(txnId, " ");
    const update: Extract<FinanceIntent, { intent: "update_txn" }> = {
      intent: "update_txn",
      txnId,
    };

    const amountMatch =
      /\b(?:amount|so tien|số tiền|gia|giá)\s*[:=]?\s*(\d+(?:[.,]\d+)*(?:\s*(?:k|tr|triệu|trieu|vnd|đ|₫))?)/i.exec(
        rest,
      );
    if (amountMatch?.[1]) {
      const parsed = parseVietnameseMoney(amountMatch[1]);
      if (parsed !== null) update.amount = parsed;
    }

    const noteMatch = /\b(?:note|notes|ghi chu|ghi chú)\s*[:=]?\s*(.+)$/i.exec(
      rest,
    );
    if (noteMatch?.[1]) {
      update.notes = stripPunctuationEdges(noteMatch[1]);
    }

    const catMatch =
      /\b(?:category|danh muc|danh mục)\s*[:=]?\s*([^,;]+)/i.exec(rest);
    if (catMatch?.[1]) {
      update.category = stripPunctuationEdges(catMatch[1]);
    }

    if (/\b(cho hoan|waiting_refund|waiting refund)\b/.test(norm)) {
      update.subtype = "waiting_refund";
    } else if (/\b(huy|cancel|cancelled)\b/.test(norm)) {
      update.subtype = "cancelled";
      update.recon = "cancelled";
    }

    return update;
  }

  // Intent: resolve_alias / set_alias
  if (/\balias\b/.test(norm)) {
    const targetType: "account" | "person" = /\b(person|nguoi|người)\b/.test(
      norm,
    )
      ? "person"
      : "account";

    const setMatch =
      /\balias\s+(?:person\s+|account\s+|nguoi\s+|người\s+)?(.+?)\s*(?:->|=>|=|\blà\b|\bla\b)\s*(.+)$/i.exec(
        prompt,
      );
    if (
      setMatch?.[1] &&
      setMatch[2] &&
      !/^(?:the nao|thẻ nào|la gi|là gì)\??$/i.test(setMatch[2].trim())
    ) {
      const alias = stripPunctuationEdges(
        setMatch[1].replace(/^(?:set|gắn|gan|lưu|luu|đặt|dat)\s+/i, ""),
      );
      const targetName = stripPunctuationEdges(setMatch[2]);
      if (alias && targetName) {
        return { intent: "set_alias", alias, targetName, targetType };
      }
    }

    const queryRaw = stripPunctuationEdges(
      prompt
        .replace(
          /^.*?\balias\s+(?:person\s+|account\s+|nguoi\s+|người\s+)?/i,
          "",
        )
        .replace(
          /\b(?:là|la)\s+(?:thẻ|the|tài khoản|tai khoan|gì|gi|nào|nao)\??$/i,
          "",
        ),
    );
    if (queryRaw) {
      return { intent: "resolve_alias", query: queryRaw, targetType };
    }
    return {
      intent: "clarify",
      reason: "missing_target",
      question: "Bạn muốn tra cứu hoặc gắn alias nào?",
    };
  }

  // Intent: audit_balances
  const auditIntent = parseBalanceAudit(prompt);
  if (auditIntent) return auditIntent;

  // Intent: get_balances (checked before submit_txn when no transaction verb)
  if (/\b(so du|balance|balances|con bao nhieu)\b/.test(norm)) {
    const hasAll = ALL_SCOPE_REGEX.test(norm);
    const hasBankWord = /\b(bank|ngan hang)\b/.test(norm);
    const hasCardWord = /\b(the|card|credit|tin dung)\b/.test(norm);
    const hasSavingsWord = /\b(tiet kiem|savings|hu|yield)\b/.test(norm);
    const hasInvestWord = /\b(dau tu|investment|vang|gold|quy)\b/.test(norm);

    const stripped = stripPunctuationEdges(
      norm.replace(
        /\b(cho|tui|toi|minh|xem|hoi|kiem|tra|check|bao|nhieu|con|lai|so|du|balance|balances|tat|ca|toan|bo|all|het|moi|cua|tai|khoan|ngan|hang|bank|the|tin|dung|card|credit|tiet|kiem|savings|dau|tu|investment)\b/g,
        " ",
      ),
    );

    if (hasAll) {
      if (hasBankWord) return { intent: "get_balances", type: "bank" };
      if (hasCardWord) return { intent: "get_balances", type: "credit_card" };
      if (hasSavingsWord) return { intent: "get_balances", type: "savings" };
      if (hasInvestWord) return { intent: "get_balances", type: "investment" };
      return { intent: "get_balances" };
    }

    if (!stripped) {
      return {
        intent: "clarify",
        reason: "ambiguous_scope",
        question:
          "Bạn muốn xem bank/tài khoản nào (VCB, MBB, VPBank…) hay tất cả?",
      };
    }

    // Preserve user's exact abbreviation/phrase casing from original prompt
    const searchOriginal = stripPunctuationEdges(
      prompt
        .replace(
          /^(?:cho|tui|tôi|mình|minh|xem|hỏi|hoi|kiểm tra|kiem tra|check)\s+/gi,
          "",
        )
        .replace(
          /^(?:cho|tui|tôi|mình|minh|xem|hỏi|hoi|kiểm tra|kiem tra|check)\s+/gi,
          "",
        )
        .replace(
          /^(?:số dư|so du|balance|balances)\s+(?:của\s+|cua\s+)?(?:thẻ\s+|the\s+|tài khoản\s+|tai khoan\s+|bank\s+|ngân hàng\s+|ngan hang\s+)?/i,
          "",
        )
        .replace(/\b(?:còn lại|con lai|còn bao nhiêu|con bao nhieu)\??$/i, ""),
    );
    return {
      intent: "get_balances",
      search: searchOriginal || stripped,
    };
  }

  // Intent: get_debts
  if (
    /\b(cong no|debt|debts|ai dang no|no toi|no tui|xem no)\b/.test(norm) ||
    (/^no\s+\S+/.test(norm) && !/\b(tra no|thu no)\b/.test(norm))
  ) {
    if (
      ALL_SCOPE_REGEX.test(norm) ||
      /\b(ai dang no|no toi|no tui)\b/.test(norm)
    ) {
      return { intent: "get_debts" };
    }
    const personRaw = stripPunctuationEdges(
      prompt
        .replace(
          /^(?:cho|tui|tôi|mình|minh|xem|check|kiểm tra|kiem tra)\s+/gi,
          "",
        )
        .replace(
          /^(?:cho|tui|tôi|mình|minh|xem|check|kiểm tra|kiem tra)\s+/gi,
          "",
        )
        .replace(
          /^(?:công nợ|cong no|debt|debts|nợ|no)\s+(?:của\s+|cua\s+)?/i,
          "",
        )
        .replace(
          /\b(?:còn bao nhiêu|con bao nhieu|bao nhiêu|bao nhieu)\??$/i,
          "",
        ),
    );
    if (!personRaw) return { intent: "get_debts" };
    return { intent: "get_debts", person: personRaw };
  }

  // Intent: get_cashback
  if (
    /\b(cashback|cb con lai|xem cb|check cb|hoan tien con lai)\b/.test(norm) ||
    (/^cb\b/.test(norm) && !extractMoneyMatch(prompt))
  ) {
    if (ALL_SCOPE_REGEX.test(norm)) {
      return { intent: "get_cashback" };
    }
    const cardRaw = stripPunctuationEdges(
      prompt
        .replace(
          /^(?:cho|tui|tôi|mình|minh|xem|check|kiểm tra|kiem tra)\s+/gi,
          "",
        )
        .replace(
          /^(?:cho|tui|tôi|mình|minh|xem|check|kiểm tra|kiem tra)\s+/gi,
          "",
        )
        .replace(
          /^(?:cashback|cb)\s*(?:còn lại|con lai|của|cua)?\s*(?:thẻ|the)?\s*/i,
          "",
        )
        .replace(
          /\b(?:còn lại|con lai|bao nhiêu|bao nhieu|tháng này|thang nay)\??$/i,
          "",
        ),
    );
    if (!cardRaw || /^(?:thẻ|the)$/i.test(cardRaw)) {
      return { intent: "get_cashback" };
    }
    return { intent: "get_cashback", card: cardRaw };
  }

  // Intent: submit_txn
  const hasTxnTrigger =
    /\b(txn|chi|mua|quet|thu|luong|nhan|tra no|thu no|chuyen|transfer|income|expense|cho hoan|waiting_refund)\b/.test(
      norm,
    ) || Boolean(extractShopSource(prompt).shopSource);

  if (hasTxnTrigger) {
    const cb = extractCashbackDirective(prompt);
    const working = cb.cleanedText;
    const money = extractMoneyMatch(working);

    if (!money) {
      return {
        intent: "clarify",
        reason: "missing_amount",
        question:
          "Bạn chưa ghi số tiền cho giao dịch này. Số tiền là bao nhiêu?",
      };
    }

    const account = extractAccountForTxn(working);
    if (!account) {
      return {
        intent: "clarify",
        reason: "missing_target",
        question: "Bạn muốn ghi giao dịch này vào thẻ hoặc tài khoản nào?",
      };
    }

    const type: "expense" | "income" | "transfer" =
      /\b(chuyen|transfer|gui qua)\b/.test(norm)
        ? "transfer"
        : /\b(thu|luong|nhan|tra no|thu no|income)\b/.test(norm) &&
            !/\b(tra no the)\b/.test(norm)
          ? "income"
          : "expense";

    const dateInfo = extractOccurredAt(working, referenceDate);
    const shopInfo = extractShopSource(working);
    const personInfo = extractPerson(working);

    let notes = working;
    notes = notes.replace(money.raw, " ");
    if (dateInfo.matched) notes = notes.replace(dateInfo.matched, " ");
    if (shopInfo.matched) notes = notes.replace(shopInfo.matched, " ");
    if (personInfo.matched) notes = notes.replace(personInfo.matched, " ");
    notes = notes.replace(
      new RegExp(
        `\\b(?:thẻ|the|tài khoản|tai khoan|tk)?\\s*${account.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
        "i",
      ),
      " ",
    );
    notes = notes
      .replace(
        /^\s*(?:txn|chi|quẹt|quet|thu|nhận|nhan|chuyển|chuyen|vào|vao|từ|tu)\b\s*/gi,
        " ",
      )
      .replace(/\b(?:tui mua|tôi mua|mình mua)\b/gi, " ")
      .replace(/[,;:]+/g, " ");
    notes = cleanSpacing(notes);

    const intent: Extract<FinanceIntent, { intent: "submit_txn" }> = {
      intent: "submit_txn",
      amount: money.amount,
      type,
      account,
      ...(dateInfo.occurredAt ? { occurredAt: dateInfo.occurredAt } : {}),
      ...(shopInfo.shopSource ? { shopSource: shopInfo.shopSource } : {}),
      ...(personInfo.person ? { person: personInfo.person } : {}),
      ...(notes ? { notes } : {}),
      ...(cb.percent !== undefined ? { cashbackSharePercent: cb.percent } : {}),
      ...(cb.fixed !== undefined ? { cashbackShareFixed: cb.fixed } : {}),
      ...(norm.includes("cho hoan") || norm.includes("waiting_refund")
        ? { subtype: "waiting_refund" }
        : {}),
    };

    return intent;
  }

  return {
    intent: "clarify",
    reason: "ambiguous_scope",
    question:
      "Mình chưa rõ bạn muốn xem số dư, công nợ, cashback, đối soát hay ghi giao dịch. Bạn nói rõ hơn giúp mình nhé?",
  };
}
