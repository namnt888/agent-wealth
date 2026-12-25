# PLAN — M1-S1: Core SQLite DB & Deterministic Domain Engine

Based on [SPEC.md](SPEC.md) and [constitution.md](../../constitution.md).

## 1. Architecture Decisions

- **Single SQL Dialect (SQLite / libSQL Only):** All migrations live in `packages/db/migrations/` (`001_schema.sql`, `002_views.sql`, `003_indexes.sql`), ported cleanly from the legacy D1 SQLite schema with zero Postgres syntax (`unnest`, `::uuid`, `::text`, `ILIKE`, `AT TIME ZONE`, `NULLS LAST`, `ANY(`).
- **Deterministic Views:** `v_transactions_enriched`, `v_account_available_balance`, `v_person_cycle_debt`, and `v_card_cycle_cashback` enforce `0` cashback/profit on cancelled, `waiting_refund`, and `refunded` rows and preserve credit card `available_balance` verbatim.
- **Typed Repositories (`packages/db/src/repositories/`):** Thin parameterized SQL wrappers for `accounts`, `transactions`, `people`, `categories`, `cashback_cycles`, `agent_aliases`, `card_autopay_cycles`, and `agent_memories`.
- **Pure Domain Engine (`packages/domain`):** Strict `Zod` schemas, typed `DomainError` codes, Vietnamese diacritic normalization (`đ → d`), 4-tier `resolveNames`, merchant→category mapping, and 10 deterministic services exposed individually and via `createFinanceServices(repos)`.
- **Coverage & Speed Gate:** `packages/domain` uses Vitest v8 coverage with thresholds ≥ 90% (`lines`, `functions`, `statements`) and in-memory `@libsql/client` integration tests completing in `< 2s`.

## 2. Owned Files

- Spec docs: `.specify/specs/M1-S1-core-domain-db/{PLAN.md,TASKS.md}`
- DB package: `packages/db/migrations/*.sql`, `packages/db/src/{client.ts,index.ts}`, `packages/db/src/testing/createTestDb.ts`, `packages/db/src/repositories/*.ts`, `packages/db/src/**/*.test.ts`
- Domain package: `packages/domain/package.json`, `packages/domain/vitest.config.ts`, `packages/domain/src/{index.ts,schemas/**,resolvers/**,services/**}`, `packages/domain/src/**/*.test.ts`
- Root tooling: `package.json` (`@vitest/coverage-v8`), `pnpm-lock.yaml`

## 3. Verification Commands

```bash
pnpm install
pnpm check
pnpm --filter @agent-wealth/domain test:coverage
pnpm --filter @agent-wealth/web build
grep -rnE "unnest|::uuid|::text|ILIKE|AT TIME ZONE|NULLS LAST|ANY\(" packages/db/
```
