import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client";
import { asNumber, asString } from "./helpers";

export interface AgentMemoryRow {
  id: string;
  scope: string;
  key: string;
  content: string;
  confidence: number;
  updatedAt: string;
}

export interface AgentEpisodeRow {
  id: string;
  channel: string;
  summary: string;
  entitiesJson: string;
  createdAt: string;
}

function mapMemory(row: Row): AgentMemoryRow {
  return {
    id: asString(row.id),
    scope: asString(row.scope, "global"),
    key: asString(row.key),
    content: asString(row.content),
    confidence: asNumber(row.confidence, 1),
    updatedAt: asString(row.updated_at),
  };
}

function mapEpisode(row: Row): AgentEpisodeRow {
  return {
    id: asString(row.id),
    channel: asString(row.channel),
    summary: asString(row.summary),
    entitiesJson: asString(row.entities_json, "[]"),
    createdAt: asString(row.created_at),
  };
}

export class AgentMemoriesRepo {
  constructor(private readonly client: Client) {}

  async listByScope(scope = "global"): Promise<AgentMemoryRow[]> {
    const res = await this.client.execute({
      sql: `SELECT id, scope, key, content, confidence, updated_at
            FROM agent_memories
            WHERE scope = ?
            ORDER BY updated_at DESC`,
      args: [scope],
    });
    return res.rows.map(mapMemory);
  }

  async get(scope: string, key: string): Promise<AgentMemoryRow | null> {
    const res = await this.client.execute({
      sql: `SELECT id, scope, key, content, confidence, updated_at
            FROM agent_memories
            WHERE scope = ? AND key = ?
            LIMIT 1`,
      args: [scope, key],
    });
    const row = res.rows[0];
    return row ? mapMemory(row) : null;
  }

  async set(input: {
    scope?: string;
    key: string;
    content: string;
    confidence?: number;
  }): Promise<AgentMemoryRow> {
    const scope = input.scope ?? "global";
    const id = randomUUID();
    await this.client.execute({
      sql: `INSERT INTO agent_memories (id, scope, key, content, confidence, updated_at)
            VALUES (?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(scope, key) DO UPDATE SET
              content = excluded.content,
              confidence = excluded.confidence,
              updated_at = datetime('now')`,
      args: [id, scope, input.key, input.content, input.confidence ?? 1],
    });
    const saved = await this.get(scope, input.key);
    if (!saved) {
      throw new Error(`Failed to load memory: ${scope}/${input.key}`);
    }
    return saved;
  }

  async delete(scope: string, key: string): Promise<boolean> {
    const res = await this.client.execute({
      sql: "DELETE FROM agent_memories WHERE scope = ? AND key = ?",
      args: [scope, key],
    });
    return res.rowsAffected > 0;
  }

  async addEpisode(input: {
    channel: string;
    summary: string;
    entities?: string[];
  }): Promise<AgentEpisodeRow> {
    const id = randomUUID();
    const entitiesJson = JSON.stringify(input.entities ?? []);
    await this.client.execute({
      sql: `INSERT INTO agent_episodes (id, channel, summary, entities_json)
            VALUES (?, ?, ?, ?)`,
      args: [id, input.channel, input.summary, entitiesJson],
    });
    const res = await this.client.execute({
      sql: `SELECT id, channel, summary, entities_json, created_at
            FROM agent_episodes WHERE id = ? LIMIT 1`,
      args: [id],
    });
    const row = res.rows[0];
    if (!row) {
      throw new Error(`Failed to load episode: ${id}`);
    }
    return mapEpisode(row);
  }

  async listEpisodes(options?: {
    channel?: string;
    limit?: number;
  }): Promise<AgentEpisodeRow[]> {
    const limit = Math.max(1, Math.min(200, Math.round(options?.limit ?? 20)));
    const res = options?.channel
      ? await this.client.execute({
          sql: `SELECT id, channel, summary, entities_json, created_at
                FROM agent_episodes
                WHERE channel = ?
                ORDER BY created_at DESC
                LIMIT ?`,
          args: [options.channel, limit],
        })
      : await this.client.execute({
          sql: `SELECT id, channel, summary, entities_json, created_at
                FROM agent_episodes
                ORDER BY created_at DESC
                LIMIT ?`,
          args: [limit],
        });
    return res.rows.map(mapEpisode);
  }
}
