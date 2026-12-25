import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import type { JsonRpcResponse } from "./server";

export type McpRequestHandler = (
  payload: unknown,
) => Promise<JsonRpcResponse | null>;

export interface HttpProxyHandlerOptions {
  apiUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

/**
 * Creates a JSON-RPC proxy forwarding local stdio MCP requests to the hosted
 * `POST /api/mcp` Vercel endpoint using a scoped Bearer token.
 * Local `fin-mcp` clients never hold direct database credentials.
 */
export function createHttpProxyHandler(
  options: HttpProxyHandlerOptions,
): McpRequestHandler {
  const endpoint = `${options.apiUrl.replace(/\/+$/, "")}/api/mcp`;
  const fetchFn = options.fetchImpl ?? fetch;

  return async (payload: unknown): Promise<JsonRpcResponse | null> => {
    const response = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${options.token}`,
      },
      body: JSON.stringify(payload),
    });

    if (response.status === 202 || response.status === 204) {
      return null;
    }

    if (!response.ok) {
      let message = `HTTP ${response.status} from ${endpoint}`;
      try {
        const body = (await response.json()) as {
          error?: { message?: string };
        };
        if (body?.error?.message) {
          message = body.error.message;
        }
      } catch {
        // Keep status fallback message
      }
      const id =
        typeof payload === "object" && payload !== null && "id" in payload
          ? ((payload as { id?: string | number | null }).id ?? null)
          : null;
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32000, message },
      };
    }

    return (await response.json()) as JsonRpcResponse;
  };
}

/**
 * Runs a newline-delimited JSON-RPC 2.0 MCP loop over stdio streams.
 */
export async function runMcpStdioLoop(options: {
  input: Readable;
  output: Writable;
  handleRequest: McpRequestHandler;
}): Promise<void> {
  const rl = createInterface({
    input: options.input,
    crlfDelay: Number.POSITIVE_INFINITY,
  });

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let response: JsonRpcResponse | null;
    try {
      const payload = JSON.parse(trimmed) as unknown;
      response = await options.handleRequest(payload);
    } catch {
      response = {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      };
    }

    if (response !== null) {
      options.output.write(`${JSON.stringify(response)}\n`);
    }
  }
}
