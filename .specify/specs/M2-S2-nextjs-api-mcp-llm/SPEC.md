# SPEC — M2-S2: Next.js API Gateway, 1-Shot LLM Intent Router & Unified MCP

> Depends on **M1-S1** passing review gate.

## Goal
Expose `packages/domain` through a single secure **Next.js App Router** deployment on Vercel (`apps/web`), add a 1-shot Zod Structured Output Intent Router (`packages/llm`, target `2–4s`), ship the zero-raw-SQL Unified MCP Server (`packages/mcp`), a thin TS CLI (`packages/cli`), and a Golden Vietnamese Prompt Eval Suite (`tests/evals/`).

## Scope IN
- `apps/web/src/app/api/v1/**`: REST endpoints (`balances`, `balances/audit`, `debts`, `cashback`, `txns` CRUD, `refunds/confirm`, `aliases`, `views/bootstrap`, `intent`, `health` with DB parity check).
- Auth & security middleware: scoped Bearer tokens (`read` / `write`), request ID, Zod validation, consistent JSON error envelope, Vercel Firewall/rate-limit notes in `infra/vercel/`.
- `packages/llm`: 1-shot Vercel AI SDK `generateObject` router mapping natural Vietnamese messages (e.g. `"txn thẻ Supreme: 14.12, lazada: 242,064 tăm nước tui mua"`, `"cho tui số dư bank"`, `"Vcb Sig thực tế 108,012,81"`) into strict discriminated-union Intent JSON → dispatches directly to `packages/domain` (zero agent Bash loop). Handles ambiguous questions (`clarify` response, 0 DB writes).
- `packages/mcp`: exposes strictly the `8–10` typed domain tools via both HTTP `POST /api/mcp` and local stdio binary `fin-mcp`. Zero raw SQL, zero shell `exec`.
- `packages/cli`: thin TypeScript CLI `fin` calling the Vercel API.
- `tests/evals/`: Golden Vietnamese dataset (`30–50` real prompts) + eval runner measuring intent accuracy, slot accuracy, and p50/p95 latency.

## Exit Criteria & Review Gate
- Unit + route handler tests green (`pnpm check`).
- E2E CRUD test against preview/staging (`create → duplicate skip → update → delete`, `delta = 0 ₫`).
- Golden Eval Suite achieves `≥ 95%` accuracy & median latency `< 3s`.
- OpenClaw / Antigravity config doc showing MCP-only attachment (shell `exec` disabled for finance agent).
- Branch `feat/m2-nextjs-api-mcp-llm` pushed + Vercel Preview verified → **STOP FOR REVIEW**.
