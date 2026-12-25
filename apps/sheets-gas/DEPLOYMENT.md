# GAS Sheet Sync Deployment (`apps/sheets-gas`)

Cleaned copy of the stable v40 Apps Script split layout (`Code.js`, `FinanceCommon.js`, `appsscript.json`, plus domain modules under `people/` and `bank/`).

## Domain Split

- **People targets (`Tuấn`, `Lâm`, `My`, `Thảo`):** `Code.js` + `FinanceCommon.js` + `people/*.js` + `appsscript.json`
- **Bank targets (`MBB`, `VIB`, `VPB`):** `Code.js` + `FinanceCommon.js` + `bank/*.js` + `appsscript.json`

`apps/sheets-gas/deploy.sh` replaces the full remote file set via the Apps Script API before creating a version and updating the existing Web App deployment ID, so people projects never retain bank files and vice versa.

## Manual Deployment (Zero Push/Schedule Billing)

GitHub Actions deploys strictly via manual `workflow_dispatch` in `.github/workflows/deploy-gas.yml`:

- Inputs: `target_group` (`people` | `bank`), `target` (`Tuấn` | `Lâm` | `My` | `Thảo` | `MBB` | `VIB` | `VPB` | `ALL`), optional `script_id` and `deployment_id` overrides.
- Local execution:

```bash
bash apps/sheets-gas/deploy.sh "<target>" "<script_id>" "<deployment_id>" "$(git rev-parse HEAD)"
```

Uses `CLASP_CREDENTIALS_JSON` (or `~/.clasprc.json` locally) written to a `0600` temp file removed on exit. Never commit `.clasprc.json` or `.clasp.json`.

## Shared Secret (Optional)

When Script Property `SHEET_SHARED_SECRET` is configured in Apps Script, callers must send matching `shared_secret` in the JSON body (configured server-side via `GAS_SHEET_SHARED_SECRET` in Vercel Secrets).

## Health Check

`GET https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec` must return:

```json
{
  "status": "ok",
  "version": 40,
  "features": ["FULL_SYNC", "FULL_SYNC_YEAR", "BATCH_SYNC", "BATCH_PRUNE"]
}
```
