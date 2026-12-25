import { expect, test } from "@playwright/test";

test("GET /api/v1/health returns ok sqlite payload", async ({ request }) => {
  const response = await request.get("/api/v1/health");
  expect(response.status()).toBe(200);
  await expect(response.json()).resolves.toEqual({
    status: "ok",
    dialect: "sqlite",
    service: "agent-wealth",
  });
});
