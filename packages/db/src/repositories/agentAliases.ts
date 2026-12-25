import type { Client, Row } from "@libsql/client";
import { asNullableString, asString } from "./helpers";

export interface AgentAliasRow {
  alias: string;
  targetType: string;
  targetName: string;
  notes: string | null;
  updatedAt: string;
}

export interface UpsertAliasInput {
  alias: string;
  targetType: string;
  targetName: string;
  notes?: string | null;
}

function mapAlias(row: Row): AgentAliasRow {
  return {
    alias: asString(row.alias),
    targetType: asString(row.target_type, "account"),
    targetName: asString(row.target_name),
    notes: asNullableString(row.notes),
    updatedAt: asString(row.updated_at),
  };
}

export class AgentAliasesRepo {
  constructor(private readonly client: Client) {}

  async listAll(): Promise<AgentAliasRow[]> {
    const res = await this.client.execute(
      `SELECT alias, target_type, target_name, notes, updated_at
       FROM agent_aliases
       ORDER BY target_type ASC, alias ASC`,
    );
    return res.rows.map(mapAlias);
  }

  async findByAlias(alias: string): Promise<AgentAliasRow | null> {
    const res = await this.client.execute({
      sql: `SELECT alias, target_type, target_name, notes, updated_at
            FROM agent_aliases
            WHERE alias = ?
            LIMIT 1`,
      args: [alias.trim().toLowerCase()],
    });
    const row = res.rows[0];
    return row ? mapAlias(row) : null;
  }

  async upsert(input: UpsertAliasInput): Promise<AgentAliasRow> {
    const normalizedAlias = input.alias.trim().toLowerCase();
    await this.client.execute({
      sql: `INSERT INTO agent_aliases (alias, target_type, target_name, notes, updated_at)
            VALUES (?, ?, ?, ?, datetime('now'))
            ON CONFLICT(alias) DO UPDATE SET
              target_type = excluded.target_type,
              target_name = excluded.target_name,
              notes = excluded.notes,
              updated_at = datetime('now')`,
      args: [
        normalizedAlias,
        input.targetType,
        input.targetName,
        input.notes ?? null,
      ],
    });
    const saved = await this.findByAlias(normalizedAlias);
    if (!saved) {
      throw new Error(`Failed to load saved alias: ${normalizedAlias}`);
    }
    return saved;
  }
}
