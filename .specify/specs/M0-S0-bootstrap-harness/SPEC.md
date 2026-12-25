# SPEC — M0-S0: Bootstrap Monorepo & Verification Harness

## 1. Goal
Stand up a clean, strict TypeScript monorepo skeleton (`pnpm` + `Turborepo` + `Zod` + `Vitest` + `Playwright`) with a single `apps/web` Next.js App Router target for Vercel, stubbed internal packages, an in-memory SQLite/libSQL test harness, and lightweight PR-only GitHub Actions CI.

## 2. Scope IN / OUT
- **IN:**
  - Root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `.env.example`, formatter/linter config (Biome or ESLint flat config).
  - Package skeletons: `packages/{domain,db,llm,mcp,integrations,cli}` (each with `package.json`, `tsconfig.json`, `src/index.ts`, and ≥1 passing smoke unit test).
  - App skeleton: `apps/web` (minimal Next.js App Router + `GET /api/v1/health` returning `{ status: "ok", dialect: "sqlite" }` + unit test).
  - Test harnesses:
    - `packages/db/src/testing/createTestDb.ts` (in-memory `@libsql/client` `:memory:` helper).
    - `playwright.config.ts` + `tests/e2e/health.spec.ts` (ready for Playwright + Antigravity `/browser` automation).
    - `tests/evals/README.md` (placeholder contract for M2 Golden Vietnamese Prompt Eval Suite).
  - Lightweight PR-only CI: `.github/workflows/ci.yml` running `pnpm check` (`typecheck + lint + test`) on PRs only (zero cron schedules).
  - Root script `pnpm check` chaining `typecheck`, `lint`, and `test`.
- **OUT:**
  - No real DB migrations or business logic yet (M1).
  - No Live DB (`db.reiwarden.io.vn`) writes during M0.
  - No copy of legacy `.py` scripts, `neon_snapshot.json`, or Postgres SQL.
  - No Vercel production deployment required yet (local build check is sufficient for M0).

## 3. Acceptance Criteria
1. `pnpm install` succeeds cleanly with a committed `pnpm-lock.yaml`.
2. `pnpm check` (`typecheck + lint + test`) exits `0` with unit tests passing across all packages and `apps/web`.
3. `packages/db` in-memory `@libsql/client` test helper creates an isolated DB, executes a query, and closes cleanly in `< 500ms`.
4. `pnpm --filter @agent-wealth/web build` succeeds cleanly.
5. `playwright.config.ts` is valid and `tests/e2e/health.spec.ts` compiles cleanly.
6. Zero secrets committed; `.env.example` contains placeholders only.
