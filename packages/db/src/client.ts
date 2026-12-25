import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type Client, createClient } from "@libsql/client";

export interface DbClientConfig {
  url: string;
  authToken?: string;
}

export const MIGRATION_FILES = [
  "001_schema.sql",
  "002_views.sql",
  "003_indexes.sql",
] as const;

export function createDbClient(config: DbClientConfig): Client {
  return createClient(
    config.authToken
      ? { url: config.url, authToken: config.authToken }
      : { url: config.url },
  );
}

export function getMigrationsDir(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  return resolve(currentDir, "../migrations");
}

export async function applyMigrations(
  client: Client,
  migrationsDir: string = getMigrationsDir(),
): Promise<void> {
  for (const filename of MIGRATION_FILES) {
    const sql = await readFile(resolve(migrationsDir, filename), "utf8");
    await client.executeMultiple(sql);
  }
}
