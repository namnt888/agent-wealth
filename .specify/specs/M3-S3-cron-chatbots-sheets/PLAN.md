# PLAN — M3-S3: Vercel Schedules, Chat Webhooks, GAS Sheets & Pure TS Batch Excel

> Branch: `feat/m3-cron-chatbots-sheets`
> Depends on: M2-S2 passing review gate
> Legacy repo `/Users/rei/Documents/github2027/finance-manage-ag` is **strictly read-only**.

## Architecture

1. **SQLite Automation Repository (`packages/db/src/repositories/automation.ts`)**
   - Pure SQLite/libSQL dialect (`?` placeholders, `datetime('now')`, `substr(...)`, `date(..., '+1 month')`).
   - Owns system settings (`deploy_configs` `system_settings_v1`), deploy configs, services, subscriptions (due-slot queries & `next_due` advancement), monthly note existence checks, person sheet configs/transactions, and bank mappings.

2. **Pure TS Batch Excel Template Cloner & GAS HTTP Client (`packages/integrations`)**
   - `src/xlsx/`: `JSZip` + `fast-xml-parser` (`preserveOrder: true`) byte-preserving cloner for `templates/mbb.xlsx` and `templates/vib.xlsx` (styles `s="..."`, `<x14:dataValidations>`, `<hyperlinks>`, rich-text `<si><r>` shared strings, auxiliary lookup sheets).
   - `src/gas/`: Typed HTTP client with 3–30s clamped timeout, 64 KiB bounded JSON read, zero automatic retries (anti-loop invariant), v32/v35 `BATCH_PRUNE` health gate, Vietnam timestamp formatting (UTC+7 without Postgres `AT TIME ZONE`), and zero-cashback enforcement for refund/cancelled records.

3. **GAS Sheet Sync (`apps/sheets-gas/`) & Manual Deploy Workflow**
   - Cleaned copy of legacy `scripts/sheet-sync/` (`Code.js`, `FinanceCommon.js`, `appsscript.json`, `people/*`, `bank/*`, `DEPLOYMENT.md`).
   - `apps/sheets-gas/deploy.sh` targeting `apps/sheets-gas/`.
   - `.github/workflows/deploy-gas.yml` strictly `workflow_dispatch`-only (zero scheduled or push-triggered GAS deploys).

4. **Zero-Billing VPS Backup Kit (`infra/vps-sqld/`)**
   - `backup.sh`: online `sqlite3 .backup`, `PRAGMA integrity_check`, SQL dump + SHA-256 manifest + gzip + retention pruning + optional warm-standby Turso Cloud sync with primary-URL overwrite guard + `--dry-run`.
   - `CRONTAB.md`: crontab setup replacing legacy `.github/workflows/turso-backup.yml`.

5. **Vercel Schedules & Chatbot Webhooks (`apps/web`)**
   - `apps/web/vercel.json`: `"schedules"` (not legacy `"crons"`) in `Asia/Ho_Chi_Minh`.
   - `POST /api/cron/monthly-automation`, `POST /api/cron/services-autopay`, `POST /api/cron/services-member-split` — fail-closed `CRON_SECRET` Bearer auth (`timingSafeEqual` on SHA-256), `finance_idempotency` tracking.
   - `POST /api/webhooks/telegram` — fail-closed secret token / HMAC-SHA256 + timestamp freshness guard + `update_id` deduplication.
   - `POST /api/webhooks/discord` — fail-closed Web Crypto Ed25519 signature + timestamp freshness guard + `PING` ack + `interaction.id` deduplication.
   - Both webhooks route commands through `@agent-wealth/llm` + `@agent-wealth/domain` (writes execute in `dryRun: true` preview mode).

## File Ownership

| Area | Files |
| --- | --- |
| Spec-Kit | `.specify/specs/M3-S3-cron-chatbots-sheets/{PLAN,TASKS}.md` |
| DB Repo | `packages/db/src/repositories/{automation.ts,index.ts,repositories.test.ts}` |
| Integrations | `packages/integrations/{package.json,templates/*.xlsx,src/index.ts,src/xlsx/*,src/gas/*,src/infra.test.ts}` |
| GAS Sheets | `apps/sheets-gas/**`, `.github/workflows/deploy-gas.yml`, `biome.json` |
| VPS Backup | `infra/vps-sqld/{backup.sh,CRONTAB.md}` |
| Web Routes | `apps/web/{package.json,next.config.ts,vercel.json}`, `apps/web/src/lib/{cronAuth,webhookAuth,chatReply,rateLimit}.ts`, `apps/web/src/app/api/cron/**`, `apps/web/src/app/api/webhooks/**` |
| Docs/Env | `.env.example`, `infra/vercel/README.md` |

## Security & Invariant Gates

- Fail-closed auth on all cron (`CRON_SECRET`) and webhook (`TELEGRAM_WEBHOOK_SECRET`, `DISCORD_PUBLIC_KEY`) routes → `401`.
- Timestamp replay guard (`[-300s, +60s]` skew) on webhooks.
- Zero Postgres syntax (`unnest`, `::uuid`, `::text`, `ILIKE`, `AT TIME ZONE`, `ANY(...)`).
- Zero scheduled GitHub Actions workflows in `.github/workflows/`.
- Integer VND math (`Math.round`), append-only ledger, refund/cancelled = `0` cashback.
- Never write to Live DB (`db.reiwarden.io.vn`), never read/commit `.env*` secrets, never merge/push to `main`.

## Verification Matrix

- `packages/db`: SQLite automation repo unit tests.
- `packages/integrations`: Real `mbb.xlsx`/`vib.xlsx` round-trip XML/style/validation/hyperlink tests + GAS client tests (including mocked `Tuấn` `2026-12` roundtrip) + infra/GAS syntax/workflow tests.
- `apps/web`: Cron auth/idempotency/services tests + Telegram HMAC/secret/replay & Discord Ed25519/PING/command tests.
- Global: Postgres grep check, zero-schedule workflow grep check, `bash -n`, `pnpm check && pnpm --filter @agent-wealth/web build`.
