# PLAN — M6-S6: Standalone `finance-os-vault` Export & Vision Receipt OCR Draft API

> Branch: `feat/m6-vault-decouple-and-ocr` (from `main`)

## Architecture Decisions
1. **Zero Secret Exposure in Vault Repo:**
   - `finance-os-vault` stores the API base URL and Bearer read token strictly in Obsidian `localStorage` (`finance_os_api_url`, `finance_os_api_token`) via `_views/api_client.js` — never committed in Markdown or JS files.
   - `export-vault.sh` refuses to copy `.env*`, `*.py`, `neon_snapshot.json`, `*.db`, or `*.sqlite`.
2. **Provider-Agnostic Vision Draft Router:**
   - Uses `VISION_API_URL`, `VISION_API_KEY` (or falls back to `LLM_API_KEY`), and `VISION_MODEL` env vars — zero hardcoded provider names or bank screenshot templates.
   - Validates output strictly via Zod (`OcrDraftSchema`: `amount`, `direction`, `merchant`, `occurredAt`, `sourceAccountHint`, `targetAccountHint`, `sourceStk`, `targetStk`, `confidence`, `notes`).
   - Internal transfer matching runs deterministically in TypeScript against active SQLite `accounts` (comparing normalized digits / last-4 STK suffixes) inside the API route.
   - Returns **`confirm: false`** unconditionally; never calls `submitTxn`.
3. **Image Idempotency & Input Guards:**
   - Accepts JSON `{ imageBase64, mimeType, fileName? }` (MIME allowlist: `image/jpeg`, `image/png`, `image/webp`; decoded bytes ≤ 4 MB).
   - Computes SHA-256 hex digest of raw image bytes for `imageHash` idempotency tracking (backed by an existing table or additive in-process TTL + optional `ocr_drafts` metadata if approved — do NOT add unsolicited DB migrations; use bounded LRU cache + return `imageHash` so client can deduplicate).

## Strict File Ownership
- `infra/finance-os-vault/export-vault.sh`
- `infra/finance-os-vault/README.md` (append standalone repo init steps)
- `packages/llm/src/vision.ts`
- `packages/llm/src/vision.test.ts`
- `packages/llm/src/index.ts` (export vision helpers)
- `apps/web/src/app/api/v1/ocr/draft/route.ts`
- `apps/web/src/app/api/v1/ocr/draft/route.test.ts`
- `.env.example` & `infra/vercel/env.vercel.template` (optional `VISION_*` placeholders documented)
