# `agent-wealth` — Constitution (Non-Negotiable Invariants)

Every spec, plan, task, PR, and AI agent working in this repository MUST obey these rules.

## 1. Code-First, Agent-Routed Architecture
- **LLM Role:** Extract *Intent + structured JSON* validated by strict `Zod` schemas in **1 call (`< 1s`, zero tool loops)**.
- **Code Role:** Execute 100% of business logic deterministically (`alias` resolution, merchant→category mapping, idempotency, duplicate guard, balance/debt/cashback math, Sheet sync) in `packages/domain` + `packages/db`.
- **Target Latency:** `2–4s` end-to-end per user command. Never ask a local agent to read `.md` docs and loop over shell commands.

## 2. Single SQL Dialect (SQLite / libSQL Only)
- **Live Primary:** Self-hosted VPS `sqld` (`https://db.reiwarden.io.vn`) via `@libsql/client`.
- **Warm-Standby Backup:** Turso Cloud nightly backup ONLY. Never query or write Turso Cloud as primary.
- **Forbidden Postgres Syntax:** `unnest`, `::uuid`, `::text`, `ILIKE`, `AT TIME ZONE`, `NULLS LAST` (unless verified SQLite-compatible), `ANY(...)`. Automated grep/lint check MUST enforce zero occurrences in `packages/db/`.

## 3. Financial & Ledger Invariants
- **Immutable Append-Only Ledger:** All balance changes flow through `transactions` (`status = 'posted'`). Never overwrite balances directly in `accounts`.
- **Integer VND Math:** Store, compute, and return all VND amounts as integers (`Math.round`). Never use floating-point accumulation for totals.
- **Zero Mental Arithmetic:** Agents and UI never sum/subtract balances mentally. All numbers come from SQL views or deterministic domain services.
- **Alias & Ambiguity Safety:** Always pass the user's exact abbreviation/phrase to the resolver (`agent_aliases` → normalized VI prefix match across **all** account types: bank + credit_card + savings + investment). If multiple matches occur, STOP and ask the user to choose one; persist confirmed aliases via `setAlias`.
- **Malformed Money Guard:** Reject malformed thousands grouping (e.g., `108,012,81`) with a typed validation error so the caller asks the user — never silently strip punctuation.
- **Credit Card `available_balance`:** In `v_account_available_balance`, `available_balance` (and `own_balance` on standalone cards) is already remaining available credit. Never invent `credit_limit - own_balance`.
- **Refund / Cancel = Zero Cashback:** Any transaction that is cancelled, `waiting_refund`, or `refunded` MUST clear cashback (`cashback_share_percent = 0`, `cashback_share_fixed = 0`, `final_price = amount`, delete `cashback_entries`) and emit `computed_sum_back = 0`, `total_back = 0`, `profit = 0` in API views and UI. Confirming a refund MUST insert a real `type = 'income'`, `category = 'Refund'`, `subtype = 'refunded'`, `recon = 'refunded'`, `settlement_stage = 'confirmed_paid'` row, mark the original row `refunded`/`confirmed_paid`, cross-link `settlement_ref` both ways, and return **both real UUIDs** + before/after balance. Never claim completion without real DB receipts.
- **Reconciliation Sign:** Always define `delta = real - db` (`positive` = real higher than DB).
- **Idempotency & Duplicate Guard:** Every mutating endpoint accepts/enforces `idempotency_key` and checks normalized duplicate fingerprints inside the configured window.

## 4. Zero-Raw-SQL MCP & Security
- **Vercel API Gateway (`apps/web`):** Holds `LIBSQL_URL`, `LIBSQL_AUTH_TOKEN`, `GAS_*`, and webhook secrets exclusively in Vercel Environment Variables (Secret). No client ever holds direct DB credentials.
- **Auth Boundaries:** Scoped Bearer tokens (`read` / `write`) for CLI, Obsidian, and MCP; HttpOnly session for Web FE; HMAC + timestamp verification for Telegram/Discord/Capture webhooks; `CRON_SECRET` Bearer auth for `/api/cron/*`.
- **MCP Tool Surface:** `packages/mcp` exposes only `8–10` typed domain tools (`getBalances`, `auditBalances`, `getDebts`, `getCashback`, `submitTxn`, `updateTxn`, `deleteTxn`, `confirmRefund`, `resolveAlias`, `setAlias`). Finance agents MUST NOT have shell `exec` or raw SQL tools.

## 5. Cost-Optimized Automation (Limit GitHub Billing)
- Move scheduled automations off GitHub Actions onto **Vercel Schedules** (`/api/cron/*`) and **zero-billing VPS crontab** (nightly `sqld` → Turso backup).
- Reserve GitHub Actions strictly for lightweight PR-only CI (`pnpm check`) and manual `workflow_dispatch` GAS deployments.

## 6. Quality Gates & Review Discipline
- **No Unverified Claims:** Every milestone/sprint ships with unit tests (plus SQLite integration and/or Playwright E2E tests where applicable).
- **Mandatory Stop-and-Review Gate:** After finishing a milestone/sprint, run `pnpm check` (and Playwright if UI changed), report commit SHA + test evidence, and **STOP for user review** before starting the next milestone.
- **Git Workflow:** Never commit or push directly to `main`. Always use feature/milestone branches (`feat/mX-...`, `fix/...`, `docs/...`) and stage only scoped files.
