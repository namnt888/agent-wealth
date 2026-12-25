-- ============================================================================
-- agent-wealth: Deterministic SQLite / libSQL Views (002_views.sql)
-- ZERO Postgres syntax allowed.
-- Enforces 0 cashback on cancelled / waiting_refund / refunded rows.
-- Preserves credit card available_balance verbatim as remaining credit.
-- ============================================================================

DROP VIEW IF EXISTS v_transactions_enriched;
CREATE VIEW v_transactions_enriched AS
SELECT
  t.*,
  a.name AS account_name,
  a.type AS account_type,
  a.image_url AS account_image_url,
  p.name AS person_name,
  COALESCE(p.label, p.name) AS person_label,
  c.name AS category_name,
  c.code AS category_code,
  c.type AS category_type,
  s.name AS shop_name,
  COALESCE(t.debt_cycle_tag, t.persisted_cycle_tag, substr(t.occurred_at, 1, 7)) AS effective_debt_cycle,
  CASE
    WHEN t.status != 'posted'
      OR t.cancelled_at IS NOT NULL
      OR COALESCE(t.subtype, '') IN ('waiting_refund', 'refunded')
      OR COALESCE(t.recon, '') IN ('waiting_refund', 'refunded')
    THEN 0
    ELSE (ROUND(t.amount * COALESCE(t.cashback_share_percent, 0) / 100.0) + COALESCE(t.cashback_share_fixed, 0))
  END AS computed_sum_back
FROM transactions t
LEFT JOIN accounts a ON a.id = t.account_id
LEFT JOIN people p ON p.id = t.person_id
LEFT JOIN categories c ON c.id = t.category_id
LEFT JOIN shops s ON s.id = t.shop_id;

DROP VIEW IF EXISTS v_account_available_balance;
CREATE VIEW v_account_available_balance AS
WITH account_txns AS (
  SELECT
    account_id,
    SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) AS own_income,
    SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS own_expense
  FROM transactions
  WHERE status = 'posted'
    AND COALESCE(not_calculate_balance, 0) = 0
  GROUP BY account_id
),
account_base AS (
  SELECT
    a.id AS account_id,
    a.name AS account_name,
    a.type,
    a.is_active,
    a.parent_id,
    COALESCE(a.parent_id, a.id) AS family_root_id,
    a.account_number,
    a.billing_day,
    a.payment_due_day,
    a.cashback_type,
    a.interest_config,
    COALESCE(a.initial_balance, 0) AS initial_balance,
    COALESCE(a.credit_limit, 0) AS own_credit_limit,
    COALESCE(at.own_income, 0) AS own_income,
    COALESCE(at.own_expense, 0) AS own_expense
  FROM accounts a
  LEFT JOIN account_txns at ON at.account_id = a.id
),
family_window AS (
  SELECT
    ab.*,
    COUNT(ab.account_id) OVER (PARTITION BY ab.family_root_id) AS member_count,
    SUM(ab.initial_balance) OVER (PARTITION BY ab.family_root_id) AS family_initial_balance,
    SUM(ab.own_income) OVER (PARTITION BY ab.family_root_id) AS family_income,
    SUM(ab.own_expense) OVER (PARTITION BY ab.family_root_id) AS family_expense
  FROM account_base ab
)
SELECT
  fw.account_id,
  fw.account_name,
  fw.type,
  fw.is_active,
  fw.parent_id,
  root.name AS family_root_name,
  (fw.member_count > 1) AS is_family,
  fw.account_number,
  fw.billing_day,
  fw.payment_due_day,
  fw.cashback_type,
  fw.interest_config,
  fw.own_credit_limit,
  CASE
    WHEN fw.own_credit_limit > 0 THEN fw.own_credit_limit
    ELSE COALESCE(root.credit_limit, 0)
  END AS effective_credit_limit,
  CASE
    WHEN fw.type = 'credit_card' AND fw.own_credit_limit > 0 THEN
      fw.own_credit_limit - fw.own_expense + fw.own_income
    ELSE
      fw.initial_balance + fw.own_income - fw.own_expense
  END AS own_balance,
  CASE
    WHEN fw.type = 'credit_card' AND fw.own_credit_limit > 0 AND fw.parent_id IS NOT NULL THEN
      fw.own_credit_limit - fw.own_expense + fw.own_income
    WHEN (fw.member_count > 1 OR fw.parent_id IS NOT NULL) AND root.type = 'credit_card' AND COALESCE(root.credit_limit, 0) > 0 THEN
      COALESCE(root.credit_limit, 0) - fw.family_expense + fw.family_income
    WHEN (fw.member_count > 1 OR fw.parent_id IS NOT NULL) AND root.type != 'credit_card' THEN
      fw.family_initial_balance + fw.family_income - fw.family_expense
    WHEN fw.type = 'credit_card' AND fw.own_credit_limit > 0 THEN
      fw.own_credit_limit - fw.own_expense + fw.own_income
    ELSE
      fw.initial_balance + fw.own_income - fw.own_expense
  END AS available_balance
