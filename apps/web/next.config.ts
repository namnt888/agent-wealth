import type { NextConfig } from "next";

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
