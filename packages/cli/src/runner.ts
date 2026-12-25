import { CliApiError, FinanceApiClient } from "./client";
import {
  formatAuditTable,
  formatBalancesTable,
  formatCashbackTable,
  formatDebtsTable,
} from "./format";

export const CLI_NAME = "agent-wealth";
export const CLI_VERSION = "0.0.0";

export function formatCliBanner(): string {
  return `${CLI_NAME} v${CLI_VERSION}`;
}

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}

interface ParsedArgs {
  positionals: string[];
  flags: Map<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags = new Map<string, string | boolean>();

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === undefined) continue;
    if (token.startsWith("--")) {
      const eq = token.indexOf("=");
      if (eq !== -1) {
        flags.set(token.slice(2, eq), token.slice(eq + 1));
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          flags.set(key, next);
          i += 1;
        } else {
          flags.set(key, true);
        }
      }
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

function getStringFlag(
  flags: Map<string, string | boolean>,
  key: string,
): string | undefined {
  const val = flags.get(key);
  return typeof val === "string" ? val : undefined;
}

const HELP_TEXT = `${formatCliBanner()} (fin)

Usage:
  fin <command> [options]

Global options:
  --api-url <url>    API base URL (env: AGENT_WEALTH_API_URL)
  --token <token>    Scoped Bearer token (env: AGENT_WEALTH_API_TOKEN)
  --json             Print raw JSON response
  --help             Show help
  --version          Show version

Commands:
  health
  balances [--type bank|credit_card] [--search <q>] [--limit <n>]
  balance-audit --claims '<json>'
  debts [--person <name>]
  cashback [--card <name>]
  txns list [--limit <n>]
  submit-txn --amount <n> --type expense|income|transfer --account <name> [--category <c>] [--person <p>] [--notes <n>] [--shop <sName>] [--idempotency-key <k>]
  update-txn --txn-id <uuid> [--amount <n>] [--notes <n>] [--category <c>] [--subtype <s>] [--recon <r>] [--override-lock]
  delete-txn --txn-id <uuid> [--override-lock]
  confirm-refund --txn-id <uuid> [--amount <n>] [--notes <n>] [--idempotency-key <k>]
  alias list | resolve <query> [--target-type account|person] | set <alias> <targetName> [--target-type account|person]
  ask <prompt> [--dry-run]
`;

