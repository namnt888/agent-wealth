import {
  type FinanceIntent,
  type RouteFinancePromptOptions,
  routeFinancePrompt,
} from "../../packages/llm/src/index";
import {
  GOLDEN_EVAL_REFERENCE_DATE,
  GOLDEN_VIETNAMESE_PROMPTS,
  type GoldenPromptCase,
} from "./golden-prompts";

export interface EvalCaseFailure {
  id: string;
  input: string;
  expectedIntent: GoldenPromptCase["expectedIntent"];
  actualIntent: FinanceIntent["intent"];
  expectedArgs: Record<string, unknown>;
  actualOutput: FinanceIntent;
  reason: string;
}

export interface EvalSuiteReport {
  total: number;
  intentPassed: number;
  slotPassed: number;
  intentAccuracy: number;
  slotAccuracy: number;
  p50Ms: number;
  p95Ms: number;
  latenciesMs: number[];
  failures: EvalCaseFailure[];
}

function deepSubsetMatch(actual: unknown, expected: unknown): boolean {
  if (expected === actual) return true;
  if (
    expected === null ||
    actual === null ||
    typeof expected !== "object" ||
    typeof actual !== "object"
  ) {
    return false;
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) {
      return false;
    }
    return expected.every((item, idx) => deepSubsetMatch(actual[idx], item));
  }
  const actualObj = actual as Record<string, unknown>;
  for (const [k, v] of Object.entries(expected as Record<string, unknown>)) {
    if (!deepSubsetMatch(actualObj[k], v)) return false;
  }
  return true;
}

function percentile(values: number[], pct: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1),
  );
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

export async function runGoldenEvalSuite(
  options: RouteFinancePromptOptions = {},
): Promise<EvalSuiteReport> {
  const referenceDate = options.referenceDate ?? GOLDEN_EVAL_REFERENCE_DATE;
  const cases = GOLDEN_VIETNAMESE_PROMPTS;
  const latenciesMs: number[] = [];
  const failures: EvalCaseFailure[] = [];

  let intentPassed = 0;
  let slotPassed = 0;

  for (const item of cases) {
    const start = performance.now();
    const actual = await routeFinancePrompt(item.input, {
      ...options,
      referenceDate,
    });
    const elapsed = performance.now() - start;
    latenciesMs.push(Math.round(elapsed * 100) / 100);

    const intentOk = actual.intent === item.expectedIntent;
    if (intentOk) {
      intentPassed += 1;
    }

    const argsOk = intentOk && deepSubsetMatch(actual, item.expectedArgs);
    if (argsOk) {
      slotPassed += 1;
    } else {
      failures.push({
        id: item.id,
        input: item.input,
        expectedIntent: item.expectedIntent,
        actualIntent: actual.intent,
        expectedArgs: item.expectedArgs,
        actualOutput: actual,
        reason: intentOk ? "slot_mismatch" : "intent_mismatch",
      });
    }
  }

  const total = cases.length;
  return {
    total,
    intentPassed,
    slotPassed,
    intentAccuracy: total > 0 ? intentPassed / total : 0,
    slotAccuracy: total > 0 ? slotPassed / total : 0,
    p50Ms: percentile(latenciesMs, 50),
    p95Ms: percentile(latenciesMs, 95),
    latenciesMs,
    failures,
  };
}
