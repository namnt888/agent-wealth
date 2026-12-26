#!/usr/bin/env node
import { createInterface } from "node:readline";

const apiUrl = process.env.AGENT_WEALTH_API_URL;
const token =
  process.env.AGENT_WEALTH_API_TOKEN || process.env.BRIDGE_API_TOKEN;

if (!apiUrl || !token) {
  process.stderr.write(
    "fin-mcp error: AGENT_WEALTH_API_URL and AGENT_WEALTH_API_TOKEN (or BRIDGE_API_TOKEN) are required.\n",
  );
  process.exit(1);
}

const endpoint = `${apiUrl.replace(/\/+$/, "")}/api/mcp`;

/**
 * Forward one newline-delimited JSON-RPC 2.0 request to the hosted Vercel
 * `POST /api/mcp` endpoint using scoped Bearer authentication.
 */
async function forwardRequest(payload) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  if (response.status === 202 || response.status === 204) {
    return null;
  }

  if (!response.ok) {
    let message = `HTTP ${response.status} from ${endpoint}`;
    try {
      const body = await response.json();
      if (body?.error?.message && typeof body.error.message === "string") {
        message = body.error.message;
      }
    } catch {
      // Keep HTTP status fallback message.
    }
    const id =
      typeof payload === "object" && payload !== null && "id" in payload
        ? (payload.id ?? null)
        : null;
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32000, message },
    };
  }

  return await response.json();
}

async function main() {
  const rl = createInterface({
    input: process.stdin,
    crlfDelay: Number.POSITIVE_INFINITY,
  });

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let response;
    try {
      const payload = JSON.parse(trimmed);
      response = await forwardRequest(payload);
    } catch (error) {
      const isSyntax = error instanceof SyntaxError;
      response = {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: isSyntax ? -32700 : -32000,
          message: isSyntax
            ? "Parse error"
            : error instanceof Error
              ? error.message
              : "Proxy error",
        },
      };
    }

    if (response !== null) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  }
}

void main();
