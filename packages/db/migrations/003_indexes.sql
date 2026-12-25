-- ============================================================================
-- agent-wealth: SQLite / libSQL Indexes (003_indexes.sql)
-- ZERO Postgres syntax allowed.
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_account_relationships_account
  ON account_relationships(account_id, relation_type);
CREATE INDEX IF NOT EXISTS idx_account_relationships_related
  ON account_relationships(related_account_id, relation_type);

CREATE INDEX IF NOT EXISTS idx_transactions_duplicate_guard
  ON transactions(account_id, type, amount, occurred_at, notes, status, created_at);

CREATE INDEX IF NOT EXISTS idx_reconciliation_checkpoints_account_at
  ON reconciliation_checkpoints(account_id, checkpoint_at DESC);
CREATE INDEX IF NOT EXISTS idx_reconciliation_checkpoints_cluster_at
  ON reconciliation_checkpoints(cluster_key, checkpoint_at DESC);

CREATE INDEX IF NOT EXISTS idx_txn_account ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_txn_person ON transactions(person_id);
CREATE INDEX IF NOT EXISTS idx_txn_occurred ON transactions(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_txn_status_account ON transactions(status, account_id, not_calculate_balance);
CREATE INDEX IF NOT EXISTS idx_txn_status_person ON transactions(status, person_id, cancelled_at);
CREATE INDEX IF NOT EXISTS idx_txn_status_cycle_account ON transactions(status, persisted_cycle_tag, account_id);
CREATE INDEX IF NOT EXISTS idx_txn_account_status_occurred ON transactions(account_id, status, occurred_at);
CREATE INDEX IF NOT EXISTS idx_txn_status_occurred ON transactions(status, occurred_at);

CREATE INDEX IF NOT EXISTS idx_agent_memories_scope_updated
  ON agent_memories(scope, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_episodes_channel_created
  ON agent_episodes(channel, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_episodes_created
  ON agent_episodes(created_at DESC);
