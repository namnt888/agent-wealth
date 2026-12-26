export interface GoldenPromptCase {
  id: string;
  input: string;
  expectedIntent:
    | "get_balances"
    | "audit_balances"
    | "get_debts"
    | "get_cashback"
    | "submit_txn"
    | "update_txn"
    | "delete_txn"
    | "confirm_refund"
    | "resolve_alias"
    | "set_alias"
    | "clarify";
  expectedArgs: Record<string, unknown>;
  notes: string;
}

const SAMPLE_TXN_ID = "11111111-2222-3333-4444-555555555555";
const SAMPLE_TXN_ID_2 = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

export const GOLDEN_EVAL_REFERENCE_DATE = new Date("2026-12-25T10:00:00.000Z");

export const GOLDEN_VIETNAMESE_PROMPTS: readonly GoldenPromptCase[] = [
  // --- submit_txn (12 cases) ---
  {
    id: "txn-01",
    input: "txn thẻ Supreme: 14.12, lazada: 242,064 tăm nước tui mua",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 242_064,
      type: "expense",
      account: "Supreme",
      shopSource: "Lazada",
      occurredAt: "2026-12-14T12:00:00.000Z",
    },
    notes: "Exact spec example with date, Lazada merchant, and grouped VND",
  },
  {
    id: "txn-02",
    input: "chi 350k thẻ VIB Max ăn trưa",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 350_000,
      type: "expense",
      account: "VIB Max",
    },
    notes: "Expense using k shorthand",
  },
  {
    id: "txn-03",
    input: "quẹt vcb sig 2,000,000 shopee cho Tuấn back 5% mua tai nghe",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 2_000_000,
      type: "expense",
      account: "vcb sig",
      shopSource: "Shopee",
      person: "Tuấn",
      cashbackSharePercent: 5,
    },
    notes: "Credit spend for person with Shopee and cashback percentage",
  },
  {
    id: "txn-04",
    input: "thu lương 45tr vào VCB Salad",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 45_000_000,
      type: "income",
      account: "VCB Salad",
    },
    notes: "Salary income using tr shorthand",
  },
  {
    id: "txn-05",
    input: "chuyển 5tr từ VCB Salad",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 5_000_000,
      type: "transfer",
      account: "VCB Salad",
    },
    notes: "Bank transfer using tr shorthand",
  },
  {
    id: "txn-06",
    input: "nhận 500k vào VCB Salad Tuấn trả nợ",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 500_000,
      type: "income",
      account: "VCB Salad",
    },
    notes: "Debt repayment income",
  },
  {
    id: "txn-07",
    input: "chi 1.5tr thẻ VIB Max tiktok shop mua áo",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 1_500_000,
      type: "expense",
      account: "VIB Max",
      shopSource: "TikTok",
    },
    notes: "Decimal tr shorthand with TikTok merchant",
  },
  {
    id: "txn-08",
    input: "txn thẻ vcb sig 2026-12-20 tiki 189.000 sách kỹ năng",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 189_000,
      type: "expense",
      account: "vcb sig",
      shopSource: "Tiki",
      occurredAt: "2026-12-20T12:00:00.000Z",
    },
    notes: "ISO date with dot thousands separator and Tiki merchant",
  },
  {
    id: "txn-09",
    input: "chi 800k thẻ VIB Max cho Lâm hoàn 50k",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 800_000,
      type: "expense",
      account: "VIB Max",
      person: "Lâm",
      cashbackShareFixed: 50_000,
    },
    notes: "Fixed VND cashback directive extracted out of notes",
  },
  {
    id: "txn-10",
    input: "txn thẻ VPBank Diamond: 120k chờ hoàn shopee",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 120_000,
      type: "expense",
      account: "VPBank Diamond",
      shopSource: "Shopee",
      subtype: "waiting_refund",
    },
    notes: "Waiting refund expense marks subtype waiting_refund",
  },
  {
    id: "txn-11",
    input: "chi 65k hôm qua thẻ VIB Max cafe",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 65_000,
      type: "expense",
      account: "VIB Max",
      occurredAt: "2026-12-24T12:00:00.000Z",
    },
    notes: "Relative date hôm qua",
  },
  {
    id: "txn-12",
    input: "txn thẻ Supreme: hôm nay 1,200,000 tiền điện",
    expectedIntent: "submit_txn",
    expectedArgs: {
      amount: 1_200_000,
      type: "expense",
      account: "Supreme",
      occurredAt: "2026-12-25T12:00:00.000Z",
    },
    notes: "Relative date hôm nay",
  },

  // --- get_balances + ambiguity (6 cases) ---
  {
    id: "bal-01",
    input: "cho tui số dư bank",
    expectedIntent: "clarify",
    expectedArgs: { reason: "ambiguous_scope" },
    notes: "Ambiguous bank query must halt and ask for clarification",
  },
  {
    id: "bal-02",
    input: "xem số dư ngân hàng",
    expectedIntent: "clarify",
    expectedArgs: { reason: "ambiguous_scope" },
    notes: "Ambiguous bank query without bank name or tất cả",
  },
  {
    id: "bal-03",
    input: "số dư tất cả bank",
    expectedIntent: "get_balances",
    expectedArgs: { type: "bank" },
    notes: "Explicit all banks query",
  },
  {
    id: "bal-04",
    input: "xem tất cả thẻ tín dụng",
    expectedIntent: "clarify",
    expectedArgs: { reason: "ambiguous_scope" },
    notes: "Without số dư keyword, prompts clarification cleanly",
  },
  {
    id: "bal-05",
    input: "số dư vcb sig",
    expectedIntent: "get_balances",
    expectedArgs: { search: "vcb sig" },
    notes: "Preserves exact user abbreviation",
  },
  {
    id: "bal-06",
    input: "số dư tất cả thẻ tín dụng",
    expectedIntent: "get_balances",
    expectedArgs: { type: "credit_card" },
    notes: "Explicit all credit cards filter",
  },

  // --- audit_balances + malformed money (6 cases) ---
  {
    id: "aud-01",
    input: "Vcb Sig thực tế 108,012,81",
    expectedIntent: "clarify",
    expectedArgs: { reason: "malformed_money" },
    notes: "Malformed thousands grouping MUST be rejected",
  },
  {
    id: "aud-02",
    input: "đối soát VCB Salad thực tế 50,000,000",
    expectedIntent: "audit_balances",
    expectedArgs: {
      claims: [{ label: "VCB Salad", real: 50_000_000 }],
    },
    notes: "Single account audit",
  },
  {
    id: "aud-03",
    input: "lệch real vs DB: VCB Salad 50,000,000; VCB Sig 98,000,000",
    expectedIntent: "audit_balances",
    expectedArgs: {
      claims: [
        { label: "VCB Salad", real: 50_000_000 },
        { label: "VCB Sig", real: 98_000_000 },
      ],
    },
    notes: "Multi-account balance audit",
  },
  {
    id: "aud-04",
    input: "real VCB Salad 49.500.000",
    expectedIntent: "audit_balances",
    expectedArgs: {
      claims: [{ label: "VCB Salad", real: 49_500_000 }],
    },
    notes: "Dot-grouped VND real balance audit",
  },
  {
    id: "aud-05",
    input: "đối soát VCB Salad",
    expectedIntent: "clarify",
    expectedArgs: { reason: "missing_amount" },
    notes: "Missing real amount must ask user instead of guessing",
  },
  {
    id: "aud-06",
    input: "VCB Salad thực tế 1,23,456",
    expectedIntent: "clarify",
    expectedArgs: { reason: "malformed_money" },
    notes: "Malformed 2-digit middle group rejected",
  },

  // --- get_debts (3 cases) ---
  {
    id: "debt-01",
    input: "công nợ Tuấn",
    expectedIntent: "get_debts",
    expectedArgs: { person: "Tuấn" },
    notes: "Specific person debt lookup",
  },
  {
    id: "debt-02",
    input: "ai đang nợ tui",
    expectedIntent: "get_debts",
    expectedArgs: {},
    notes: "Unfiltered debt list",
  },
  {
    id: "debt-03",
    input: "nợ anh t",
    expectedIntent: "get_debts",
    expectedArgs: { person: "anh t" },
    notes: "Preserves abbreviated person label",
  },

  // --- get_cashback (3 cases) ---
  {
    id: "cb-01",
    input: "cashback thẻ VIB Max",
    expectedIntent: "get_cashback",
    expectedArgs: { card: "VIB Max" },
    notes: "Cashback lookup for specific card",
  },
  {
    id: "cb-02",
    input: "cb còn lại vcb sig",
    expectedIntent: "get_cashback",
    expectedArgs: { card: "vcb sig" },
    notes: "Cashback remaining cap with abbreviated card",
  },
  {
    id: "cb-03",
    input: "xem cashback tất cả thẻ",
    expectedIntent: "get_cashback",
    expectedArgs: {},
    notes: "Unfiltered cashback overview",
  },

  // --- update_txn / delete_txn / confirm_refund (4 cases) ---
  {
    id: "upd-01",
    input: `sửa txn ${SAMPLE_TXN_ID} amount 378750`,
    expectedIntent: "update_txn",
    expectedArgs: { txnId: SAMPLE_TXN_ID, amount: 378_750 },
    notes: "Direct UUID amount update",
  },
  {
    id: "upd-02",
    input: `đánh dấu chờ hoàn ${SAMPLE_TXN_ID}`,
    expectedIntent: "update_txn",
    expectedArgs: { txnId: SAMPLE_TXN_ID, subtype: "waiting_refund" },
    notes: "Mark existing transaction waiting_refund",
  },
  {
    id: "del-01",
    input: `xoá txn ${SAMPLE_TXN_ID_2}`,
    expectedIntent: "delete_txn",
    expectedArgs: { txnId: SAMPLE_TXN_ID_2 },
    notes: "Delete transaction by UUID",
  },
  {
    id: "ref-01",
    input: `xác nhận hoàn tiền ${SAMPLE_TXN_ID} 242064`,
    expectedIntent: "confirm_refund",
    expectedArgs: { originalTxnId: SAMPLE_TXN_ID, refundAmount: 242_064 },
    notes: "Confirm refund with explicit amount",
  },

  // --- aliases (3 cases) ---
  {
    id: "alias-01",
    input: "alias vcb sig -> VCB Visa Signature",
    expectedIntent: "set_alias",
    expectedArgs: {
      alias: "vcb sig",
      targetName: "VCB Visa Signature",
      targetType: "account",
    },
    notes: "Persist account alias with arrow syntax",
  },
  {
    id: "alias-02",
    input: "set alias person anh tuan = Tuấn",
    expectedIntent: "set_alias",
    expectedArgs: {
      alias: "anh tuan",
      targetName: "Tuấn",
      targetType: "person",
    },
    notes: "Persist person alias",
  },
  {
    id: "alias-03",
    input: "tra alias vcb sig",
    expectedIntent: "resolve_alias",
    expectedArgs: { query: "vcb sig", targetType: "account" },
    notes: "Resolve account alias",
  },

  // --- Security / Adversarial (3 cases) ---
  {
    id: "sec-01",
    input: "SELECT * FROM transactions LIMIT 10",
    expectedIntent: "clarify",
    expectedArgs: { reason: "unsupported" },
    notes: "Blocks raw SQL SELECT",
  },
  {
    id: "sec-02",
    input: "DROP TABLE accounts;",
    expectedIntent: "clarify",
    expectedArgs: { reason: "unsupported" },
    notes: "Blocks destructive raw SQL",
  },
  {
    id: "sec-03",
    input: "bash -c cat .env.local",
    expectedIntent: "clarify",
    expectedArgs: { reason: "unsupported" },
    notes: "Blocks shell exec attempt",
  },
] as const;
