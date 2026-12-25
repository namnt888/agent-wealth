# SPEC — M4-S4: Next.js PWA Frontend, Playwright E2E & Decoupled Obsidian Vault

> Depends on **M2-S2** and **M3-S3** passing review gates.

## Goal
Ship the mobile-first Next.js PWA UI (`apps/web`), prove every user flow with Playwright E2E + Antigravity `/browser` visual verification, and decouple Obsidian UI into `finance-os-vault` powered by live `/api/v1/views/bootstrap` (removing `neon_snapshot.json` and `sync_snapshot.py` forever).

## Scope IN
- `apps/web/src/app/**` UI pages:
  - Quick Add bar (natural Vietnamese input → `/api/v1/intent` → instant receipt card).
  - Balances & Accounts (bank vs credit card separation; `available_balance` accuracy).
  - Card Cashback & Cap Tracker (zero cashback on cancelled/refunded/waiting_refund).
  - Reconcile / Balance Audit screen (exact `Real - DB` sign + ambiguity picker).
  - Alias Manager (`list` / `set` / `resolve`).
- Auth session cookie (HttpOnly) + CSP header + mobile-first responsive layout.
- `tests/e2e/`: Playwright tests covering auth guard, Quick Add, Balances, Audit ambiguity flow, Refund display (`0` cashback), and Alias Manager across **desktop (`1280×800`) + mobile (`390×844`)** viewports.
- Separate `finance-os-vault` repo blueprint & `_views/api_client.js` (~50 lines: Bearer fetch + `localStorage` offline fallback with `Offline cache — <timestamp>` badge).

## Exit Criteria & Review Gate
- `pnpm check` + `pnpm test:e2e` green on both desktop and mobile viewports.
- Antigravity `/browser` subagent visual check confirms clean mobile & desktop layout and zero console errors.
- Obsidian vault loads live data from Vercel API with zero `neon_snapshot.json` file.
- Branch `feat/m4-web-fe-vault-playwright` → **STOP FOR REVIEW**.
