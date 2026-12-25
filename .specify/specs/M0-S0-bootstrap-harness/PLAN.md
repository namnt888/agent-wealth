# PLAN — M0-S0: Bootstrap Monorepo & Verification Harness

Based on [SPEC.md](SPEC.md) and [constitution.md](../../constitution.md).

## 1. Architecture Decisions
- **Package Manager:** `pnpm` (v10+, `workspace:*` internal links).
- **Task Runner:** `Turborepo` (`turbo.json` with cached `typecheck`, `lint`, `test`, `build`).
- **TypeScript:** Strict mode (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: false` for pragmatic Next/Zod ergonomics, `moduleResolution: "bundler"`).
- **Lint/Format:** Biome (`biome.json`) — single fast binary for both lint & format (zero ESLint plugin sprawl).
- **Unit & Integration Tests:** `Vitest` (`vitest.config.ts` / per-package scripts).
- **DB Test Harness:** `@libsql/client` pointing to `url: ":memory:"` (fast, zero network, identical SQLite/libSQL engine as VPS `sqld`).
- **Web + API Target:** `apps/web` using Next.js App Router (TypeScript) — single Vercel deployment target.
- **Browser E2E:** `@playwright/test` (`playwright.config.ts` configured for `desktop` + `mobile` viewports against local `http://127.0.0.1:3000`).
- **CI Billing Guard:** `.github/workflows/ci.yml` triggers ONLY on `pull_request` (and manual `workflow_dispatch`), zero `schedule:` blocks.

## 2. Owned Files
- Root: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `turbo.json`, `tsconfig.base.json`, `biome.json`, `playwright.config.ts`, `.env.example`
- Packages: `packages/{domain,db,llm,mcp,integrations,cli}/**`
- App: `apps/web/**`
- Tests: `tests/e2e/health.spec.ts`, `tests/evals/README.md`
- CI: `.github/workflows/ci.yml`

## 3. Verification Commands
```bash
pnpm install
pnpm check
pnpm --filter @agent-wealth/web build
pnpm exec playwright test --list
```
*(Plus live check for zero Postgres syntax / secrets before stopping for review.)*
