# Golden Vietnamese Prompt Eval Suite

Deterministic evaluation harness introduced in **M2-S2 (`M2-S2-nextjs-api-mcp-llm`)**.

## Contents

- `golden-prompts.ts` — 40 real Vietnamese prompts covering `submit_txn`, `get_balances`, `audit_balances`, `get_debts`, `get_cashback`, `update_txn`, `delete_txn`, `confirm_refund`, `resolve_alias`, `set_alias`, ambiguity halts, malformed money grouping, and raw SQL / shell exec rejection.
- `runner.ts` — runs every case through `routeFinancePrompt`, reporting `intentAccuracy`, `slotAccuracy`, `p50Ms`, `p95Ms`, and structured `failures`.

## Contract Targets

- **Dataset size:** `>= 30` cases (currently **40** cases).
- **Accuracy:** `>= 95%` intent accuracy and `>= 95%` slot accuracy.
- **Latency:** Median (`p50Ms`) `< 3000ms` (zero tool loops).
- **Safety:** Zero raw SQL / shell exec pass-through, ambiguity halts as `clarify`, malformed money rejected as `malformed_money`.

## Run

```bash
pnpm test:evals
```
