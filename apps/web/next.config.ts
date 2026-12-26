import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

/**
 * Load monorepo root `.env.local` (and `.env` if present) without overriding
 * existing process.env variables, so `pnpm dev` from `apps/web` picks up the
 * single root `.env.local`.
 */
function loadRootEnvFile(filePath: string) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined && value !== "") {
      process.env[key] = value;
    }
  }
}

const configDir = dirname(fileURLToPath(import.meta.url));
loadRootEnvFile(resolve(configDir, "../../.env.local"));
loadRootEnvFile(resolve(configDir, "../../.env"));

const nextConfig: NextConfig = {
  transpilePackages: [
    "@agent-wealth/domain",
    "@agent-wealth/db",
    "@agent-wealth/integrations",
    "@agent-wealth/llm",
    "@agent-wealth/mcp",
  ],
};

export default nextConfig;
