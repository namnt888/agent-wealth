import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client";
import { asBool, asNullableString, asString } from "./helpers";

export interface CategoryRow {
  id: string;
  code: string | null;
  name: string;
  type: string | null;
  parentId: string | null;
  isActive: boolean;
}

export interface CreateCategoryInput {
  id?: string;
  code?: string | null;
  name: string;
  type?: string | null;
  parentId?: string | null;
  isActive?: boolean;
}

function mapCategory(row: Row): CategoryRow {
  return {
    id: asString(row.id),
    code: asNullableString(row.code),
    name: asString(row.name),
    type: asNullableString(row.type),
    parentId: asNullableString(row.parent_id),
    isActive: asBool(row.is_active),
  };
}

export class CategoriesRepo {
  constructor(private readonly client: Client) {}

  async listActive(): Promise<CategoryRow[]> {
    const res = await this.client.execute(
      `SELECT id, code, name, type, parent_id, is_active
       FROM categories
       WHERE is_active = 1
       ORDER BY name ASC`,
    );
    return res.rows.map(mapCategory);
  }

  async findById(id: string): Promise<CategoryRow | null> {
    const res = await this.client.execute({
      sql: `SELECT id, code, name, type, parent_id, is_active
            FROM categories WHERE id = ? LIMIT 1`,
      args: [id],
    });
    const row = res.rows[0];
    return row ? mapCategory(row) : null;
  }

  async findByName(name: string): Promise<CategoryRow | null> {
    const res = await this.client.execute({
      sql: `SELECT id, code, name, type, parent_id, is_active
            FROM categories WHERE LOWER(name) = LOWER(TRIM(?)) LIMIT 1`,
      args: [name],
    });
    const row = res.rows[0];
    return row ? mapCategory(row) : null;
  }

  async findByCode(code: string): Promise<CategoryRow | null> {
    const res = await this.client.execute({
      sql: `SELECT id, code, name, type, parent_id, is_active
            FROM categories WHERE LOWER(code) = LOWER(TRIM(?)) LIMIT 1`,
      args: [code],
    });
    const row = res.rows[0];
    return row ? mapCategory(row) : null;
  }

  async create(input: CreateCategoryInput): Promise<CategoryRow> {
    const id = input.id ?? randomUUID();
    await this.client.execute({
      sql: `INSERT INTO categories (id, code, name, type, parent_id, is_active)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        input.code ?? null,
        input.name,
        input.type ?? null,
        input.parentId ?? null,
        input.isActive === false ? 0 : 1,
      ],
    });
    const created = await this.findById(id);
    if (!created) {
      throw new Error(`Failed to load created category: ${id}`);
    }
    return created;
  }
}
