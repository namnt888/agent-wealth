import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { createFinanceServices } from "@agent-wealth/domain";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  resetServerContextForTesting,
  setServerContextForTesting,
} from "../../../../../lib/db";
import { resetRateLimiterForTesting } from "../../../../../lib/rateLimit";
import {
  POST,
  resetOcrHashCacheForTesting,
  setOcrExtractorForTesting,
} from "./route";

const READ_TOKEN = "test-ocr-read-token";

function authHeaders(): Headers {
  return new Headers({
    authorization: `Bearer ${READ_TOKEN}`,
    "content-type": "application/json",
  });
}

describe("POST /api/v1/ocr/draft", () => {
  beforeEach(async () => {
    resetRateLimiterForTesting();
    resetOcrHashCacheForTesting();
    process.env.API_READ_TOKEN = READ_TOKEN;
    const db = await createMigratedTestDb();
    const repos = createRepositories(db.client);
    const services = createFinanceServices(repos);
    await repos.accounts.create({
      name: "VCB Digibank",
      type: "bank",
      accountNumber: "0071001234567",
      initialBalance: 5_000_000,
    });
    await repos.accounts.create({
      name: "VPBank Diamond",
      type: "bank",
      accountNumber: "1988776655",
      initialBalance: 2_000_000,
    });
    setServerContextForTesting({ client: db.client, repos, services });
  });

  afterEach(() => {
    setOcrExtractorForTesting(null);
    resetOcrHashCacheForTesting();
    resetServerContextForTesting();
    delete process.env.API_READ_TOKEN;
  });

  it("fails closed with 401 when unauthenticated", async () => {
    const res = await POST(
      new Request("http://localhost/api/v1/ocr/draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          imageBase64: Buffer.from("img").toString("base64"),
          mimeType: "image/png",
        }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("rejects invalid MIME type and oversized image with 400", async () => {
    const badMime = await POST(
      new Request("http://localhost/api/v1/ocr/draft", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          imageBase64: Buffer.from("img").toString("base64"),
          mimeType: "image/gif",
        }),
      }),
    );
    expect(badMime.status).toBe(400);

    const tooBig = Buffer.alloc(4 * 1024 * 1024 + 10, 1).toString("base64");
    const bigRes = await POST(
      new Request("http://localhost/api/v1/ocr/draft", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          imageBase64: tooBig,
          mimeType: "image/jpeg",
        }),
      }),
    );
    expect(bigRes.status).toBe(400);
  });

  it("returns draft preview with confirm:false, detects STK internal transfer, and flags duplicate image", async () => {
    setOcrExtractorForTesting(async () => ({
      amount: 1_500_000,
      direction: "transfer",
      sourceStk: "0071001234567",
      targetStk: "****6655",
      occurredAt: "2026-12-26",
      confidence: 0.96,
    }));

    const payload = JSON.stringify({
      imageBase64: Buffer.from("fake-receipt-bytes").toString("base64"),
      mimeType: "image/png",
    });

    const first = await POST(
      new Request("http://localhost/api/v1/ocr/draft", {
        method: "POST",
        headers: authHeaders(),
        body: payload,
      }),
    );
    expect(first.status).toBe(200);
    const firstJson = (await first.json()) as {
      data: {
        confirm: boolean;
        isInternalTransfer: boolean;
        duplicateImage: boolean;
        matchedSourceAccount: { name: string } | null;
        matchedTargetAccount: { name: string } | null;
        imageHash: string;
      };
    };
    expect(firstJson.data.confirm).toBe(false);
    expect(firstJson.data.isInternalTransfer).toBe(true);
    expect(firstJson.data.matchedSourceAccount?.name).toBe("VCB Digibank");
    expect(firstJson.data.matchedTargetAccount?.name).toBe("VPBank Diamond");
    expect(firstJson.data.duplicateImage).toBe(false);
    expect(firstJson.data.imageHash).toMatch(/^[0-9a-f]{64}$/);

    const second = await POST(
      new Request("http://localhost/api/v1/ocr/draft", {
        method: "POST",
        headers: authHeaders(),
        body: payload,
      }),
    );
    expect(second.status).toBe(200);
    const secondJson = (await second.json()) as {
      data: { duplicateImage: boolean; confirm: boolean };
    };
    expect(secondJson.data.duplicateImage).toBe(true);
    expect(secondJson.data.confirm).toBe(false);
  });
});
