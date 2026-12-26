# SPEC — M6-S6: Standalone `finance-os-vault` Export & Vision Receipt OCR Draft API

> Depends on **M4-S4** (`infra/finance-os-vault/_views/api_client.js` and `/api/v1/views/bootstrap`).

## Goal
1. **Standalone `finance-os-vault` Packaging:** Provide a repeatable, read-only migration script and clean vault kit inside `infra/finance-os-vault/` that copies existing Obsidian DataviewJS dashboards & `_views/*.js` from the legacy vault, swaps every `neon_snapshot.json` reference to live `_views/api_client.js` (`GET /api/v1/views/bootstrap` + `localStorage` offline fallback badge), and strips all Python scripts / secret tokens so the vault can live in its own dedicated git repository synced across macOS & iPadOS.
2. **Vision Receipt & Bank Screenshot Draft Route (`POST /api/v1/ocr/draft`):** Port Sprint 8 vision intelligence cleanly into TypeScript: accept a base64 receipt or bank transfer screenshot, extract structured draft fields via multimodal LLM (provider-agnostic via env), match account numbers (STK) against SQLite `accounts` to detect internal transfers, enforce image SHA-256 idempotency, and **always return a draft preview (`confirm: false`)** — never auto-posting transactions from an image.

## Scope IN
- `infra/finance-os-vault/export-vault.sh`: Safe export script copying Markdown dashboards & `_views/*.js` from legacy repo (read-only) into a target vault directory, excluding `neon_snapshot.json`, `.py`, `.env*`, and secrets.
- `infra/finance-os-vault/test/apiClientParity.test.ts` (or `apps/web/src/lib/vaultExport.test.ts`): Verifies exported `_views/` has zero references to `neon_snapshot.json`, `sync_snapshot.py`, or hardcoded bearer tokens.
- `packages/llm/src/vision.ts` + unit tests: Provider-agnostic multimodal extraction contract (Zod schema `OcrDraftResultSchema`), strict STK internal-transfer matcher (no hardcoded bank layouts), and SHA-256 image fingerprint helper.
- `apps/web/src/app/api/v1/ocr/draft/route.ts` + route tests: Bearer-protected (`read` or `write` scope; rate-limit bucket `intent`), validates max image size (≤ 4 MB) and MIME allowlist (`image/jpeg`, `image/png`, `image/webp`), checks duplicate SHA-256 draft fingerprint in-session/DB cache, returns `{ draft, isInternalTransfer, matchedAccount, duplicateImage, confirm: false }`.

## Scope OUT
- Auto-writing `transactions` directly from OCR images (always requires explicit user approval via `POST /api/v1/txns`).
- Hardcoding specific bank screenshot layouts or vendor API keys.
- Creating/pushing a new remote GitHub repository automatically without user action.

## Exit Criteria & Review Gate
- `POST /api/v1/ocr/draft` tests pass: unauthenticated → `401`, oversized/invalid MIME → `400`, valid image → Zod-validated draft preview (`confirm: false`), internal STK match detected deterministically, repeated image hash flagged `duplicateImage: true`.
- `export-vault.sh` runs cleanly in `--dry-run` mode and never modifies the legacy repo.
- `pnpm check && pnpm --filter @agent-wealth/web build` exits `0` (0 errors, 0 warnings).
- Branch `feat/m6-vault-decouple-and-ocr` pushed for PR review (**NO auto-merge to `main`**).
