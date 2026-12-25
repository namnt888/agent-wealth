#!/usr/bin/env node
import { createHttpProxyHandler, runMcpStdioLoop } from "./stdio";

async function main() {
  const apiUrl = process.env.AGENT_WEALTH_API_URL;
  const token = process.env.AGENT_WEALTH_API_TOKEN;

  if (!apiUrl || !token) {
    process.stderr.write(
      "fin-mcp error: AGENT_WEALTH_API_URL and AGENT_WEALTH_API_TOKEN are required.\n",
    );
    process.exitCode = 1;
    return;
  }

  const handleRequest = createHttpProxyHandler({ apiUrl, token });
  await runMcpStdioLoop({
    input: process.stdin,
    output: process.stdout,
    handleRequest,
  });
}

void main();
