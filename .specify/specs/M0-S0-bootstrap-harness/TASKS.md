# TASKS — M0-S0: Bootstrap Monorepo & Verification Harness

> `[P]` marks tasks with disjoint file ownership that can run in parallel (e.g., via Swarm workers).

- [x] **T0.1 — Root Workspace & Tooling**
  - Owned: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `biome.json`, `.env.example`
  - Done when: `pnpm check` script orchestrates `turbo run typecheck lint test`; `.env.example` lists placeholders (`LIBSQL_URL`, `LIBSQL_AUTH_TOKEN`, `API_READ_TOKEN`, `API_WRITE_TOKEN`, `CRON_SECRET`, `LLM_API_KEY`, `GAS_WEB_APP_URL`, `TELEGRAM_WEBHOOK_SECRET`, `DISCORD_PUBLIC_KEY`).

- [x] **T0.2 `[P]` — Core Package Skeletons (`domain`, `db`)**
  - Owned: `packages/domain/**`, `packages/db/**`
  - Deliverables: `package.json`, `tsconfig.json`, `src/index.ts`, smoke Vitest test in each; `packages/db/src/testing/createTestDb.ts` (`@libsql/client` `:memory:` helper + test proving query execution & close `<500ms`).

- [x] **T0.3 `[P]` — Auxiliary Package Skeletons (`llm`, `mcp`, `integrations`, `cli`)**
  - Owned: `packages/llm/**`, `packages/mcp/**`, `packages/integrations/**`, `packages/cli/**`
  - Deliverables: `package.json`, `tsconfig.json`, `src/index.ts`, smoke Vitest test in each.

- [x] **T0.4 `[P]` — Next.js App Router Skeleton (`apps/web`)**
  - Owned: `apps/web/**`
  - Deliverables: minimal App Router landing page, `GET /api/v1/health` returning `{ status: "ok", dialect: "sqlite", service: "agent-wealth" }`, Vitest route test verifying HTTP 200 JSON.

- [x] **T0.5 `[P]` — Playwright Harness, Eval Placeholder & PR-Only CI**
  - Owned: `playwright.config.ts`, `tests/e2e/health.spec.ts`, `tests/evals/README.md`, `.github/workflows/ci.yml`
  - Deliverables: Desktop (`1280×800`) + Mobile (`390×844`) Playwright projects, health spec hitting `/api/v1/health`, PR-only GH Actions workflow running `pnpm check`.

- [x] **T0.6 — Final Verification & Review Gate**
  - Run `pnpm install`, `pnpm check`, `pnpm --filter @agent-wealth/web build`, `pnpm exec playwright test --list`.
  - Commit on branch `feat/m0-bootstrap-harness` (never `main`), push, report commit SHA + test summary, and **STOP FOR REVIEW** before starting M1.
