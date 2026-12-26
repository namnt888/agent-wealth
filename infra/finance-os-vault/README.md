# `finance-os-vault` — Decoupled Obsidian Vault Blueprint

Keep Obsidian sync ultra-light across macOS & iPadOS: **zero `node_modules/`, zero backend code, zero `sync_snapshot.py`, and zero `neon_snapshot.json`.**

## Target Repository Layout
```text
finance-os-vault/
├── dashboards/
│   ├── _views/
│   │   ├── api_client.js          # Copied from infra/finance-os-vault/_views/api_client.js
│   │   ├── accounts_cards.js      # Migrated from legacy dashboards/_views/
│   │   ├── entity_txns.js
│   │   ├── volunteer_cashback.js
│   │   ├── batch_excel.js
│   │   ├── yield_overview.js
│   │   └── ui_components.js
│   └── *.md                       # Command Center, Cards, People, Yield notes
├── accounts/
└── people/
```

## One-Time Setup on Each Device (Mac / iPad)
In Obsidian DevTools Console (or a local setup DataviewJS snippet):
```js
localStorage.setItem("FINANCE_OS_API_BASE", "https://<your-vercel-domain>");
localStorage.setItem("FINANCE_OS_READ_TOKEN", "<API_READ_TOKEN>");
```
- **Never** commit `API_READ_TOKEN` into the vault Markdown or JS files.
- Always use a **read-scoped** token (`API_READ_TOKEN`), never `API_WRITE_TOKEN`.

## Wiring a DataviewJS View
Replace any legacy read of `dashboards/_data/neon_snapshot.json`:
```js
const clientSrc = await app.vault.adapter.read("dashboards/_views/api_client.js");
new Function(clientSrc)();

const { data, fromCache, badgeText } = await globalThis.FinanceOsApiClient.fetchViewsBootstrap({
  container: dv.container,
});
```

## Offline Behavior
- Every successful `GET /api/v1/views/bootstrap` response is cached in `localStorage` under `finance_os_bootstrap_cache_v1`.
- When offline or when the API returns a non-2xx status, `_views/api_client.js` returns the cached payload and prepends an amber badge:
  `Offline cache — <YYYY-MM-DD HH:mm:ss UTC>`.
- If offline with no cached payload, it throws an explicit error instead of displaying fabricated numbers.

## Standalone Repo Export (`export-vault.sh`)
```bash
# 1. Xem trước file sẽ copy (read-only)
./infra/finance-os-vault/export-vault.sh --dry-run --target ../finance-os-vault

# 2. Export thật & khởi tạo git repo riêng cho Mac/iPad sync
./infra/finance-os-vault/export-vault.sh --target ../finance-os-vault
cd ../finance-os-vault && git init && git add . && git commit -m "init: decoupled Obsidian vault"
```
Script tự động loại bỏ `*.py`, `neon_snapshot.json`, `_data/`, `.env*`, `*.db`, `*.sqlite*`, và `*.pdf`.
