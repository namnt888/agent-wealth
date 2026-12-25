import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@agent-wealth/domain", "@agent-wealth/db"],
};

export default nextConfig;
