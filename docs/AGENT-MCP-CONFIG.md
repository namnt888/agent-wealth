# Agent MCP Configuration (Zero Raw SQL, Zero Shell Exec)

Finance agents MUST connect **only** through the typed `agent-wealth` MCP server (15 domain tools). Disable shell `exec` / Bash / raw SQL tools on every finance agent profile.

## Allowed Domain Tools (Strictly 15)

| Tool               | Scope   | Purpose                                                             |
| ------------------ | ------- | ------------------------------------------------------------------- |
| `getBalances`      | `read`  | Query account & card balances from `v_account_available_balance`.   |
| `auditBalances`    | `read`  | Reconcile user-supplied real amounts (`delta = real - db`).         |
| `getDebts`         | `read`  | Person cycle debts including cashback share total.                  |
| `getCashback`      | `read`  | Card cycle cashback cap, spend, and remaining budget.               |
| `listTxns`         | `read`  | List recent enriched transactions with structured filters.          |
| `listAliases`      | `read`  | List all learned abbreviations in `agent_aliases`.                  |
| `getAutopayCycles` | `read`  | List pending credit card Auto-Pay cycles by month/cluster.          |
| `getMemory`        | `read`  | Read persistent agent lessons from `agent_memories`.                |
| `resolveAlias`     | `read`  | Resolve exact abbreviations across accounts/people.                 |
| `submitTxn`        | `write` | Append posted integer-VND transaction with idempotency.             |
| `updateTxn`        | `write` | Update txn while enforcing locks & 0-cashback cancel/refund.        |
| `deleteTxn`        | `write` | Delete txn & clear cashback entries (respects locks).               |
| `confirmRefund`    | `write` | Insert `Refund` income txn, mark original refunded, return 2 UUIDs. |
| `setAlias`         | `write` | Persist confirmed account/person abbreviation alias.                |
| `setMemory`        | `write` | Save durable agent lesson or preference in `agent_memories`.        |

No `sql`, `executeSql`, `bash`, or `exec` tools exist on either transport.

## Option 1: Hosted HTTP MCP (`POST /api/mcp`)

Use for cloud agents (Antigravity HTTP MCP, OpenClaw remote MCP, Gemini connectors):

```json
{
  "mcpServers": {
    "agent-wealth": {
      "url": "https://agent-wealth.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer <API_READ_TOKEN_OR_API_WRITE_TOKEN>"
      }
    }
  }
}
```

- Attach **`API_READ_TOKEN`** for read-only / analytics agents.
- Attach **`API_WRITE_TOKEN`** only when the agent is explicitly allowed to record/update/refund transactions.

## Option 2: Local Stdio Proxy (`fin-mcp`)

For local clients requiring stdio transport without holding direct DB credentials:

```json
{
  "mcpServers": {
    "agent-wealth": {
      "command": "node",
      "args": ["<path-to-repo>/packages/mcp/bin/fin-mcp.mjs"],
      "env": {
        "AGENT_WEALTH_API_URL": "https://agent-wealth.vercel.app",
        "AGENT_WEALTH_API_TOKEN": "<API_READ_TOKEN_OR_API_WRITE_TOKEN>"
      }
    }
  }
}
```

`fin-mcp` strictly forwards JSON-RPC 2.0 frames over HTTPS with Bearer auth — it never opens `LIBSQL_URL` or reads `.env*`.

## Agent Policy Checklist (OpenClaw / Antigravity)

- [ ] Shell `exec` / terminal tool **disabled** for finance agent persona.
- [ ] Filesystem write disabled for finance agent persona.
- [ ] Only the `agent-wealth` MCP server attached.
- [ ] Read-only agents pinned to `API_READ_TOKEN`.
- [ ] Confirmations required before `submitTxn` / `updateTxn` / `deleteTxn` / `confirmRefund` when driven by online chat agents.
