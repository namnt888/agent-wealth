export const DB_DIALECT = "sqlite" as const;

export { createDbClient, type DbClientConfig } from "./client";
export * from "./repositories";
