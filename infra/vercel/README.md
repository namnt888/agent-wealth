# Vercel API Gateway — Firewall, Rate Limiting & Secrets

This document defines the deployment security posture for `apps/web` (`agent-wealth` Next.js App Router API Gateway) on Vercel.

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
| `TELEGRAM_WEBHOOK_SECRET` | Secret token for Telegram webhook verification (M3).                                               |
| `DISCORD_PUBLIC_KEY`      | Ed25519 public key for Discord webhook verification (M3).                                          |

## Auth Boundaries

- **Fail-closed Bearer Auth:** Every `/api/v1/*` route (except public `/api/v1/health`) and `/api/mcp` requires `Authorization: Bearer <token>`. Missing tokens or unconfigured server env return `401 UNAUTHORIZED`.
- **Least Privilege:** `API_READ_TOKEN` can call only read routes and read-only MCP tools; mutating REST routes return `403 FORBIDDEN`, mutating MCP tools return JSON-RPC `-32003`, and mutating `/api/v1/intent` prompts return `403 FORBIDDEN`.
- **Constant-Time Verification:** Token comparison hashes both sides with SHA-256 and compares via `crypto.timingSafeEqual`.
- **Token Rotation:** Rotate `API_READ_TOKEN` / `API_WRITE_TOKEN` quarterly in Vercel Secrets and re-provision CLI / Obsidian / MCP clients.

## Rate Limiting & Vercel Firewall Rules

The API gateway applies per-token / per-IP in-memory limits in `apps/web/src/lib/rateLimit.ts`:

| Route Group                                                                             | Bucket   | App Limit (per 60s) | Recommended Vercel WAF Rule                       |
| --------------------------------------------------------------------------------------- | -------- | ------------------: | ------------------------------------------------- |
| `/api/v1/balances`, `/debts`, `/cashback`, `/views/bootstrap`, `GET /txns`              | `read`   |                 120 | Fixed window 300 req / 60s per IP                 |
| `POST /api/v1/txns`, `PATCH/DELETE /api/v1/txns/*`, `/refunds/confirm`, `POST /aliases` | `write`  |                  60 | Fixed window 120 req / 60s per IP                 |
| `POST /api/v1/intent`                                                                   | `intent` |                  30 | Fixed window 60 req / 60s per IP (LLM cost guard) |
| `POST /api/mcp`                                                                         | `mcp`    |                 120 | Fixed window 240 req / 60s per IP                 |

> **Note:** In-memory limiters in serverless functions are best-effort per warm isolate. Always configure **Vercel Firewall / WAF rate-limit rules** at the edge for global enforcement across regions.

## Security Headers

`apps/web/src/proxy.ts` enforces on all `/api/:path*` traffic:

- `x-request-id` (propagated or generated UUID)
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Cache-Control: no-store`
