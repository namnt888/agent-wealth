import { createHmac } from "node:crypto";
import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { createFinanceServices } from "@agent-wealth/domain";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  resetServerContextForTesting,
  setServerContextForTesting,
} from "../../../../lib/db";
import { resetRateLimiterForTesting } from "../../../../lib/rateLimit";
import { POST } from "./route";

const SECRET = "android-test-secret-0123456789abcdef";

function signRequest(
  body: string,
  timestamp: number,
  secret = SECRET,
): Headers {
  const sig = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`, "utf8")
    .digest("hex");
  return new Headers({
    "content-type": "application/json",
    "x-webhook-timestamp": String(timestamp),
    "x-webhook-signature": `sha256=${sig}`,
  });
}

describe("POST /api/webhooks/android-noti", () => {
  beforeEach(async () => {
    resetRateLimiterForTesting();
    process.env.ANDROID_NOTI_WEBHOOK_SECRET = SECRET;
    const db = await createMigratedTestDb();
    const repos = createRepositories(db.client);
    const services = createFinanceServices(repos);
    await repos.accounts.create({
      name: "VCB Digibank",
      type: "bank",
      initialBalance: 10_000_000,
    });
    await repos.categories.create({
      name: "Online Shopping",
      type: "expense",
    });
    setServerContextForTesting({ client: db.client, repos, services });
  });

  afterEach(() => {
    resetServerContextForTesting();
    delete process.env.ANDROID_NOTI_WEBHOOK_SECRET;
  });

  it("fails closed with 401 when secret is missing or signature invalid", async () => {
    const body = JSON.stringify({
      packageName: "com.VCB",
      title: "VCB",
      text: "So du TK -100,000 VND",
      postedAt: 1_700_000_000,
    });
    const nowSec = Math.floor(Date.now() / 1000);

    const badSigRes = await POST(
      new Request("http://localhost/api/webhooks/android-noti", {
        method: "POST",
        headers: signRequest(body, nowSec, "wrong-secret"),
        body,
      }),
    );
    expect(badSigRes.status).toBe(401);

    delete process.env.ANDROID_NOTI_WEBHOOK_SECRET;
    const missingEnvRes = await POST(
      new Request("http://localhost/api/webhooks/android-noti", {
        method: "POST",
        headers: signRequest(body, nowSec),
        body,
      }),
    );
    expect(missingEnvRes.status).toBe(401);
  });

  it("rejects stale timestamps with 401", async () => {
    const body = JSON.stringify({
      packageName: "com.VCB",
      title: "VCB",
      text: "Thanh toan 50,000 VND",
      postedAt: 1_700_000_000,
    });
    const staleSec = Math.floor(Date.now() / 1000) - 600;
    const res = await POST(
      new Request("http://localhost/api/webhooks/android-noti", {
        method: "POST",
        headers: signRequest(body, staleSec),
        body,
      }),
    );
    expect(res.status).toBe(401);
  });

  it("drops OTP / CVV / PIN notifications with 202", async () => {
    const body = JSON.stringify({
      packageName: "com.VCB",
      title: "VCB Smart OTP",
      text: "Ma xac thuc OTP cua quy khach la 482910",
      postedAt: 1_700_000_000,
    });
    const nowSec = Math.floor(Date.now() / 1000);
    const res = await POST(
      new Request("http://localhost/api/webhooks/android-noti", {
        method: "POST",
        headers: signRequest(body, nowSec),
        body,
      }),
    );
    expect(res.status).toBe(202);
    const json = (await res.json()) as {
      data: { dropped: boolean; reason: string };
    };
    expect(json.data.dropped).toBe(true);
    expect(json.data.reason).toBe("SENSITIVE_CODE_FILTERED");
  });

  it("drops non-allowlisted packages with 202", async () => {
    const body = JSON.stringify({
      packageName: "com.random.chat",
      title: "Chat",
      text: "Chuyen 500k cho ban",
      postedAt: 1_700_000_000,
    });
    const nowSec = Math.floor(Date.now() / 1000);
    const res = await POST(
      new Request("http://localhost/api/webhooks/android-noti", {
        method: "POST",
        headers: signRequest(body, nowSec),
        body,
      }),
    );
    expect(res.status).toBe(202);
    const json = (await res.json()) as {
      data: { dropped: boolean; reason: string };
    };
    expect(json.data.dropped).toBe(true);
    expect(json.data.reason).toBe("PACKAGE_NOT_ALLOWLISTED");
  });

  it("processes valid allowlisted notification into dry-run draft and deduplicates replay", async () => {
    const body = JSON.stringify({
      packageName: "com.VCB",
      title: "VCB Digibank",
      text: "Chi 242,064 VND tai Lazada",
      postedAt: 1_700_000_123,
    });
    const nowSec = Math.floor(Date.now() / 1000);

    const first = await POST(
      new Request("http://localhost/api/webhooks/android-noti", {
        method: "POST",
        headers: signRequest(body, nowSec),
        body,
      }),
    );
    expect(first.status).toBe(200);
    const firstJson = (await first.json()) as {
      data: {
        dropped: boolean;
        confirm: boolean;
        idempotencyKey: string;
        idempotentReplay: boolean;
      };
    };
    expect(firstJson.data.dropped).toBe(false);
    expect(firstJson.data.confirm).toBe(false);
    expect(firstJson.data.idempotencyKey).toMatch(/^android:[0-9a-f]{24}$/);
    expect(firstJson.data.idempotentReplay).toBe(false);

    const second = await POST(
      new Request("http://localhost/api/webhooks/android-noti", {
        method: "POST",
        headers: signRequest(body, nowSec),
        body,
      }),
    );
    expect(second.status).toBe(200);
    const secondJson = (await second.json()) as {
      data: { idempotentReplay: boolean };
    };
    expect(secondJson.data.idempotentReplay).toBe(true);
  });
});