FROM family_window fw
JOIN accounts root ON root.id = fw.family_root_id;

DROP VIEW IF EXISTS v_person_cycle_debt;
CREATE VIEW v_person_cycle_debt AS
WITH base AS (
  SELECT
    t.person_id,
    p.name AS person_name,
    COALESCE(p.label, p.name) AS person_label,
    p.sheet_url,
    COALESCE(t.debt_cycle_tag, t.persisted_cycle_tag, substr(t.occurred_at, 1, 7)) AS debt_cycle_tag,
    t.type,
    t.subtype,
    COALESCE(t.amount, 0) AS amount,
    COALESCE(t.final_price, t.amount, 0) AS final_price,
    CASE
      WHEN COALESCE(t.subtype, '') IN ('waiting_refund', 'refunded')
        OR COALESCE(t.recon, '') IN ('waiting_refund', 'refunded')
      THEN 0
      ELSE (ROUND(COALESCE(t.amount, 0) * COALESCE(t.cashback_share_percent, 0) / 100.0) + COALESCE(t.cashback_share_fixed, 0))
    END AS row_cashback
  FROM transactions t
  JOIN people p ON p.id = t.person_id
  WHERE t.person_id IS NOT NULL
    AND t.status = 'posted'
    AND t.cancelled_at IS NULL
)
SELECT
  person_id,
  person_name,
  person_label,
  debt_cycle_tag,
  SUM(CASE WHEN type = 'expense' AND COALESCE(subtype, '') != 'repayment' THEN amount ELSE 0 END) AS total_original,
  SUM(CASE WHEN type = 'expense' AND COALESCE(subtype, '') != 'repayment' THEN row_cashback ELSE 0 END) AS total_cashback,
  SUM(CASE WHEN type = 'expense' AND COALESCE(subtype, '') != 'repayment' THEN final_price ELSE 0 END) AS total_final_price,
  SUM(CASE WHEN type = 'income' OR subtype = 'repayment' THEN amount ELSE 0 END) AS total_repaid,
  SUM(CASE WHEN type = 'expense' AND COALESCE(subtype, '') != 'repayment' THEN final_price ELSE 0 END)
    - SUM(CASE WHEN type = 'income' OR subtype = 'repayment' THEN amount ELSE 0 END) AS net_debt,
  COUNT(*) AS txn_count,
  MAX(sheet_url) AS sheet_url
FROM base
GROUP BY person_id, person_name, person_label, debt_cycle_tag;

