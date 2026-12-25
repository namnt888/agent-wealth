# TASKS — M3-S3: Vercel Schedules, Chat Webhooks, GAS Sheets & Pure TS Batch Excel

- [x] Read constitution, M3-S3 `SPEC.md`, skills, and legacy reference files
- [x] Write `PLAN.md` and `TASKS.md`
- [x] Add SQLite `AutomationRepo` (`packages/db/src/repositories/automation.ts`) and wire into `Repositories`
- [x] Copy `mbb.xlsx` & `vib.xlsx` templates and build pure TS XML cloner (`packages/integrations/src/xlsx/`)
- [x] Build GAS HTTP sync client (`packages/integrations/src/gas/`) and unit tests
- [x] Copy cleaned GAS Sheet sync to `apps/sheets-gas/`, add `deploy.sh`, and create manual-only `.github/workflows/deploy-gas.yml`
- [x] Create zero-billing VPS backup kit (`infra/vps-sqld/backup.sh` + `CRONTAB.md`)
- [x] Add Vercel Schedules config (`apps/web/vercel.json`), `cronAuth.ts`, `webhookAuth.ts`, `chatReply.ts`, cron routes, and webhook routes
- [x] Write cron, webhook, and infra/GAS verification tests
- [x] Run Postgres grep, zero-schedule grep, `bash -n`, `pnpm check`, and `pnpm --filter @agent-wealth/web build`
- [x] Commit all scoped changes on `feat/m3-cron-chatbots-sheets` and report summary
