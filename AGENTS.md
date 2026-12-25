# `agent-wealth` — Finance OS v2 (Agent Operating Rules)

> Single source of truth: `.specify/constitution.md` · `.specify/ROADMAP.md` · `.agents/skills/`

## Stack
- **Monorepo:** TypeScript Strict (`pnpm` + `Turborepo` + `Zod` + `Vitest` + `Playwright`)
- **Web + API + MCP + Crons:** Single **Next.js (App Router)** app (`apps/web`) on **Vercel**
- **Primary DB:** Self-hosted VPS `sqld` (`https://db.reiwarden.io.vn`) via `@libsql/client` (SQLite dialect ONLY)
- **Backup DB:** Turso Cloud nightly warm-standby ONLY (never query live)
- **Obsidian Vault:** Decoupled repo `finance-os-vault` (fetches `/api/v1/views/*` live; NO `neon_snapshot.json`)
- **Legacy Reference (READ-ONLY):** `/Users/rei/Documents/github2027/finance-manage-ag`

## Non-Negotiable Rules
1. **Spec-Kit Loop:** Every sprint executes `SPEC.md → PLAN.md → TASKS.md → Implement → Verify → STOP FOR REVIEW`.
2. **Code-First, Agent-Routed:** LLM only parses Intent + JSON (`Zod` schema, 1 call, `<1s`). Business logic, math, aliases, and DB writes live in tested TypeScript (`packages/domain`, `packages/db`).
3. **SQLite-Only:** ZERO Postgres syntax (`unnest`, `::uuid`, `ILIKE`, `AT TIME ZONE`).
4. **Financial Invariants:** Immutable append-only ledger · Integer VND only · Zero mental arithmetic · Cancelled/waiting_refund/refunded = `0` cashback · Confirm refund creates income txn (`category=Refund`, `settlement_stage=confirmed_paid`) and prints 2 real UUIDs.
5. **Zero-Raw-SQL MCP:** Finance agents call only the 8–10 domain tools in `packages/mcp` (never shell `exec`).
6. **Mandatory Tests & Review Gate:** Every milestone/sprint MUST include unit tests (plus integration/Playwright tests where required). `pnpm check` MUST pass green before committing or handing back for review.
7. **Branch-Only Git:** Never commit/push directly to `main`. Stage only scoped files.
8. **Secrets Protection:** Never read, print, hardcode, or commit `.env*` tokens/URLs. Use `.env.example` placeholders only.
9. **Migration Guard:** Follow `.agents/skills/migration-copy/SKILL.md`. NEVER copy `.py` scripts, `neon_snapshot.json`, or Postgres SQL from the legacy repo.
10. **Billing Discipline:** Prefer **Vercel Schedules** and zero-billing **VPS cron** over scheduled GitHub Actions. Keep GitHub Actions strictly for lightweight PR-only CI (`pnpm check`) and manual `workflow_dispatch` GAS deploys.

## Key Paths
- Constitution: `.specify/constitution.md`
- Roadmap (Milestones/Sprints): `.specify/ROADMAP.md`
- Active Sprint Specs: `.specify/specs/M0-S0-bootstrap-harness/`
- Repo Skills: `.agents/skills/{spec-kit,finance-invariants,migration-copy}/SKILL.md`
