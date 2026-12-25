import { type Client, createClient } from "@libsql/client";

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
