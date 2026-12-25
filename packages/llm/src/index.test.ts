import { describe, expect, it } from "vitest";
import { IntentEnvelopeSchema, LLM_PACKAGE_VERSION } from "./index";

describe("@agent-wealth/llm", () => {
  it("validates intent envelopes", () => {
    expect(LLM_PACKAGE_VERSION).toBe("0.0.0");
    expect(IntentEnvelopeSchema.parse({ intent: "get_balances" })).toEqual({
      intent: "get_balances",
    });
  });
});
