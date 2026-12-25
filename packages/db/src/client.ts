import { type Client, createClient } from "@libsql/client";

export interface DbClientConfig {
  url: string;
  authToken?: string;
}

export function createDbClient(config: DbClientConfig): Client {
  return createClient(
    config.authToken
      ? { url: config.url, authToken: config.authToken }
      : { url: config.url },
  );
}
