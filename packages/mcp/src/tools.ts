import {
  AuditBalancesInputSchema,
  ConfirmRefundInputSchema,
  DeleteTxnInputSchema,
  GetAutopayCyclesInputSchema,
  GetMemoryInputSchema,
  ListTxnsInputSchema,
  ResolveAliasInputSchema,
  SetAliasInputSchema,
  SetMemoryInputSchema,
  SubmitTxnInputSchema,
  UpdateTxnInputSchema,
} from "@agent-wealth/domain";
import { z } from "zod";

export const MCP_PACKAGE_VERSION = "0.0.0";

export const McpToolNameSchema = z.enum([
  "getBalances",
  "auditBalances",
  "getDebts",
  "getCashback",
  "listTxns",
  "listAliases",
  "getAutopayCycles",
  "getMemory",
  "resolveAlias",
  "submitTxn",
  "updateTxn",
  "deleteTxn",
  "confirmRefund",
  "setAlias",
  "setMemory",
]);

export type McpToolName = z.infer<typeof McpToolNameSchema>;
export type McpScope = "read" | "write";

const GetBalancesToolInputSchema = z.object({
  type: z.string().min(1).optional(),
  search: z.string().min(1).optional(),
  limit: z.number().int().positive().max(200).optional(),
});

const GetDebtsToolInputSchema = z.object({
  person: z.string().min(1).optional(),
});

const GetCashbackToolInputSchema = z.object({
  card: z.string().min(1).optional(),
});

export interface McpToolDefinition {
  name: McpToolName;
  description: string;
  readOnly: boolean;
  inputSchema: z.ZodTypeAny;
  jsonSchema: Record<string, unknown>;
}

function toJsonSchemaObject(schema: z.ZodTypeAny): Record<string, unknown> {
  const generated = z.toJSONSchema(schema);
  if (typeof generated === "object" && generated !== null) {
    return generated as Record<string, unknown>;
  }
  return { type: "object", properties: {} };
}

function defineTool(
  name: McpToolName,
  description: string,
  readOnly: boolean,
  inputSchema: z.ZodTypeAny,
): McpToolDefinition {
  return {
    name,
    description,
    readOnly,
    inputSchema,
    jsonSchema: toJsonSchemaObject(inputSchema),
  };
}

export const MCP_TOOL_DEFINITIONS: readonly McpToolDefinition[] = [
  defineTool(
    "getBalances",
    "List live account and credit card balances from v_account_available_balance. Pass exact user abbreviations verbatim in search.",
    true,
    GetBalancesToolInputSchema,
  ),
  defineTool(
    "auditBalances",
    "Compare user-supplied real balances against DB balances using deterministic delta = real - db.",
    true,
    AuditBalancesInputSchema,
  ),
  defineTool(
    "getDebts",
    "List person cycle debts including original amount, final price, cashback share total, paid, and remaining debt.",
    true,
    GetDebtsToolInputSchema,
  ),
  defineTool(
    "getCashback",
    "List credit card cycle cashback status, minimum spend, used budget, and remaining cashback cap.",
    true,
    GetCashbackToolInputSchema,
  ),
  defineTool(
    "listTxns",
    "List recent enriched transactions filtered by account, person, type, shop, keyword, or date range.",
    true,
    ListTxnsInputSchema,
  ),
  defineTool(
    "listAliases",
    "List all learned account and person abbreviations stored in agent_aliases.",
    true,
    z.object({}),
  ),
  defineTool(
    "getAutopayCycles",
    "List pending credit card Auto-Pay cycles filtered by cycleMonth (YYYY-MM) or clusterName.",
    true,
    GetAutopayCyclesInputSchema,
  ),
  defineTool(
    "getMemory",
    "Read persistent agent memory entries from agent_memories by scope and optional key.",
    true,
    GetMemoryInputSchema,
  ),
  defineTool(
    "resolveAlias",
    "Resolve an account or person abbreviation across agent_aliases and normalized Vietnamese prefix matching.",
    true,
    ResolveAliasInputSchema,
  ),
  defineTool(
    "submitTxn",
    "Create a posted transaction (integer VND) with merchant auto-categorization, idempotency, and duplicate guard.",
    false,
    SubmitTxnInputSchema,
  ),
  defineTool(
    "updateTxn",
    "Update an existing transaction while enforcing reconciliation lock and zero-cashback refund/cancel invariants.",
    false,
    UpdateTxnInputSchema,
  ),
  defineTool(
    "deleteTxn",
    "Delete a transaction and clear its cashback entries while enforcing reconciliation lock.",
    false,
    DeleteTxnInputSchema,
  ),
  defineTool(
    "confirmRefund",
    "Confirm a refund: insert income Refund transaction (confirmed_paid), mark original refunded with 0 cashback, cross-link both, and return both real UUIDs.",
    false,
    ConfirmRefundInputSchema,
  ),
  defineTool(
    "setAlias",
    "Persist a confirmed abbreviation alias pointing to an active account or person.",
    false,
    SetAliasInputSchema,
  ),
  defineTool(
    "setMemory",
    "Persist a durable agent lesson or preference in agent_memories.",
    false,
    SetMemoryInputSchema,
  ),
] as const;

const TOOL_MAP = new Map<McpToolName, McpToolDefinition>(
  MCP_TOOL_DEFINITIONS.map((tool) => [tool.name, tool]),
);

export function getMcpToolDefinition(
  name: string,
): McpToolDefinition | undefined {
  const parsed = McpToolNameSchema.safeParse(name);
  if (!parsed.success) return undefined;
  return TOOL_MAP.get(parsed.data);
}

export function isWriteTool(name: McpToolName): boolean {
  const def = TOOL_MAP.get(name);
  return def ? !def.readOnly : true;
}

export function listMcpToolsForProtocol() {
  return MCP_TOOL_DEFINITIONS.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.jsonSchema,
    annotations: {
      readOnlyHint: tool.readOnly,
      destructiveHint:
        tool.name === "deleteTxn" || tool.name === "confirmRefund",
      idempotentHint: tool.readOnly,
    },
  }));
}
