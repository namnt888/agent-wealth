import { type Client, createClient } from "@libsql/client";
import { applyMigrations } from "../migrate";

export interface TestDb {
  client: Client;
  close: () => void;
}

export function createTestDb(): TestDb {
  const client = createClient({ url: ":memory:" });
  return {
    client,
    close: () => client.close(),
  };
}

export async function createMigratedTestDb(): Promise<TestDb> {
  const db = createTestDb();
  await applyMigrations(db.client);
  return db;
}
