export const DB_DIALECT = "sqlite" as const;

export {
  applyMigrations,
  createDbClient,
  type DbClientConfig,
  getMigrationsDir,
  MIGRATION_FILES,
} from "./client";
export * from "./repositories";
export {
  createMigratedTestDb,
  createTestDb,
  type TestDb,
} from "./testing/createTestDb";
