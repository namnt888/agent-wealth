# `agent-wealth` — Finance OS v2

Hệ thống quản lý tài chính cá nhân & cashback thẻ tín dụng viết mới 100% bằng TypeScript strict, SQLite/libSQL (VPS `sqld`), triển khai duy nhất trên **Vercel** (`https://agent-wealth.vercel.app`, region `sin1`).

- **Single Vercel Deployment:** `apps/web` (Next.js App Router — PWA UI, Telegram Mini App, `/api/v1/*`, `/api/mcp`, `/api/cron/*`, `/api/webhooks/*`)
- **Primary DB:** Self-hosted VPS `sqld` (`https://db.reiwarden.io.vn`) qua `@libsql/client`
- **MCP cho OpenClaw / Agent:** 15 tool typed (`packages/mcp/bin/fin-mcp.mjs`, zero raw SQL, zero shell exec)
- **Chat gọn 3 kênh:** `#agent` (full CRUD), `#alerts`, `#tasks` trên Discord & Telegram Forum
- **Auto-Capture miễn phí (M5):** Gmail GAS (`apps/gmail-capture-gas/`) + Android Kotlin `NotificationListenerService` (`apps/android-noti-bridge/`)
- **Vision OCR Draft (M6):** `POST /api/v1/ocr/draft` (luôn `confirm: false` + khớp STK chuyển khoản nội bộ)
- **Obsidian Vault:** Tách độc lập qua `infra/finance-os-vault/export-vault.sh`

## 1. Chỉ 1 file `.env.local` duy nhất

```bash
# Tạo file .env.local (đã gitignore) từ mẫu gọn 2 biến mới + biến cũ
cp .env.example .env.local
```

Điền **`CRON_SECRET`** (`openssl rand -hex 32`), **`AI_API_KEY`** *(tuỳ chọn, cho OCR ảnh NVIDIA NIM)*, rồi paste thẳng các biến cũ từ `finance-manage-ag/.env.local`. Code hỗ trợ cả tên mới rõ nghĩa (`VPS_SQLD_URL` / `VPS_SQLD_AUTH_TOKEN`) lẫn tên cũ (`TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` / `BRIDGE_API_TOKEN`).

## 2. Chạy Local

```bash
pnpm install
pnpm dev
```

Mở `http://localhost:3000` (health check: `http://localhost:3000/api/v1/health`).

## 3. Đẩy Env & Deploy lên Vercel Production

```bash
# Đẩy toàn bộ biến khác trống từ .env.local lên Vercel Production (Secret)
./infra/vercel/sync-vercel-env.sh

# Redeploy production để nhận biến mới (hoặc bấm Redeploy trên Vercel Dashboard)
npx --yes vercel@latest --prod --scope nam-nguyens-projects-15c24fdf
```

## 4. Kiểm thử & Tiện ích

```bash
pnpm check                        # Typecheck + Biome lint + toàn bộ unit/integration test
pnpm test:e2e                     # Playwright E2E (desktop + mobile)
node scripts/discord-setup.mjs    # Đăng ký 10 slash command Discord (thêm --dry-run để xem trước)
```

## Tài liệu chi tiết

| Tài liệu | Nội dung |
|---|---|
| [docs/DB-VIEWER-DBEAVER-GUIDE.md](docs/DB-VIEWER-DBEAVER-GUIDE.md) | Mở VPS `sqld` bằng DBeaver / Outerbase Studio & chống nhầm token VPS/Backup |
| [docs/AGENT-MCP-CONFIG.md](docs/AGENT-MCP-CONFIG.md) | Kết nối 15 tool MCP cho OpenClaw / agent local |
| [infra/vercel/README.md](infra/vercel/README.md) | Bảo mật, rate limit, Vercel Schedules & webhook |
| [infra/finance-os-vault/README.md](infra/finance-os-vault/README.md) | Export Obsidian vault độc lập |
| [.specify/ROADMAP.md](.specify/ROADMAP.md) | Spec-Kit roadmap M0 → M6 |
