-- ============================================================================
-- agent-wealth: SQLite / libSQL Core Schema (001_schema.sql)
-- 1:1 Parity with legacy D1 schema + agent_memories / agent_episodes
-- ZERO Postgres syntax allowed.
-- ============================================================================

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  initial_balance REAL DEFAULT 0,
  cashback_policy TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  parent_id TEXT,
  credit_limit REAL DEFAULT 0,
  status TEXT DEFAULT 'active',
  image_url TEXT,
  cashback_type TEXT DEFAULT 'standard',
  billing_day INTEGER,
  payment_due_day INTEGER,
  receiver_name TEXT,
  account_number TEXT,
  bank_receive TEXT,
  bank_number TEXT,
  is_salary_account INTEGER DEFAULT 0,
  last_salary_amount REAL DEFAULT 0,
  initial_quantity REAL,
  initial_unit TEXT,
  sheet_full_img TEXT,
  is_mom_salary_account INTEGER DEFAULT 0,
  annual_fee REAL DEFAULT 0,
  interest_config TEXT,
  fx_fee_rate REAL,
  fx_fee_on_refund INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS account_relationships (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  related_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL,
  label TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(account_id, related_account_id, relation_type)
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  code TEXT,
  name TEXT NOT NULL,
  type TEXT,
  parent_id TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  image_url TEXT,
  mcc TEXT
);

INSERT INTO categories (id, code, name, type, is_active)
VALUES ('b1000000-0000-4000-8000-000000000001', 'balance_adjustment', 'Balance Adjustment', 'system', 1)
ON CONFLICT(id) DO NOTHING;

CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  image_url TEXT
);

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  label TEXT,
  image_url TEXT,
  sheet_url TEXT,
  has_electricity INTEGER DEFAULT 0,
  has_water INTEGER DEFAULT 0,
  repay_account_id TEXT,
  is_favorite INTEGER DEFAULT 0,
  sheet_show_bank_account INTEGER DEFAULT 0,
  sheet_show_qr_image INTEGER DEFAULT 0,
  sheet_mode TEXT DEFAULT 'cycle',
  sheet_year_url TEXT,
  disable_installment_gen INTEGER DEFAULT 0,
  sheet_receipt_info TEXT,
  balance_tolerance REAL
);

