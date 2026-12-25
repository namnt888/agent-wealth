# SPEC — M4-S4: Next.js PWA Frontend, Playwright E2E & Decoupled Obsidian Vault

> Depends on **M2-S2** and **M3-S3** passing review gates.

## Goal
Keep 100% of the existing user interfaces intact (do NOT redesign or rebuild UI screens from scratch):
1. Port the existing `finledger-web` React/Tailwind UI (`/Users/rei/Documents/github2027/finance-manage-ag/apps/web/src/`) into `apps/web` and **only rewire its API client layer** to the new Next.js `/api/v1/*` & `/api/v1/intent` endpoints, verified end-to-end with Playwright + Antigravity `/browser`.
2. Decouple the existing Obsidian DataviewJS UI (`dashboards/` + `dashboards/_views/*.js`) into a separate `finance-os-vault` repo powered by live `/api/v1/views/bootstrap` via `_views/api_client.js` (removing `neon_snapshot.json` and `sync_snapshot.py` forever).

## Scope IN
- **Rewire existing `finledger-web` UI (NO ground-up UI redesign):**
  - Copy existing React components/screens/Tailwind styles from `/Users/rei/Documents/github2027/finance-manage-ag/apps/web/src/` into `apps/web/src/`.
  - Replace legacy Worker/direct fetch calls with typed client calls to `/api/v1/*` and `/api/v1/intent`.
  - Keep existing UI behavior while ensuring credit card `available_balance`, zero-cashback on cancelled/refunded rows, and `Real - DB` reconciliation sign render cleanly.
- Auth session cookie (HttpOnly) + CSP header + mobile-first responsive preservation.
- `tests/e2e/`: Playwright tests covering auth guard, Quick Add, Balances, Audit ambiguity flow, Refund display (`0` cashback), and Alias Manager across **desktop (`1280×800`) + mobile (`390×844`)** viewports against the preserved UI.
- Separate `finance-os-vault` repo blueprint & `_views/api_client.js` (~50 lines: Bearer fetch + `localStorage` offline fallback with `Offline cache — <timestamp>` badge).

## Exit Criteria & Review Gate
- `pnpm check` + `pnpm test:e2e` green on both desktop and mobile viewports.
- Antigravity `/browser` subagent visual check confirms clean mobile & desktop layout and zero console errors.
- Obsidian vault loads live data from Vercel API with zero `neon_snapshot.json` file.
- Branch `feat/m4-web-fe-vault-playwright` → **STOP FOR REVIEW**.
