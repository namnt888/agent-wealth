import {
  createDbClient,
  createRepositories,
  type Repositories,
} from "@agent-wealth/db";
import { createFinanceServices } from "@agent-wealth/domain";

export type DbClient = ReturnType<typeof createDbClient>;
export type FinanceServices = ReturnType<typeof createFinanceServices>;

export interface ServerContext {
  client: DbClient;
  repos: Repositories;
  services: FinanceServices;
}

export class DbUnconfiguredError extends Error {
  constructor() {
    super("LIBSQL_URL is not configured in server environment");
    this.name = "DbUnconfiguredError";
  }
}

let cachedContext: ServerContext | null = null;
let testContext: ServerContext | null = null;

export function isDbConfigured(): boolean {
  return testContext !== null || Boolean(process.env.LIBSQL_URL?.trim());
}

export function getServerContext(): ServerContext {
  if (testContext) {
    return testContext;
  }
  if (cachedContext) {
    return cachedContext;
  }

  const url = process.env.LIBSQL_URL?.trim();
  if (!url) {
    throw new DbUnconfiguredError();
  }
  const authToken = process.env.LIBSQL_AUTH_TOKEN?.trim() || undefined;
  const client = createDbClient({ url, authToken });
  const repos = createRepositories(client);
  const services = createFinanceServices(repos);
  cachedContext = { client, repos, services };
  return cachedContext;
}

export function setServerContextForTesting(ctx: ServerContext): void {
  testContext = ctx;
}

export function resetServerContextForTesting(): void {
  testContext = null;
}
