# SPEC — M1-S1: Core SQLite DB & Deterministic Domain Engine

> Depends on **M0-S0** passing review gate. Reference (read-only): `/Users/rei/Documents/github2027/finance-manage-ag/database/d1/01_schema.sql` and `scripts/fin_cli/queries.py`.

## Goal

Build the complete SQLite/libSQL database layer (`packages/db`) and pure deterministic financial domain engine (`packages/domain`) with zero Postgres syntax and zero LLM involvement.

## Scope IN

- `packages/db/migrations/`: `001_schema.sql`, `002_views.sql`, `003_indexes.sql` (pure SQLite/libSQL — verify 0 occurrences of `unnest`, `::uuid`, `ILIKE`, `AT TIME ZONE`, `ANY(...)`).
- `packages/db/src/repositories/`: typed repositories for `accounts`, `transactions`, `people`, `categories`, `cashback_cycles`, `agent_aliases`, `card_autopay_cycles`, `agent_memories`.
- `packages/domain/src/schemas/`: strict `Zod` schemas for money (integer VND + malformed-grouping rejection like `108,012,81`), transactions, refunds, aliases, balance audit claims, and errors.
- `packages/domain/src/resolvers/`: Vietnamese diacritic normalization (`đ→d`), 4-tier `resolveNames` (`exact` → `agent_aliases` → `all-words-prefix` → `substring`), merchant→category map (`Lazada/Shopee/TikTok/Tiki → Online Shopping`).
- `packages/domain/src/services/`:
  1. `getBalances({ type?, search?, limit? })`
  2. `auditBalances({ claims, windowDays })` (`delta = real - db`, rejects malformed money, reports `ambiguous` candidates)
  3. `getDebts({ person? })`
  4. `getCashback({ card? })`
  5. `submitTxn(input)` (idempotency + duplicate fingerprint guard + integer VND)
  6. `updateTxn(input)` (respects reconciliation lock)
  7. `deleteTxn(input)` (respects lock + returns deleted backup + updated balance)
  8. `confirmRefund(input)` (clears cashback on both txns, creates income `category=Refund`, `subtype=refunded`, `recon=refunded`, `settlement_stage=confirmed_paid`, cross-links `settlement_ref`, returns **2 real UUIDs** + before/after balance)
  9. `resolveAlias` / `setAlias` / `listAliases`
  10. `buildViewsBootstrap()` (live replacement payload for legacy `neon_snapshot.json`, enforcing `0` cashback/profit on cancelled/waiting_refund/refunded rows)

## Exit Criteria & Review Gate

- ≥90% unit test coverage in `packages/domain`; full integration test suite against in-memory SQLite (`< 2s`).
- Dedicated regression tests for: `vcb sig` alias, `vpbank diamond` ambiguity, `108,012,81` rejection, duplicate skip, refund=0 cashback + 2 UUIDs, credit card `available_balance` unchanged.
- `grep` check proves 0 forbidden Postgres syntax in `packages/db/`.
- `pnpm check` green on branch `feat/m1-core-domain-db` → **STOP FOR REVIEW**.