DROP VIEW IF EXISTS v_card_cycle_cashback;
CREATE VIEW v_card_cycle_cashback AS
WITH spent AS (
  SELECT
    t.account_id,
    COALESCE(t.persisted_cycle_tag, substr(t.occurred_at, 1, 7)) AS cycle_tag,
    SUM(
      CASE
        WHEN t.type = 'expense'
          AND COALESCE(t.subtype, '') != 'repayment'
          AND COALESCE(t.subtype, '') NOT IN ('waiting_refund', 'refunded', 'refund', 'cancelled', 'canceled')
          AND COALESCE(t.recon, '') NOT IN ('waiting_refund', 'refunded', 'cancelled', 'canceled')
        THEN ABS(t.amount)
        ELSE 0
      END
    ) AS spent_amount,
    SUM(
      CASE
        WHEN t.type = 'expense'
          AND COALESCE(t.subtype, '') != 'repayment'
          AND COALESCE(t.subtype, '') NOT IN ('waiting_refund', 'refunded')
          AND COALESCE(t.recon, '') NOT IN ('waiting_refund', 'refunded')
        THEN ROUND(COALESCE(t.amount, 0) * COALESCE(t.cashback_share_percent, 0) / 100.0) + COALESCE(t.cashback_share_fixed, 0)
        ELSE 0
      END
    ) AS shared_cashback
  FROM transactions t
  WHERE t.status = 'posted'
    AND t.cancelled_at IS NULL
    AND t.account_id IN (SELECT id FROM accounts WHERE type = 'credit_card')
  GROUP BY t.account_id, COALESCE(t.persisted_cycle_tag, substr(t.occurred_at, 1, 7))
),
latest_cfg AS (
  SELECT
    cc.account_id,
    MAX(cc.cb_min_spend) AS cb_min_spend,
    MAX(cc.cb_max_budget) AS cb_max_budget
  FROM cashback_cycles cc
  INNER JOIN (
    SELECT account_id, MAX(cycle_tag) AS max_cycle_tag
    FROM cashback_cycles
    WHERE cb_max_budget > 0 OR cb_min_spend > 0
    GROUP BY account_id
  ) m ON m.account_id = cc.account_id AND m.max_cycle_tag = cc.cycle_tag
  GROUP BY cc.account_id
),
all_cycles AS (
  SELECT account_id, cycle_tag FROM cashback_cycles WHERE cycle_tag IS NOT NULL
  UNION
  SELECT account_id, cycle_tag FROM spent WHERE cycle_tag IS NOT NULL
)
SELECT
  a.id AS account_id,
  a.name AS account_name,
  a.billing_day,
  a.cashback_type,
  ac.cycle_tag AS cycle_tag,
  COALESCE(s.spent_amount, cc.spent_amount, 0) AS spent_amount,
  COALESCE(cc.cb_min_spend, lc.cb_min_spend, 0) AS min_spend_required,
  CASE WHEN COALESCE(s.spent_amount, cc.spent_amount, 0) >= COALESCE(cc.cb_min_spend, lc.cb_min_spend, 0) THEN 1 ELSE 0 END AS is_min_spend_met,
  MAX(0, COALESCE(cc.cb_min_spend, lc.cb_min_spend, 0) - COALESCE(s.spent_amount, cc.spent_amount, 0)) AS min_spend_needed,
  COALESCE(cc.virtual_profit, 0) AS est_cashback,
  COALESCE(cc.cb_max_budget, lc.cb_max_budget, 0) AS max_cashback_cap,
  CASE WHEN COALESCE(cc.cb_max_budget, lc.cb_max_budget, 0) > 0 THEN MAX(0, COALESCE(cc.cb_max_budget, lc.cb_max_budget, 0) - COALESCE(cc.virtual_profit, 0)) ELSE 0 END AS remaining_cb_cap,
  COALESCE(s.shared_cashback, 0) AS shared_cashback,
  (COALESCE(cc.virtual_profit, 0) - COALESCE(s.shared_cashback, 0)) AS net_vol_profit,
  COALESCE(cc.real_awarded, 0) AS real_awarded
FROM all_cycles ac
INNER JOIN accounts a ON a.id = ac.account_id
LEFT JOIN cashback_cycles cc ON cc.account_id = ac.account_id AND cc.cycle_tag = ac.cycle_tag
LEFT JOIN spent s ON s.account_id = ac.account_id AND s.cycle_tag = ac.cycle_tag
LEFT JOIN latest_cfg lc ON lc.account_id = ac.account_id
WHERE a.type = 'credit_card';
