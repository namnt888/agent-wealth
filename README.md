# `agent-wealth` — Finance OS v2

Code-first, TypeScript-strict personal finance & credit-card cashback engine rebuilt cleanly from scratch using Spec-Kit governance.

- **Single Vercel Deployment:** `apps/web` (Next.js App Router — PWA UI, `/api/v1/*`, `/api/v1/views/*`, `/api/v1/intent`, `/api/mcp`, `/api/cron/*`, `/api/webhooks/*`)
- **Primary DB:** Self-hosted VPS `sqld` (`https://db.reiwarden.io.vn`) via `@libsql/client` (SQLite/libSQL dialect only)
- **Obsidian Vault:** Decoupled into `finance-os-vault` (consumes `/api/v1/views/*` with `localStorage` offline fallback; replaces `neon_snapshot.json`)
- **Automation:** Vercel Schedules + zero-billing VPS nightly backup cron (replaces legacy scheduled GitHub Actions)

## Roadmap (Milestones & Sprints)

See [`.specify/ROADMAP.md`](.specify/ROADMAP.md) and [`.specify/constitution.md`](.specify/constitution.md).

| Milestone / Sprint | Focus | Gate |
|---|---|---|
| **M0 / S0** | Bootstrap monorepo, Vitest/SQLite/Playwright harness, PR-only CI | `pnpm check` green |
| **M1 / S1** | `packages/db` (SQLite-only) + `packages/domain` (10 deterministic services) | ≥90% unit + in-memory SQLite tests |
| **M2 / S2** | Next.js API Gateway + 1-shot LLM Intent Router + MCP + CLI + Golden Evals | E2E CRUD (`delta = 0 ₫`), Eval ≥95% `<3s` |
| **M3 / S3** | Vercel Schedules + VPS backup cron + Chat webhooks + GAS Sheets + TS `.xlsx` | Cron/webhook tests + Sheet E2E + `.xlsx` OK |
| **M4 / S4** | Next.js PWA FE + Playwright E2E + decoupled `finance-os-vault` | Playwright green (desktop + mobile) |
| **M5 / S5** *(Backlog)* | Gmail GAS (3A) + minimal Android Kotlin APK (2) auto-capture | On-device OTP drop + draft webhook E2E |

## Commands (available after Milestone 0)

```bash
pnpm install
pnpm check       # typecheck + lint + unit/integration tests
pnpm dev         # Next.js local dev server
pnpm test:e2e    # Playwright E2E suite
```
