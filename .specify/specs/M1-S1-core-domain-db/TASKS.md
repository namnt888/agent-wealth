# TASKS — M1-S1: Core SQLite DB & Deterministic Domain Engine

- [x] **T1.1 — Merge M0 to `main` & Branch `feat/m1-core-domain-db`**
  - Create and push `main` from `feat/m0-bootstrap-harness`, then branch `feat/m1-core-domain-db`.

- [x] **T1.2 — SQLite Migrations (`packages/db/migrations/`)**
  - Deliverables: `001_schema.sql`, `002_views.sql`, `003_indexes.sql` (pure SQLite/libSQL, zero Postgres syntax, `agent_memories` + `agent_episodes`, audit triggers, `Balance Adjustment` seed).

- [x] **T1.3 — DB Client, Migration Runner & 8 Typed Repositories (`packages/db/src/`)**
  - Deliverables: `client.ts`, `createMigratedTestDb()`, and typed repositories for `accounts`, `transactions`, `people`, `categories`, `cashback_cycles`, `agent_aliases`, `card_autopay_cycles`, `agent_memories`, plus integration tests.

- [x] **T1.4 — Domain Schemas & Resolvers (`packages/domain/src/{schemas,resolvers}/`)**
  - Deliverables: `DomainError`, integer VND + malformed-money rejection (`108,012,81`), transaction/refund/alias/audit Zod schemas, `normalizeVi` (`đ→d`), 4-tier `resolveNames`, merchant→category map.

- [x] **T1.5 — 10 Deterministic Domain Services (`packages/domain/src/services/`)**
  - Deliverables: `getBalances`, `auditBalances`, `getDebts`, `getCashback`, `submitTxn`, `updateTxn`, `deleteTxn`, `confirmRefund`, `aliases` (`resolveAlias`/`setAlias`/`listAliases`), `buildViewsBootstrap`, and `createFinanceServices`.

- [x] **T1.6 — Unit, Integration & Regression Tests (≥90% Coverage, `<2s`)**
  - Regression coverage for: `vcb sig` alias, `vpbank diamond` ambiguity, `108,012,81` rejection, duplicate skip + idempotency replay, refund = `0` cashback + 2 real UUIDs, credit card `available_balance` unchanged, reconciliation lock, `buildViewsBootstrap`.

- [x] **T1.7 — Final Verification & Review Gate**
  - Run `pnpm install`, `pnpm check`, `pnpm --filter @agent-wealth/domain test:coverage`, `pnpm --filter @agent-wealth/web build`, and zero-Postgres grep check on `packages/db/`.
  - Commit on `feat/m1-core-domain-db`, push, report SHAs + coverage + runtime, and **STOP FOR REVIEW** before starting M2.
