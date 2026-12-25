import { z } from "zod";

export const MCP_PACKAGE_VERSION = "0.0.0";

export const McpToolNameSchema = z.enum([
  "getBalances",
  "auditBalances",
  "getDebts",
  "getCashback",
  "submitTxn",
  "updateTxn",
  "deleteTxn",
  "confirmRefund",
  "resolveAlias",
  "setAlias",
]);

export type McpToolName = z.infer<typeof McpToolNameSchema>;
