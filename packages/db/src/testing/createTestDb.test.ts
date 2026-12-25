import { describe, expect, it } from "vitest";
import { createTestDb } from "./createTestDb";

describe("createTestDb", () => {
  it("creates an isolated in-memory sqlite db, executes queries, and closes in under 500ms", async () => {
    const start = performance.now();
    const db = createTestDb();

    try {
      await db.client.execute(
        "CREATE TABLE smoke (id INTEGER PRIMARY KEY, label TEXT NOT NULL)",
      );
      await db.client.execute({
        sql: "INSERT INTO smoke (id, label) VALUES (?, ?)",
        args: [1, "ok"],
      });
      const result = await db.client.execute(
        "SELECT id, label FROM smoke WHERE id = 1",
      );
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0]?.label).toBe("ok");
    } finally {
      db.close();
    }

    const elapsedMs = performance.now() - start;
    expect(db.client.closed).toBe(true);
    expect(elapsedMs).toBeLessThan(500);
  });
});
