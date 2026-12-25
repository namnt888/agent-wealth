# PLAN — M2-S2: Next.js API Gateway, 1-Shot LLM Intent Router & Unified MCP

Based on [SPEC.md](SPEC.md) and [constitution.md](../../constitution.md).

## 1. Architecture Decisions

- **1-Shot Intent Router (`packages/llm`):** Strict Zod discriminated-union `FinanceIntentSchema` covering 10 domain intents + `clarify`. Uses Vercel AI SDK v7 `generateText` with `Output.object({ schema })` (zero tools, zero agent loops) for LLM mode, plus a fast deterministic Vietnamese parser with strict guardrails (raw SQL / shell rejection, ambiguous scope clarification, malformed money grouping rejection). Dispatches deterministically to `packages/domain`.
- **Zero-Raw-SQL Unified MCP (`packages/mcp`):** Exposes strictly the 10 typed domain tools (`getBalances`, `auditBalances`, `getDebts`, `getCashback`, `resolveAlias` as read-only; `submitTxn`, `updateTxn`, `deleteTxn`, `confirmRefund`, `setAlias` as write-scoped). Supports both HTTP JSON-RPC (`POST /api/mcp`) and local stdio proxy binary (`fin-mcp`) forwarding via Bearer auth so clients never hold DB credentials.
- **Next.js App Router API Gateway (`apps/web`):** Next.js 16 `src/proxy.ts` adds `x-request-id` and security headers across `/api/:path*`. Shared `withApiRoute` wrapper enforces constant-time scoped Bearer auth (`read` / `write`, fail-closed), bucketed rate limiting (`X-RateLimit-*` + `Retry-After` on 429), Zod validation, and consistent JSON envelopes (`{ ok, requestId, data | error }`).
- **Health Parity Check:** `GET /api/v1/health` checks SQLite connectivity and `v_account_available_balance` view parity when configured (`503` on failure, `200` with `db.status: "unconfigured"` when no URL is set).
- **Thin TS CLI (`packages/cli`):** `fin` CLI talking exclusively to `/api/v1/*` with Bearer auth, integer VND formatting (`1.234.567 ₫`), compact Markdown tables, and UUID receipts.
- **Golden Vietnamese Prompt Eval Suite (`tests/evals/`):** 40 real Vietnamese prompts measuring intent accuracy, slot accuracy, and p50/p95 latency, wired into Vitest (`pnpm check` and `pnpm test:evals`).

## 2. Owned Files

- Spec docs: `.specify/specs/M2-S2-nextjs-api-mcp-llm/{PLAN.md,TASKS.md}`
- LLM router: `packages/llm/package.json`, `packages/llm/src/{schemas.ts,parser.ts,router.ts,index.ts,router.test.ts,evals.test.ts}`
- MCP server: `packages/mcp/package.json`, `packages/mcp/src/{tools.ts,server.ts,stdio.ts,bin.ts,index.ts,server.test.ts}`
- CLI: `packages/cli/package.json`, `packages/cli/src/{client.ts,format.ts,runner.ts,bin.ts,index.ts,index.test.ts}`
- API gateway: `apps/web/package.json`, `apps/web/next.config.ts`, `apps/web/src/proxy.ts`, `apps/web/src/lib/{db.ts,auth.ts,rateLimit.ts,http.ts}`, `apps/web/src/app/api/v1/**`, `apps/web/src/app/api/mcp/route.ts`
- Eval suite & E2E: `tests/evals/{golden-prompts.ts,runner.ts,README.md}`, `tests/e2e/health.spec.ts`
- Docs: `infra/vercel/README.md`, `docs/AGENT-MCP-CONFIG.md`
- Root: `package.json`, `pnpm-lock.yaml`

## 3. Verification Commands

```bash
grep -rnE "unnest|::uuid|::text|ILIKE|AT TIME ZONE|NULLS LAST|ANY\(" packages/db/ apps/web/src/
pnpm check
pnpm --filter @agent-wealth/web build
```
