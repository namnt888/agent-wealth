# Vercel API Gateway — Firewall, Rate Limiting & Secrets

This document defines the deployment security posture for `apps/web` (`agent-wealth` Next.js App Router API Gateway) on Vercel.

- **Production URL:** `https://agent-wealth.vercel.app` (region `sin1`, project ID `prj_BA8qpFolGyylw0hvYwASimFQ1CF9`)
- **Env Settings Dashboard:** `https://vercel.com/nam-nguyens-projects-15c24fdf/agent-wealth/settings/environment-variables`
- **Local Env Helper:** Copy `infra/vercel/env.vercel.template` to `.env.vercel.local` (gitignored), fill real secrets, then run `./infra/vercel/sync-vercel-env.sh`.

## Required Secret Environment Variables

Configure these in **Vercel Project Settings → Environment Variables** (Secret scope). Never commit real values or read `.env*` into agent prompts. See `.env.example` for placeholders:

| Variable                  | Purpose                                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `LIBSQL_URL`              | Self-hosted VPS `sqld` primary URL (SQLite/libSQL dialect only).                                   |
| `LIBSQL_AUTH_TOKEN`       | Auth token for VPS `sqld`.                                                                         |
| `API_READ_TOKEN`          | Scoped Bearer token for read-only callers (Obsidian vault, read MCP, dashboards).                  |
| `API_WRITE_TOKEN`         | Scoped Bearer token granting `read` + `write` access (CLI, write MCP).                             |
| `CRON_SECRET`             | Bearer secret for `/api/cron/*` Vercel Schedules (M3).                                             |
| `LLM_API_KEY`             | API key for 1-shot structured output intent extraction (optional if using Vercel AI Gateway OIDC). |
| `GAS_WEB_APP_URL`         | Google Apps Script sheet sync Web App URL (M3).                                                    |
| `GAS_SHEET_SHARED_SECRET` | Optional shared secret sent in `shared_secret` body field to GAS Web Apps (M3).                    |
| `TELEGRAM_WEBHOOK_SECRET` | Secret token / HMAC key for Telegram webhook verification (M3).                                    |
| `TELEGRAM_BOT_TOKEN`      | Telegram Bot API token for outbound replies (M3).                                                  |
| `DISCORD_PUBLIC_KEY`      | Ed25519 public key for Discord webhook verification (M3).                                          |

## Auth Boundaries

- **Fail-closed Bearer Auth:** Every `/api/v1/*` route (except public `/api/v1/health`) and `/api/mcp` requires `Authorization: Bearer <token>`. Missing tokens or unconfigured server env return `401 UNAUTHORIZED`.
- **Cron Schedules (`CRON_SECRET`):** Every `/api/cron/*` route requires `Authorization: Bearer <CRON_SECRET>` verified via SHA-256 + `crypto.timingSafeEqual`. Unconfigured `CRON_SECRET` fails closed with `401`.
- **Chat Webhooks:** `/api/webhooks/telegram` verifies `X-Telegram-Bot-Api-Secret-Token` or HMAC-SHA256 `X-Webhook-Signature` (+ timestamp replay guard `[-300s, +60s]`); `/api/webhooks/discord` verifies Web Crypto Ed25519 signatures over `${timestamp}${rawBody}` (+ timestamp replay guard). Both fail closed with `401`.
- **Least Privilege:** `API_READ_TOKEN` can call only read routes and read-only MCP tools; mutating REST routes return `403 FORBIDDEN`, mutating MCP tools return JSON-RPC `-32003`, and mutating `/api/v1/intent` prompts return `403 FORBIDDEN`.
- **Constant-Time Verification:** Token comparison hashes both sides with SHA-256 and compares via `crypto.timingSafeEqual`.
- **Token Rotation:** Rotate `API_READ_TOKEN` / `API_WRITE_TOKEN` quarterly in Vercel Secrets and re-provision CLI / Obsidian / MCP clients.

## Rate Limiting & Vercel Firewall Rules

The API gateway applies per-token / per-IP in-memory limits in `apps/web/src/lib/rateLimit.ts`:

| Route Group                                                                             | Bucket    | App Limit (per 60s) | Recommended Vercel WAF Rule                       |
| --------------------------------------------------------------------------------------- | --------- | ------------------: | ------------------------------------------------- |
| `/api/v1/balances`, `/debts`, `/cashback`, `/views/bootstrap`, `GET /txns`              | `read`    |                 120 | Fixed window 300 req / 60s per IP                 |
| `POST /api/v1/txns`, `PATCH/DELETE /api/v1/txns/*`, `/refunds/confirm`, `POST /aliases` | `write`   |                  60 | Fixed window 120 req / 60s per IP                 |
| `POST /api/v1/intent`                                                                   | `intent`  |                  30 | Fixed window 60 req / 60s per IP (LLM cost guard) |
| `POST /api/mcp`                                                                         | `mcp`     |                 120 | Fixed window 240 req / 60s per IP                 |
| `POST /api/cron/*`                                                                      | `cron`    |                  30 | Fixed window 60 req / 60s per IP                  |
| `POST /api/webhooks/{telegram,discord}`                                                 | `webhook` |                 120 | Fixed window 240 req / 60s per IP                 |

## Vercel Schedules (`apps/web/vercel.json`)

Scheduled automation runs via **Vercel Schedules** (`"schedules"`, timezone `Asia/Ho_Chi_Minh`) — zero scheduled GitHub Actions:

- `monthly-automation` (`5 7 * * *`) → `POST /api/cron/monthly-automation`
- `services-autopay` (`0 8 * * *`) → `POST /api/cron/services-autopay`
- `services-member-split` (`15 7 1 * *`) → `POST /api/cron/services-member-split`

> **Note:** In-memory limiters in serverless functions are best-effort per warm isolate. Always configure **Vercel Firewall / WAF rate-limit rules** at the edge for global enforcement across regions.

## Security Headers

`apps/web/src/proxy.ts` enforces on all `/api/:path*` traffic:

- `x-request-id` (propagated or generated UUID)
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Cache-Control: no-store`