export async function runCli(argv: string[], io: CliIo): Promise<number> {
  const { positionals, flags } = parseArgs(argv);
  const env = io.env ?? process.env;
  const asJson = flags.get("json") === true;

  if (flags.get("version") === true) {
    io.stdout(`${formatCliBanner()}\n`);
    return 0;
  }

  const command = positionals[0];
  if (!command || flags.get("help") === true || command === "help") {
    io.stdout(HELP_TEXT);
    return 0;
  }

  const apiUrl =
    getStringFlag(flags, "api-url") ?? env.AGENT_WEALTH_API_URL ?? "";
  if (!apiUrl) {
    io.stderr(
      "Error: --api-url or AGENT_WEALTH_API_URL is required to call the API gateway.\n",
    );
    return 1;
  }

  const token = getStringFlag(flags, "token") ?? env.AGENT_WEALTH_API_TOKEN;
  const client = new FinanceApiClient({
    apiUrl,
    token,
    fetchImpl: io.fetchImpl,
  });

  const print = (data: unknown, formatted?: string) => {
    if (asJson || formatted === undefined) {
      io.stdout(`${JSON.stringify(data, null, 2)}\n`);
    } else {
      io.stdout(`${formatted}\n`);
    }
  };

  try {
    switch (command) {
      case "health": {
        const data = await client.health();
        print(data);
        return 0;
      }

      case "balances": {
        const limitRaw = getStringFlag(flags, "limit");
        const data = await client.balances({
          type: getStringFlag(flags, "type"),
          search: getStringFlag(flags, "search"),
          limit: limitRaw ? Number.parseInt(limitRaw, 10) : undefined,
        });
        print(data, formatBalancesTable(data));
        return 0;
      }

      case "balance-audit": {
        const rawClaims = getStringFlag(flags, "claims");
        if (!rawClaims) {
          io.stderr("Error: --claims '<json>' is required.\n");
          return 1;
        }
        const claims = JSON.parse(rawClaims) as Array<{
          label: string;
          real: string | number;
        }>;
        const data = await client.auditBalances(claims);
        print(data, formatAuditTable(data));
        return 0;
      }

      case "debts": {
        const data = await client.debts(getStringFlag(flags, "person"));
        print(data, formatDebtsTable(data));
        return 0;
      }

      case "cashback": {
        const data = await client.cashback(getStringFlag(flags, "card"));
        print(data, formatCashbackTable(data));
        return 0;
      }

      case "txns": {
        const sub = positionals[1] ?? "list";
        if (sub !== "list") {
          io.stderr(`Error: unknown txns subcommand '${sub}'.\n`);
          return 1;
        }
        const limitRaw = getStringFlag(flags, "limit");
        const data = await client.listTxns(
          limitRaw ? Number.parseInt(limitRaw, 10) : 50,
        );
        print(data);
        return 0;
      }

      case "submit-txn": {
        const amount = getStringFlag(flags, "amount");
        const type = getStringFlag(flags, "type");
        const account = getStringFlag(flags, "account");
        if (!amount || !type || !account) {
          io.stderr(
            "Error: --amount, --type, and --account are required for submit-txn.\n",
          );
          return 1;
        }
        const payload: Record<string, unknown> = {
          amount,
          type,
          account,
        };
        const category = getStringFlag(flags, "category");
        const person = getStringFlag(flags, "person");
        const notes = getStringFlag(flags, "notes");
        const shopSource = getStringFlag(flags, "shop");
        const occurredAt = getStringFlag(flags, "occurred-at");
        if (category) payload.category = category;
        if (person) payload.person = person;
        if (notes) payload.notes = notes;
        if (shopSource) payload.shopSource = shopSource;
        if (occurredAt) payload.occurredAt = occurredAt;

        const data = await client.submitTxn(
          payload,
          getStringFlag(flags, "idempotency-key"),
        );
        print(
          data,
          `Transaction UUID: ${String(data.id)}${data.replayed ? " (replayed)" : ""}`,
        );
        return 0;
      }

      case "update-txn": {
        const txnId = getStringFlag(flags, "txn-id");
        if (!txnId) {
          io.stderr("Error: --txn-id is required for update-txn.\n");
          return 1;
        }
        const payload: Record<string, unknown> = {};
        const amount = getStringFlag(flags, "amount");
        const notes = getStringFlag(flags, "notes");
        const category = getStringFlag(flags, "category");
        const subtype = getStringFlag(flags, "subtype");
        const recon = getStringFlag(flags, "recon");
        if (amount !== undefined) payload.amount = amount;
        if (notes !== undefined) payload.notes = notes;
        if (category !== undefined) payload.category = category;
        if (subtype !== undefined) payload.subtype = subtype;
        if (recon !== undefined) payload.recon = recon;
        if (flags.get("override-lock") === true) payload.overrideLock = true;

        const data = await client.updateTxn(txnId, payload);
        print(data, `Updated UUID: ${String(data.id)}`);
        return 0;
      }

      case "delete-txn": {
        const txnId = getStringFlag(flags, "txn-id");
        if (!txnId) {
          io.stderr("Error: --txn-id is required for delete-txn.\n");
          return 1;
        }
        const data = await client.deleteTxn(
          txnId,
          flags.get("override-lock") === true,
        );
        const deleted = data.deleted as { id?: string } | undefined;
        print(data, `Deleted UUID: ${String(deleted?.id ?? txnId)}`);
        return 0;
      }

      case "confirm-refund": {
        const txnId = getStringFlag(flags, "txn-id");
        if (!txnId) {
          io.stderr("Error: --txn-id is required for confirm-refund.\n");
          return 1;
        }
        const payload: Record<string, unknown> = { originalTxnId: txnId };
        const amount = getStringFlag(flags, "amount");
        const notes = getStringFlag(flags, "notes");
        if (amount !== undefined) payload.refundAmount = amount;
        if (notes !== undefined) payload.notes = notes;

        const data = await client.confirmRefund(
          payload,
          getStringFlag(flags, "idempotency-key"),
        );
        print(
          data,
          `Refund confirmed\nOriginal UUID: ${String(data.originalTransactionId)}\nRefund UUID:   ${String(data.refundTransactionId)}`,
        );
        return 0;
      }

      case "alias": {
        const sub = positionals[1] ?? "list";
        const targetType =
          getStringFlag(flags, "target-type") === "person"
            ? "person"
            : "account";
        if (sub === "list") {
          const data = await client.listAliases();
          print(data);
          return 0;
        }
        if (sub === "resolve") {
          const query = positionals.slice(2).join(" ").trim();
          if (!query) {
            io.stderr("Error: alias resolve <query> requires a query.\n");
            return 1;
          }
          const data = await client.resolveAlias(query, targetType);
          print(data);
          return 0;
        }
        if (sub === "set") {
          const alias = positionals[2];
          const targetName = positionals.slice(3).join(" ").trim();
          if (!alias || !targetName) {
            io.stderr(
              "Error: alias set <alias> <targetName> requires both arguments.\n",
            );
            return 1;
          }
          const data = await client.setAlias({ alias, targetName, targetType });
          print(
            data,
            `Alias saved: ${String(data.alias)} -> ${String(data.targetName)}`,
          );
          return 0;
        }
        io.stderr(`Error: unknown alias subcommand '${sub}'.\n`);
        return 1;
      }

      case "ask": {
        const prompt = positionals.slice(1).join(" ").trim();
        if (!prompt) {
          io.stderr("Error: ask <prompt> requires a prompt string.\n");
          return 1;
        }
        const data = await client.ask(prompt, flags.get("dry-run") === true);
        print(data);
        return 0;
      }

      default:
        io.stderr(`Error: unknown command '${command}'. Run 'fin --help'.\n`);
        return 1;
    }
  } catch (err) {
    if (err instanceof CliApiError) {
      io.stderr(`API Error [${err.code} HTTP ${err.status}]: ${err.message}\n`);
      return 1;
    }
    io.stderr(
      `Error: ${err instanceof Error ? err.message : "Unknown CLI error"}\n`,
    );
    return 1;
  }
}
