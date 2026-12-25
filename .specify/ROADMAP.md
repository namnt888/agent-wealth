# `agent-wealth` — Master Roadmap (Milestones, Sprints & Review Gates)

> **Execution Model:** Orchestrator executes **one Sprint at a time**, proves all Exit Criteria with automated tests, commits on a feature branch, and **STOPS for user review** before moving to the next Sprint.
>
> **Legacy Reference (READ-ONLY):** `/Users/rei/Documents/github2027/finance-manage-ag`

## Summary Matrix

| Milestone | Sprint | Spec Folder | Depends On | Primary Packages / Apps | Automated Test Gate | Review Gate |
|---|---|---|---|---|---|---|
| **M0** | **S0: Bootstrap & Harness** | `specs/M0-S0-bootstrap-harness/` | — | Root workspace, `apps/web` stub, `packages/*` stubs, `tests/e2e/`, `.github/workflows/ci.yml` | `pnpm check` (`typecheck + lint + vitest`) green + Playwright config verified | **STOP & REVIEW** |
| **M1** | **S1: Core DB & Domain Engine** | `specs/M1-S1-core-domain-db/` | M0 | `packages/db`, `packages/domain` | ≥90% unit + in-memory SQLite integration tests (`<2s`), 0 Postgres syntax | **STOP & REVIEW** |
| **M2** | **S2: Next.js API, LLM Router & MCP** | `specs/M2-S2-nextjs-api-mcp-llm/` | M1 | `apps/web/src/app/api/**`, `packages/llm`, `packages/mcp`, `packages/cli`, `tests/evals/` | API route tests, E2E CRUD zero-residual (`delta = 0 ₫`), Golden Eval ≥95% & median `<3s`, Vercel Preview live | **STOP & REVIEW** |
| **M3** | **S3: Crons, Chatbots, Sheets & XLSX** | `specs/M3-S3-cron-chatbots-sheets/` | M2 | `apps/web/src/app/api/{cron,webhooks}/**`, `apps/sheets-gas`, `packages/integrations`, `infra/vps-sqld/` | Cron auth + webhook HMAC tests, live Tuấn Sheet sync E2E + cleanup, `mbb.xlsx`/`vib.xlsx` inspect OK | **STOP & REVIEW** |
| **M4** | **S4: Web PWA FE, Playwright & Vault** | `specs/M4-S4-web-fe-vault-playwright/` | M2, M3 | `apps/web/src/app/**` (UI), `tests/e2e/`, decoupled `finance-os-vault` | Playwright E2E green (desktop + mobile) + Antigravity `/browser` visual check + Obsidian live API + offline cache verified | **STOP & REVIEW** |
| **M5** *(Backlog)* | **S5: Free Auto-Capture (3A + 2)** | `specs/M5-S5-free-auto-capture/` *(future)* | M3 | `apps/gmail-gas`, `apps/android-capture` | OTP/CVV/PIN drop unit tests + draft-only webhook E2E | **STOP & REVIEW** |

---

## GitHub Actions Migration Map (Billing Reduction)

Legacy repo has 13 workflows under `.github/workflows/`. Target state in `agent-wealth`:

| Legacy GH Workflow | New Destination | Billing Impact |
|---|---|---|
| `monthly-automation.yml` | **Vercel Schedule** → `POST /api/cron/monthly-automation` | Eliminates GH cron minutes |
| `services-autopay.yml` | **Vercel Schedule** → `POST /api/cron/services-autopay` | Eliminates GH cron minutes |
| `services-member-split.yml` | **Vercel Schedule** → `POST /api/cron/services-member-split` | Eliminates GH cron minutes |
| `turso-backup.yml` | **VPS `crontab`** (`infra/vps-sqld/backup.sh` → Turso Cloud) | **0$** GH & Vercel minutes |
| `deploy-finance-bridge.yml` | Replaced by native **Vercel Git integration** (`apps/web`) | Eliminates GH deploy minutes |
| `deploy-finance-viewer.yml` / `pages.yml` | Replaced by `apps/web` PWA on Vercel + decoupled `finance-os-vault` | Eliminates GH deploy minutes |
| `export-batch-xlsx.yml` | On-demand API route `/api/v1/batches/export` (`packages/integrations`) | Eliminates GH runner overhead |
| `prune-vib-batch.yml` / `test-batch-sheet-sync.yml` | Admin API / integration tests in Vitest | Eliminates ad-hoc GH runs |
| `deploy-gas-bank.yml` / `deploy-gas-people.yml` | Keep **manual `workflow_dispatch` only** (zero schedule) | Minimal/near-zero |
| `qa-playwright-ci.yml` | Keep **lightweight PR-only CI** (`pnpm check` + Playwright smoke on UI PRs) | Strictly PR-gated |

---

## Obsidian Vault Decoupling (`finance-os-vault`)

- **Separate repository** (Mac & iPad sync stays ultra-light: zero `node_modules/`, zero backend code, zero `neon_snapshot.json`).
- **Keep:** DataviewJS view UI (`entity_txns.js`, `accounts_cards.js`, `volunteer_cashback.js`, `batch_excel.js`, `yield_overview.js`, `ui_components.js`) and Markdown dashboard/entity notes.
- **Replace:** `sync_snapshot.py` + `neon_snapshot.json` → `_views/api_client.js` (~50 lines) fetching `GET https://<vercel-domain>/api/v1/views/bootstrap` with Bearer read token + `localStorage` offline fallback displaying `Offline cache — <timestamp>`.
