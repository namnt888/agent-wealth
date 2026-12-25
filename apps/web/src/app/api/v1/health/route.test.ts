import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { createFinanceServices } from "@agent-wealth/domain";
import { afterEach, describe, expect, it } from "vitest";
import {
  resetServerContextForTesting,
  setServerContextForTesting,
} from "../../../../lib/db";
import { GET } from "./route";

afterEach(() => {
  resetServerContextForTesting();
});

describe("GET /api/v1/health", () => {
  it("returns HTTP 200 with sqlite unconfigured db status when LIBSQL_URL is unset", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      status: "ok",
      dialect: "sqlite",
      service: "agent-wealth",
      db: {
        status: "unconfigured",
        dialect: "sqlite",
        viewsOk: null,
      },
    });
    expect(typeof body.requestId).toBe("string");
  });

  it("verifies sqlite connectivity and view parity when DB context is available", async () => {
    const testDb = await createMigratedTestDb();
    try {
      const repos = createRepositories(testDb.client);
      const services = createFinanceServices(repos);
      await repos.accounts.create({
        name: "VCB Salad",
        type: "bank",
        initialBalance: 1_000_000,
      });
      setServerContextForTesting({ client: testDb.client, repos, services });

      const response = await GET(new Request("http://localhost/api/v1/health"));
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        status: "ok",
        dialect: "sqlite",
        service: "agent-wealth",
        db: {
          status: "ok",
          dialect: "sqlite",
          viewsOk: true,
          accountsCount: 1,
        },
      });
    } finally {
      testDb.close();
    }
  });

  it("returns HTTP 503 degraded when DB view parity check fails", async () => {
    const testDb = await createMigratedTestDb();
    testDb.close();
    const repos = createRepositories(testDb.client);
    const services = createFinanceServices(repos);
    setServerContextForTesting({ client: testDb.client, repos, services });

    const response = await GET(new Request("http://localhost/api/v1/health"));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      status: "degraded",
      dialect: "sqlite",
      db: { status: "error", dialect: "sqlite", viewsOk: false },
    });
  });
});
