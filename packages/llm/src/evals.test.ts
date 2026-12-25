import { describe, expect, it } from "vitest";
import { runGoldenEvalSuite } from "../../../tests/evals/runner";

describe("Golden Vietnamese Prompt Eval Suite", () => {
  it("achieves >= 95% intent and slot accuracy with p50 < 3000ms", async () => {
    const report = await runGoldenEvalSuite({ mode: "deterministic" });

    expect(report.total).toBeGreaterThanOrEqual(30);
    expect(report.failures).toEqual([]);
    expect(report.intentAccuracy).toBeGreaterThanOrEqual(0.95);
    expect(report.slotAccuracy).toBeGreaterThanOrEqual(0.95);
    expect(report.p50Ms).toBeLessThan(3000);
  });
});
