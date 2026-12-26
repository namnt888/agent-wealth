# TASKS — M2-S2: Next.js API Gateway, 1-Shot LLM Intent Router & Unified MCP

- [x] Read constitution, roadmap, M2-S2 `SPEC.md`, and inspect M1 interfaces
- [x] Write `PLAN.md` and `TASKS.md`
- [x] Implement `packages/llm` (Zod intent union, Vietnamese parser + guardrails, AI SDK v7 1-shot router, dispatcher, unit & integration tests)
- [x] Implement `packages/mcp` (10 typed domain tools, zero-raw-SQL JSON-RPC 2.0 server, stdio HTTP proxy `fin-mcp`, unit & integration tests)
- [x] Implement `apps/web` API gateway (`src/proxy.ts`, auth, rate-limit, HTTP envelope helpers, `/api/v1/*`, `/api/mcp`, route & E2E zero-residual CRUD tests)
- [x] Update `tests/e2e/health.spec.ts` for enriched `/api/v1/health` payload
- [x] Implement `packages/cli` (`fin` thin TS client, formatters, runner, binary, unit tests)
- [x] Create Golden Vietnamese Prompt Eval Suite (`tests/evals/golden-prompts.ts` with 40 prompts, `runner.ts`, `README.md`, `packages/llm/src/evals.test.ts`)
- [x] Write `infra/vercel/README.md` and `docs/AGENT-MCP-CONFIG.md`
- [x] Run Postgres syntax grep, `pnpm check`, `pnpm --filter @agent-wealth/web build`
- [x] Commit all scoped changes on `feat/m2-nextjs-api-mcp-llm` and report summary
