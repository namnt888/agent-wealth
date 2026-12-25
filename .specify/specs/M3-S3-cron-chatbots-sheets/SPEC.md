# SPEC — M3-S3: Vercel Crons, Chat Webhooks, GAS Sheets & TS Batch Excel

> Depends on **M2-S2** passing review gate.

## Goal
Migrate legacy scheduled GitHub Actions to **Vercel Schedules** + zero-billing **VPS crontab**, move Telegram/Discord chatbots to HMAC-verified Next.js webhook routes on Vercel, copy stable GAS Sheet sync into `apps/sheets-gas`, and port `batch_xlsx.py` to pure TypeScript (`packages/integrations`).

## Scope IN
- Vercel Schedules (`CRON_SECRET` Bearer auth, idempotent handlers):
  - `POST /api/cron/monthly-automation`
  - `POST /api/cron/services-autopay`
  - `POST /api/cron/services-member-split`
- Zero-billing VPS backup kit (`infra/vps-sqld/backup.sh` + crontab doc: nightly `sqld` → Turso Cloud warm-standby).
- Chat webhooks (`apps/web/src/app/api/webhooks/{telegram,discord}/route.ts`): HMAC/Ed25519 signature verification, timestamp guard, calls `packages/llm` + `packages/domain`.
- `apps/sheets-gas/`: cleaned copy of legacy `scripts/sheet-sync/` (`Code.js`, `FinanceCommon.js`, `people/`, `bank/`) + manual `workflow_dispatch`-only deploy workflow.
- `packages/integrations/`: GAS HTTP sync client + pure TS `.xlsx` XML template cloner (`jszip` + `fast-xml-parser`) preserving 100% styles/dropdowns from `templates/mbb.xlsx` and `templates/vib.xlsx`.

## Exit Criteria & Review Gate
- Unit tests verify cron `CRON_SECRET` rejection (401), webhook signature rejection (401), idempotency, and `.xlsx` XML output integrity.
- Live test sync against Tuấn's Google Sheet (`2026-12`) creates test row, verifies via `gsheets`, deletes & cleans back to exact baseline (`0` residual rows).
- Zero scheduled GitHub Actions workflows in `.github/workflows/`.
- Branch `feat/m3-cron-chatbots-sheets` → **STOP FOR REVIEW**.
