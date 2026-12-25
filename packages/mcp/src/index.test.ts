import { describe, expect, it } from "vitest";
import { MCP_PACKAGE_VERSION, McpToolNameSchema } from "./index";

describe("@agent-wealth/mcp", () => {
  it("exposes allowlisted domain tool names without raw SQL", () => {
    expect(MCP_PACKAGE_VERSION).toBe("0.0.0");
    expect(McpToolNameSchema.safeParse("getBalances").success).toBe(true);
    expect(McpToolNameSchema.safeParse("executeSql").success).toBe(false);
  });
});