CREATE TABLE IF NOT EXISTS cashback_rules (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  category_id TEXT,
  rate REAL DEFAULT 0,
  fixed_amount REAL DEFAULT 0,
  max_budget REAL,
  created_at TEXT DEFAULT (datetime('now')),
  is_excluded INTEGER DEFAULT 0,
  merchant_match TEXT,
  min_cycle_spend REAL DEFAULT 0,
  exclude_mcc TEXT,
  sub_caps TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS cashback_cycles (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  cycle_tag TEXT NOT NULL,
  spent_amount REAL DEFAULT 0,
  virtual_profit REAL DEFAULT 0,
  real_awarded REAL DEFAULT 0,
  status TEXT DEFAULT 'open',
  cb_min_spend REAL DEFAULT 0,
  cb_max_budget REAL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  amount REAL NOT NULL,
  type TEXT NOT NULL,
  account_id TEXT,
  category_id TEXT,
  person_id TEXT,
  occurred_at TEXT DEFAULT (datetime('now')),
  notes TEXT,
  raw_input TEXT,
  status TEXT DEFAULT 'posted',
  created_at TEXT DEFAULT (datetime('now')),
  persisted_cycle_tag TEXT,
  cashback_share_percent REAL DEFAULT 0,
  cashback_share_fixed REAL DEFAULT 0,
  shop_id TEXT,
  shop_source TEXT,
  subtype TEXT,
  debt_cycle_tag TEXT,
  from_account_id TEXT,
  final_price REAL,
  recon TEXT,
  recon_status TEXT DEFAULT 'unreconciled',
  reconciled_at TEXT,
  reconciled_by TEXT,
  recon_checkpoint_id TEXT,
  not_calculate_balance INTEGER DEFAULT 0,
  is_sync_sheet INTEGER DEFAULT 1,
  cancelled_at TEXT,
  idempotency_key TEXT UNIQUE,
  settlement_stage TEXT NOT NULL DEFAULT 'none' CHECK (settlement_stage IN ('none', 'disbursed_pending_paid', 'confirmed_paid')),
  confirmed_paid_at TEXT,
  settlement_ref TEXT
);

CREATE TABLE IF NOT EXISTS reconciliation_checkpoints (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  cluster_key TEXT,
  checkpoint_at TEXT NOT NULL,
  anchor_txn_id TEXT,
  verified_available_balance REAL,
  verified_utilized_debt REAL,
  verified_own_balance REAL,
  reconciled_by TEXT NOT NULL,
  is_locked INTEGER DEFAULT 1,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cashback_entries (
  id TEXT PRIMARY KEY,
  transaction_id TEXT,
  account_id TEXT,
  amount REAL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  mode TEXT NOT NULL DEFAULT 'unknown'
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT,
  price_per_cycle REAL DEFAULT 0,
  total_slots INTEGER DEFAULT 1,
  is_active INTEGER DEFAULT 1,
  account_id TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  service_id TEXT,
  person_id TEXT,
  account_id TEXT,
  slot_number INTEGER DEFAULT 1,
  next_due TEXT,
  prepaid_until TEXT,
  is_active INTEGER DEFAULT 1,
  last_synced_at TEXT,
  is_synced INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  name TEXT,
  source_account_id TEXT,
  month_year TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS batch_items (
  id TEXT PRIMARY KEY,
  batch_id TEXT,
  target_account_id TEXT,
  cleared_account_id TEXT,
  phase_name TEXT,
  receiver_name TEXT,
  bank_code TEXT,
  bank_number TEXT,
  amount REAL DEFAULT 0,
  status TEXT DEFAULT 'pending',
  note TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bank_mappings (
  bank_code TEXT PRIMARY KEY,
  short_name TEXT,
  mbb_name TEXT,
  vib_name TEXT,
  aliases TEXT DEFAULT '[]',
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS batch_export_profiles (
  bank_type TEXT PRIMARY KEY,
  template_path TEXT NOT NULL,
  template_sha256 TEXT NOT NULL,
  profile_version INTEGER NOT NULL DEFAULT 1,
  target_sheet_xml TEXT NOT NULL,
  header_row INTEGER NOT NULL,
  start_row INTEGER NOT NULL,
  bank_name_field TEXT NOT NULL,
  columns_json TEXT NOT NULL,
  note_template TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS batch_export_bank_mappings (
  export_bank_type TEXT NOT NULL,
  bank_code TEXT NOT NULL,
  display_name TEXT NOT NULL,
  bank_id INTEGER,
  updated_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (export_bank_type, bank_code)
);

CREATE TABLE IF NOT EXISTS batch_export_sheet_profiles (
  bank_type TEXT PRIMARY KEY,
  sheet_name TEXT NOT NULL,
  data_start_row INTEGER NOT NULL,
  columns_json TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deploy_configs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  person_id TEXT,
  sheet_url TEXT,
  spreadsheet_url TEXT,
  config_json TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS telegram_sessions (
  chat_id TEXT PRIMARY KEY,
  history TEXT DEFAULT '[]',
  pending_action TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS card_autopay_cycles (
  id TEXT PRIMARY KEY,
  cycle_month TEXT NOT NULL,
  cluster_key TEXT NOT NULL,
  cluster_name TEXT NOT NULL,
  source_bank_id TEXT,
  payment_due_day INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'missing_batch',
  total_amount REAL DEFAULT 0,
  funded_confirmed_at TEXT,
  completed_at TEXT,
  last_notified_stage TEXT,
  export_bank TEXT,
  archived_at TEXT,
  archive_note TEXT,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(cycle_month, cluster_key)
);

CREATE TABLE IF NOT EXISTS card_autopay_items (
  id TEXT PRIMARY KEY,
  cycle_id TEXT NOT NULL,
  card_account_id TEXT NOT NULL,
  statement_amount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  bank_out_txn_id TEXT,
  card_in_txn_id TEXT,
  settlement_source TEXT,
  settled_amount REAL,
  settled_at TEXT,
  settlement_note TEXT,
  reference_txn_id TEXT,
  archived_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(cycle_id, card_account_id)
);

CREATE TABLE IF NOT EXISTS agent_aliases (
  alias TEXT PRIMARY KEY,
  target_type TEXT NOT NULL DEFAULT 'account',
  target_name TEXT NOT NULL,
  notes TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS agent_memories (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL DEFAULT 'global',
  key TEXT NOT NULL,
  content TEXT NOT NULL,
  confidence REAL NOT NULL DEFAULT 1.0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (scope, key)
);

CREATE TABLE IF NOT EXISTS agent_episodes (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  summary TEXT NOT NULL,
  entities_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id TEXT PRIMARY KEY,
  resource TEXT NOT NULL,
  record_id TEXT NOT NULL,
  action TEXT NOT NULL DEFAULT 'update',
  before_json TEXT NOT NULL,
  after_json TEXT NOT NULL,
  reason TEXT,
  actor TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS finance_idempotency (
  operation TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'processing',
  transaction_id TEXT,
  response_json TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  completed_at TEXT,
  PRIMARY KEY (operation, idempotency_key)
);

CREATE TABLE IF NOT EXISTS transaction_audit_log (
  id TEXT PRIMARY KEY,
  operation TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TRIGGER IF NOT EXISTS audit_transactions_insert
AFTER INSERT ON transactions
BEGIN
  INSERT INTO transaction_audit_log (id, operation, transaction_id, after_json)
  VALUES (
    lower(hex(randomblob(16))),
    'insert',
    NEW.id,
    json_object(
      'id', NEW.id,
      'amount', NEW.amount,
      'final_price', NEW.final_price,
      'type', NEW.type,
      'subtype', NEW.subtype,
      'account_id', NEW.account_id,
      'category_id', NEW.category_id,
      'person_id', NEW.person_id,
      'status', NEW.status,
      'occurred_at', NEW.occurred_at,
      'persisted_cycle_tag', NEW.persisted_cycle_tag,
      'debt_cycle_tag', NEW.debt_cycle_tag,
      'from_account_id', NEW.from_account_id,
      'is_sync_sheet', NEW.is_sync_sheet
    )
  );
END;

CREATE TRIGGER IF NOT EXISTS audit_transactions_update
AFTER UPDATE ON transactions
BEGIN
  INSERT INTO transaction_audit_log (id, operation, transaction_id, before_json, after_json)
  VALUES (
    lower(hex(randomblob(16))),
    'update',
    NEW.id,
    json_object('id', OLD.id, 'amount', OLD.amount, 'final_price', OLD.final_price, 'type', OLD.type, 'subtype', OLD.subtype, 'account_id', OLD.account_id, 'category_id', OLD.category_id, 'person_id', OLD.person_id, 'status', OLD.status, 'occurred_at', OLD.occurred_at, 'persisted_cycle_tag', OLD.persisted_cycle_tag, 'debt_cycle_tag', OLD.debt_cycle_tag, 'from_account_id', OLD.from_account_id, 'is_sync_sheet', OLD.is_sync_sheet),
    json_object('id', NEW.id, 'amount', NEW.amount, 'final_price', NEW.final_price, 'type', NEW.type, 'subtype', NEW.subtype, 'account_id', NEW.account_id, 'category_id', NEW.category_id, 'person_id', NEW.person_id, 'status', NEW.status, 'occurred_at', NEW.occurred_at, 'persisted_cycle_tag', NEW.persisted_cycle_tag, 'debt_cycle_tag', NEW.debt_cycle_tag, 'from_account_id', NEW.from_account_id, 'is_sync_sheet', NEW.is_sync_sheet)
  );
END;

CREATE TRIGGER IF NOT EXISTS audit_transactions_delete
AFTER DELETE ON transactions
BEGIN
  INSERT INTO transaction_audit_log (id, operation, transaction_id, before_json)
  VALUES (
    lower(hex(randomblob(16))),
    'delete',
    OLD.id,
    json_object('id', OLD.id, 'amount', OLD.amount, 'final_price', OLD.final_price, 'type', OLD.type, 'subtype', OLD.subtype, 'account_id', OLD.account_id, 'category_id', OLD.category_id, 'person_id', OLD.person_id, 'status', OLD.status, 'occurred_at', OLD.occurred_at, 'persisted_cycle_tag', OLD.persisted_cycle_tag, 'debt_cycle_tag', OLD.debt_cycle_tag, 'from_account_id', OLD.from_account_id, 'is_sync_sheet', OLD.is_sync_sheet)
  );
END;

CREATE TRIGGER IF NOT EXISTS audit_transactions_settlement_update
AFTER UPDATE OF settlement_stage, confirmed_paid_at, settlement_ref ON transactions
WHEN OLD.settlement_stage IS NOT NEW.settlement_stage
  OR OLD.confirmed_paid_at IS NOT NEW.confirmed_paid_at
  OR OLD.settlement_ref IS NOT NEW.settlement_ref
BEGIN
  INSERT INTO transaction_audit_log (id, operation, transaction_id, before_json, after_json)
  VALUES (
    lower(hex(randomblob(16))),
    'update',
    NEW.id,
    json_object('settlement_stage', OLD.settlement_stage, 'confirmed_paid_at', OLD.confirmed_paid_at, 'settlement_ref', OLD.settlement_ref),
    json_object('settlement_stage', NEW.settlement_stage, 'confirmed_paid_at', NEW.confirmed_paid_at, 'settlement_ref', NEW.settlement_ref)
  );
END;
