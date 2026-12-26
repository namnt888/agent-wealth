import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const BIN_PATH = resolve(import.meta.dirname, "../bin/fin-mcp.mjs");

describe("fin-mcp standalone Node ESM binary", () => {
  it("exits non-zero with clear error when env vars are missing", () => {
    const res = spawnSync(process.execPath, [BIN_PATH], {
      env: { PATH: process.env.PATH ?? "" },
      encoding: "utf8",
    });

    expect(res.status).toBe(1);
    expect(res.stderr).toContain(
      "AGENT_WEALTH_API_URL and AGENT_WEALTH_API_TOKEN (or BRIDGE_API_TOKEN) are required",
    );
  });

  it("proxies JSON-RPC 2.0 lines over HTTP with Bearer token", async () => {
    let receivedAuth = "";
    let receivedBody = "";

    const server = createServer(async (req, res) => {
      receivedAuth = req.headers.authorization ?? "";
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.from(chunk));
      }
      receivedBody = Buffer.concat(chunks).toString("utf8");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: { tools: [] },
        }),
      );
    });

    await new Promise<void>((resolveListen) => {
      server.listen(0, "127.0.0.1", () => resolveListen());
    });

    try {
      const address = server.address();
      if (!address || typeof address === "string") {
        throw new Error("Expected TCP server address");
      }
      const url = `http://127.0.0.1:${address.port}`;

      const result = await new Promise<{
        code: number | null;
        stdout: string;
        stderr: string;
      }>((resolveProc, rejectProc) => {
        const child = spawn(process.execPath, [BIN_PATH], {
          env: {
            PATH: process.env.PATH ?? "",
            AGENT_WEALTH_API_URL: url,
            AGENT_WEALTH_API_TOKEN: "test-token-123",
          },
          stdio: ["pipe", "pipe", "pipe"],
        });

        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");
        child.stdout.on("data", (chunk: string) => {
          stdout += chunk;
        });
        child.stderr.on("data", (chunk: string) => {
          stderr += chunk;
        });
        child.on("error", rejectProc);
        child.on("close", (code) => {
          resolveProc({ code, stdout, stderr });
        });

        child.stdin.end(
          `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })}\n`,
        );
      });

      expect(result.stderr).toBe("");
      expect(result.code).toBe(0);
      expect(receivedAuth).toBe("Bearer test-token-123");
      expect(JSON.parse(receivedBody)).toEqual({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
      });
      expect(JSON.parse(result.stdout.trim())).toEqual({
        jsonrpc: "2.0",
        id: 1,
        result: { tools: [] },
      });
    } finally {
      await new Promise<void>((resolveClose) => {
        server.close(() => resolveClose());
      });
    }
  }, 15_000);
});
