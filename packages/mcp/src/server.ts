import { type createFinanceServices, DomainError } from "@agent-wealth/domain";
import { z } from "zod";
import {
  getMcpToolDefinition,
  isWriteTool,
  listMcpToolsForProtocol,
  MCP_PACKAGE_VERSION,
  type McpScope,
  McpToolNameSchema,
} from "./tools";

export const MCP_PROTOCOL_VERSION = "2025-03-26";

export type FinanceServices = ReturnType<typeof createFinanceServices>;

export interface McpServerContext {
  scope: McpScope;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: JsonRpcError;
}

const JsonRpcRequestSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1),
  params: z.record(z.string(), z.unknown()).optional(),
});

function rpcResult(
  id: string | number | null,
  result: unknown,
): JsonRpcResponse {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse {
  return {
    jsonrpc: "2.0",
    id,
    error: data !== undefined ? { code, message, data } : { code, message },
  };
}

/**
 * Pure zero-raw-SQL JSON-RPC 2.0 MCP server dispatcher.
 * Returns `null` for notifications (requests without an `id`).
 */
export async function handleMcpJsonRpc(
  services: FinanceServices,
  rawPayload: unknown,
  context: McpServerContext,
): Promise<JsonRpcResponse | null> {
  const parsed = JsonRpcRequestSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const rawId =
      typeof rawPayload === "object" &&
      rawPayload !== null &&
      "id" in rawPayload &&
      (typeof (rawPayload as { id?: unknown }).id === "string" ||
        typeof (rawPayload as { id?: unknown }).id === "number" ||
        (rawPayload as { id?: unknown }).id === null)
        ? (rawPayload as { id: string | number | null }).id
        : null;
    return rpcError(
      rawId,
      -32600,
      "Invalid Request",
      z.flattenError(parsed.error),
    );
  }

  const req = parsed.data;
  const isNotification = req.id === undefined;
  const id = req.id ?? null;

  switch (req.method) {
    case "notifications/initialized":
    case "notifications/cancelled":
      return null;

    case "initialize":
      if (isNotification) return null;
      return rpcResult(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: {
          name: "agent-wealth-mcp",
          version: MCP_PACKAGE_VERSION,
        },
      });

    case "ping":
      if (isNotification) return null;
      return rpcResult(id, {});

    case "tools/list":
      if (isNotification) return null;
      return rpcResult(id, {
        tools: listMcpToolsForProtocol(),
      });

    case "tools/call": {
      if (isNotification) return null;
      const toolNameRaw = req.params?.name;
      if (typeof toolNameRaw !== "string" || !toolNameRaw.trim()) {
        return rpcError(id, -32602, "Missing or invalid tool name");
      }

      const parsedName = McpToolNameSchema.safeParse(toolNameRaw);
      if (!parsedName.success) {
        return rpcError(
          id,
          -32601,
          `Tool not allowed or not found: '${toolNameRaw}'`,
        );
      }

      const toolName = parsedName.data;
      const toolDef = getMcpToolDefinition(toolName);
      if (!toolDef) {
        return rpcError(id, -32601, `Tool not found: '${toolName}'`);
      }

      if (isWriteTool(toolName) && context.scope !== "write") {
        return rpcError(
          id,
          -32003,
          `Forbidden: write scope required to invoke '${toolName}'`,
        );
      }

      const rawArgs = req.params?.arguments ?? {};
      const parsedArgs = toolDef.inputSchema.safeParse(rawArgs);
      if (!parsedArgs.success) {
        return rpcError(
          id,
          -32602,
          `Invalid arguments for '${toolName}'`,
          z.flattenError(parsedArgs.error),
        );
      }

      try {
        const result = await invokeDomainTool(
          services,
          toolName,
          parsedArgs.data,
        );
        return rpcResult(id, {
          content: [{ type: "text", text: JSON.stringify(result) }],
          structuredContent: result,
          isError: false,
        });
      } catch (err) {
        if (err instanceof DomainError) {
          const payload = {
            error: {
              code: err.code,
              message: err.message,
              ...(err.details ? { details: err.details } : {}),
            },
          };
          return rpcResult(id, {
            content: [{ type: "text", text: JSON.stringify(payload) }],
            structuredContent: payload,
            isError: true,
          });
        }
        return rpcError(
          id,
          -32603,
          err instanceof Error ? err.message : "Internal tool error",
        );
      }
    }

    default:
      if (isNotification) return null;
      return rpcError(id, -32601, `Method not found: '${req.method}'`);
  }
}

async function invokeDomainTool(
  services: FinanceServices,
  toolName: z.infer<typeof McpToolNameSchema>,
  args: unknown,
): Promise<unknown> {
  switch (toolName) {
    case "getBalances":
      return services.getBalances(
        args as Parameters<FinanceServices["getBalances"]>[0],
      );
    case "auditBalances":
      return services.auditBalances(
        args as Parameters<FinanceServices["auditBalances"]>[0],
      );
    case "getDebts":
      return services.getDebts(
        args as Parameters<FinanceServices["getDebts"]>[0],
      );
    case "getCashback":
      return services.getCashback(
        args as Parameters<FinanceServices["getCashback"]>[0],
      );
    case "listTxns":
      return services.listTxns(
        args as Parameters<FinanceServices["listTxns"]>[0],
      );
    case "listAliases":
      return services.listAliases();
    case "getAutopayCycles":
      return services.getAutopayCycles(
        args as Parameters<FinanceServices["getAutopayCycles"]>[0],
      );
    case "getMemory":
      return services.getMemory(
        args as Parameters<FinanceServices["getMemory"]>[0],
      );
    case "resolveAlias":
      return services.resolveAlias(
        args as Parameters<FinanceServices["resolveAlias"]>[0],
      );
    case "submitTxn":
      return services.submitTxn(
        args as Parameters<FinanceServices["submitTxn"]>[0],
      );
    case "updateTxn":
      return services.updateTxn(
        args as Parameters<FinanceServices["updateTxn"]>[0],
      );
    case "deleteTxn":
      return services.deleteTxn(
        args as Parameters<FinanceServices["deleteTxn"]>[0],
      );
    case "confirmRefund":
      return services.confirmRefund(
        args as Parameters<FinanceServices["confirmRefund"]>[0],
      );
    case "setAlias":
      return services.setAlias(
        args as Parameters<FinanceServices["setAlias"]>[0],
      );
    case "setMemory":
      return services.setMemory(
        args as Parameters<FinanceServices["setMemory"]>[0],
      );
  }
}
