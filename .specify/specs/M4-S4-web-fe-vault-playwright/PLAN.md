# PLAN — M4-S4: Next.js PWA Frontend (`finledger-web` Port), HttpOnly Session Auth, Obsidian Vault & Playwright E2E

> Branch: `feat/m4-web-fe-vault-playwright`
> Depends on: **M2-S2** and **M3-S3**

## Architecture Decisions
1. **Zero UI Redesign:** Copy the entire legacy `finledger-web` React/Tailwind UI from `/Users/rei/Documents/github2027/finance-manage-ag/apps/web/src/` into `apps/web/src/` with identical Tailwind tokens (`tailwind.config.ts`) and CSS (`globals.css`).
2. **Next.js App Router Integration:**
   - Mount `<App />` via a client-only hydration wrapper (`FinLedgerClientRoot.tsx`) inside catch-all route `apps/web/src/app/[[...slug]]/page.tsx` so clean slug URLs (`/overview`, `/services`, `/batches`, `/settings`, `/card/:slug`, `/bank/:slug`, `/person/:slug`) work directly on reload with zero SSR hydration warnings.
   - Rewire `financeApi.ts` strictly to same-origin `/api/v1/*` and `/api/v1/intent` routes (zero `import.meta.env.VITE_*`, zero legacy Worker URLs).
3. **Auth & Security Boundaries:**
   - Preserve constant-time `Authorization: Bearer <token>` authentication for CLI, MCP, and Obsidian.
   - Add stateless HMAC-SHA256 signed HttpOnly session cookie (`aw_session`) via `/api/v1/auth/session` (`GET`, `POST`, `DELETE`) so the Web FE never stores API tokens in `localStorage`.
   - Expand `apps/web/src/proxy.ts` to apply CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` across all app and API routes (keeping `Cache-Control: no-store` on `/api/*`).
4. **Domain Invariants in UI:**
   - Credit card `available_balance` is rendered verbatim from `v_account_available_balance` (never computed as `credit_limit - own_balance`).
   - Cancelled / `waiting_refund` / `refunded` rows render `0 ₫` cashback (`0%`), `profit = 0`, and `finalPrice = originalAmount`.
   - Reconciliation audit preserves exact server `delta = real - db` sign and resolves `AMBIGUOUS_MATCH` by prompting the user to pick one candidate and saving via `POST /api/v1/aliases`.
5. **Decoupled Obsidian Vault:**
   - Blueprint lives in `infra/finance-os-vault/` with `_views/api_client.js` (Bearer fetch to `/api/v1/views/bootstrap` + `localStorage` offline fallback badge `Offline cache — <timestamp>`).
   - Zero `neon_snapshot.json` or `sync_snapshot.py`.
6. **Playwright E2E Verification:**
   - Isolated local SQLite file (`tmp/e2e-finance.sqlite`) seeded deterministically by `tests/e2e/setup/start-e2e-server.mjs` — NEVER touches `db.reiwarden.io.vn`.
   - Full suite runs on both `desktop` (`1280×800`) and `mobile` (`390×844`) viewports with zero console/page errors.

## Strict File Ownership
- `packages/domain/src/services/buildViewsBootstrap.ts` (additive `people` field)
- `apps/web/src/lib/auth.ts`, `apps/web/src/proxy.ts`, `apps/web/src/app/api/v1/auth/session/*`
- `apps/web/package.json`, `apps/web/tailwind.config.ts`, `apps/web/postcss.config.mjs`, `apps/web/public/manifest.json`
- `apps/web/src/app/layout.tsx`, `apps/web/src/app/globals.css`, `apps/web/src/app/[[...slug]]/page.tsx`
- `apps/web/src/{App.tsx,components/**,data/**,hooks/**,services/**,types/**,utils/**}`
- `infra/finance-os-vault/{README.md,_views/api_client.js}`
- `playwright.config.ts`, `tests/e2e/setup/start-e2e-server.mjs`, `tests/e2e/finledger.spec.ts`
- `.env.example` (add `SESSION_SECRET` placeholder)
