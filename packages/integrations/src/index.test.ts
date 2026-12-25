import { describe, expect, it } from "vitest";
import {
  INTEGRATIONS_PACKAGE_VERSION,
  SUPPORTED_BATCH_TEMPLATES,
} from "./index";

describe("@agent-wealth/integrations", () => {
  it("lists supported bank batch templates", () => {
    expect(INTEGRATIONS_PACKAGE_VERSION).toBe("0.0.0");
    expect(SUPPORTED_BATCH_TEMPLATES).toEqual(["mbb", "vib"]);
  });
});
