# Golden Vietnamese Prompt Eval Suite (M2 Placeholder)

This directory will host the deterministic evaluation suite introduced in **M2-S2 (`M2-S2-nextjs-api-mcp-llm`)**.

## Contract Targets

- **Accuracy:** ≥ 95% exact intent + structured JSON extraction against `Zod` schemas.
- **Latency:** Median end-to-end latency `< 3s` (LLM call `< 1s`, zero tool loops).
- **Invariants:** Zero raw SQL generation, zero mental arithmetic, proper alias ambiguity halts, and malformed money rejection.
- **Format:** Each case will specify `{ id, input, expectedIntent, expectedArgs, notes }` and run against the M2 router with mocked/isolated SQLite DB fixtures.
