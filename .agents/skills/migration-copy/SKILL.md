---
name: migration-copy
description: Strict whitelist/blacklist when referencing or copying assets from the legacy read-only repo finance-manage-ag into agent-wealth.
---

# Migration Copy Guardrails

**Legacy repo (READ-ONLY — NEVER edit):** `/Users/rei/Documents/github2027/finance-manage-ag`

## Allowed Whitelist (Copy & Clean)
- `database/d1/01_schema.sql` → `packages/db/migrations/` *(verify zero Postgres syntax)*
- `scripts/sheet-sync/` (`Code.js`, `FinanceCommon.js`, `people/`, `bank/`, `appsscript.json`) → `apps/sheets-gas/`
- `batches/templates/*.xlsx` (`mbb.xlsx`, `vib.xlsx`) → `packages/integrations/templates/`
- `apps/web/src/**` + Tailwind config (`finledger-web` existing React UI) → `apps/web/src/` *(preserve existing UI layout/components; ONLY rewire API client to new Next.js `/api/v1/*` routes — do NOT rebuild UI from scratch)*
- `dashboards/_views/*.js` + `dashboards/*.md` + `accounts/` + `people/` → **separate repo `finance-os-vault`** *(replace `neon_snapshot.json` reads with `_views/api_client.js`)*

## Reference Only (Rewrite Cleanly in Strict TypeScript)
- `scripts/fin_cli/*` → `packages/domain`, `packages/db`, `packages/cli`
- `bridges/cloudflare-worker/src/*` → `apps/web/src/app/api/**`, `packages/mcp`, `packages/llm`
- `scripts/batch_xlsx.py` → `packages/integrations/src/xlsx/`

## Strict Blacklist (NEVER Copy)
- `scripts/neon_cli.py` and any `.py` scripts
- `dashboards/_data/neon_snapshot.json`
- `database/schema/` and `database/functions/` (legacy Postgres SQL)
- Legacy overlapping root markdown files (`ARCHITECTURE.md`, `HANDOVER-MEMORY.md`, `MASTER-PLAN.md`, `NEXT-ACTION-PLAN.md`, `GEMINI.md`, `LOCAL-AGENT.md`)
- `.env.local` or any credential/token/secret
- `.kiro/`, `.codewhale/`, `Users/`, `reports/`
