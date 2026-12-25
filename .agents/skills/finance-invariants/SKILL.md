---
name: finance-invariants
description: Non-negotiable financial, SQLite/libSQL, alias, refund, and MCP invariants for agent-wealth.
---

# Finance Invariants (`agent-wealth`)

- **SQLite/libSQL ONLY:** Never write Postgres syntax (`unnest`, `::uuid`, `::text`, `ILIKE`, `AT TIME ZONE`, `ANY(...)`).
- **Integer VND:** Use `Math.round` integer VND everywhere; never float-sum currency totals.
- **Append-Only Ledger:** All balance changes go through `transactions` (`status = 'posted'`). Never mutate balance columns in `accounts`.
- **Zero Mental Arithmetic:** Always compute balances, debts, cashback, and `delta = real - db` inside SQL views or `packages/domain`.
- **Alias & Ambiguity:** Keep the user's exact abbreviation/phrase when resolving; search across **all** account types (bank + credit_card + savings + investment). Multiple matches → stop and ask user to choose 1.
- **Malformed Money:** Reject invalid grouping (e.g., `108,012,81`) with a typed validation error.
- **Credit Cards:** `available_balance` in `v_account_available_balance` is already remaining available credit. Never invent `credit_limit - own_balance`.
- **Refund / Cancel = 0 Cashback:** Cancelled / `waiting_refund` / `refunded` rows MUST have `cashback_share_percent = 0`, `cashback_share_fixed = 0`, `total_back = 0`, `profit = 0`. Confirming a refund MUST create an `income` row (`category=Refund`, `subtype=refunded`, `recon=refunded`, `settlement_stage=confirmed_paid`), update the original row to `refunded`/`confirmed_paid`, cross-link `settlement_ref`, and return both real UUIDs.
- **Zero-Raw-SQL MCP:** Never expose raw SQL or shell `exec` tools to finance agents.
