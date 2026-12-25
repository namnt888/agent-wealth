import { describe, expect, it } from "vitest";
import { CLI_NAME, CLI_VERSION, formatCliBanner } from "./index";

describe("@agent-wealth/cli", () => {
  it("formats CLI banner", () => {
    expect(CLI_NAME).toBe("agent-wealth");
    expect(CLI_VERSION).toBe("0.0.0");
    expect(formatCliBanner()).toBe("agent-wealth v0.0.0");
  });
});
