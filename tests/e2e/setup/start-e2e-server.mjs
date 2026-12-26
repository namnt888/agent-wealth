import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "../../..");
const requireFromDb = createRequire(
  resolve(repoRoot, "packages/db/package.json"),
);
const { createClient } = requireFromDb("@libsql/client");
const tmpDir = resolve(repoRoot, "tmp");
const dbPath = resolve(tmpDir, "e2e-finance.sqlite");
const port = process.env.E2E_PORT || "3100";

function resetLocalDbFile() {
  mkdirSync(tmpDir, { recursive: true });
  for (const suffix of ["", "-shm", "-wal"]) {
    const file = `${dbPath}${suffix}`;
    if (existsSync(file)) {
      rmSync(file, { force: true });
    }
  }
}

async function seedIsolatedSqliteDb() {
  resetLocalDbFile();
  const client = createClient({ url: `file:${dbPath}` });

  const migrationFiles = [
    "packages/db/migrations/001_schema.sql",
    "packages/db/migrations/002_views.sql",
    "packages/db/migrations/003_indexes.sql",
  ];
  for (const rel of migrationFiles) {
    const sql = readFileSync(resolve(repoRoot, rel), "utf8");
    await client.executeMultiple(sql);
  }

  // Deterministic accounts (bank + credit cards — NEVER touches live DB)
  await client.batch([
    {
      sql: `INSERT INTO accounts (id, name, type, initial_balance, is_active, credit_limit, billing_day, payment_due_day, cashback_type)
            VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      args: [
        "17df3cd5-a04d-4a38-8337-1ec72775cd4e",
        "Vib Max",
        "credit_card",
        0,
        200000000,
        27,
        22,
        "vib_max_elite",
      ],
    },
    {
      sql: `INSERT INTO accounts (id, name, type, initial_balance, is_active, credit_limit, billing_day, payment_due_day, cashback_type)
            VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      args: [
        "acc-vcb-sig",
        "VCB Visa Signature",
        "credit_card",
        0,
        100000000,
        20,
        15,
        "vcb_signature",
      ],
    },
    {
      sql: `INSERT INTO accounts (id, name, type, initial_balance, is_active, credit_limit, billing_day, payment_due_day, cashback_type)
            VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      args: [
        "acc-vcb-salad",
        "VCB Salad",
        "bank",
        50000000,
        0,
        null,
        null,
        "standard",
      ],
    },
    {
      sql: `INSERT INTO accounts (id, name, type, initial_balance, is_active, credit_limit, billing_day, payment_due_day, cashback_type)
            VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      args: [
        "acc-vcb-cashback",
        "VCB Cashback",
        "credit_card",
        0,
        60000000,
        15,
        10,
        "standard",
      ],
    },
    {
      sql: `INSERT INTO accounts (id, name, type, initial_balance, is_active, credit_limit, billing_day, payment_due_day, cashback_type)
            VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      args: [
        "acc-mb-bank",
        "MB Bank",
        "bank",
        30000000,
        0,
        null,
        null,
        "standard",
      ],
    },
    {
      sql: `INSERT INTO accounts (id, name, type, initial_balance, is_active, credit_limit, billing_day, payment_due_day, cashback_type)
            VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      args: [
        "acc-mb-visa",
        "MB Visa",
        "credit_card",
        0,
        50000000,
        12,
        5,
        "standard",
      ],
    },
    {
      sql: `INSERT INTO categories (id, name, code, type) VALUES (?, ?, ?, ?)`,
      args: ["cat-online", "Online Shopping", "ONLINE", "expense"],
    },
    {
      sql: `INSERT INTO categories (id, name, code, type) VALUES (?, ?, ?, ?)`,
      args: ["cat-food", "Food & Dining", "FOOD", "expense"],
    },
    {
      sql: `INSERT INTO categories (id, name, code, type) VALUES (?, ?, ?, ?)`,
      args: ["cat-refund", "Refund", "REFUND", "income"],
    },
    {
      sql: `INSERT INTO people (id, name, label, is_active) VALUES (?, ?, ?, 1)`,
      args: ["person-tuan", "Tuan", "Tuấn"],
    },
    {
      sql: `INSERT INTO people (id, name, label, is_active) VALUES (?, ?, ?, 1)`,
      args: ["person-lam", "Lam", "Lâm"],
    },
    {
      sql: `INSERT INTO agent_aliases (alias, target_type, target_name, notes) VALUES (?, ?, ?, ?)`,
      args: ["vcb sig", "account", "VCB Visa Signature", "seeded e2e alias"],
    },
    {
      sql: `INSERT INTO cashback_cycles (id, account_id, cycle_tag, spent_amount, virtual_profit, real_awarded, status, cb_min_spend, cb_max_budget)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        "cb-vib-2026-12",
        "17df3cd5-a04d-4a38-8337-1ec72775cd4e",
        "2026-12",
        1500000,
        150000,
        0,
        "open",
        10000000,
        1500000,
      ],
    },
    // Normal expense on Vib Max -> available_balance = 200,000,000 - 1,500,000 = 198,500,000
    {
      sql: `INSERT INTO transactions (
              id, amount, type, account_id, category_id, person_id, occurred_at,
              notes, status, persisted_cycle_tag, debt_cycle_tag,
              cashback_share_percent, cashback_share_fixed, shop_source, final_price
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?, ?, ?, ?, ?)`,
      args: [
        "txn-vib-normal-1",
        1500000,
        "expense",
        "17df3cd5-a04d-4a38-8337-1ec72775cd4e",
        "cat-online",
        "person-tuan",
        "2026-12-10T10:00:00Z",
        "Seeded Shopee keyboard",
        "2026-12",
        "2026-12",
        5,
        0,
        "Shopee",
        1425000,
      ],
    },
    // Waiting refund expense (MUST emit 0 cashback, final_price = amount)
    {
      sql: `INSERT INTO transactions (
              id, amount, type, account_id, category_id, occurred_at,
              notes, status, subtype, recon, persisted_cycle_tag, debt_cycle_tag,
              cashback_share_percent, cashback_share_fixed, shop_source, final_price
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'posted', 'waiting_refund', 'waiting_refund', ?, ?, 0, 0, ?, ?)`,
      args: [
        "txn-vib-waiting-refund",
        400000,
        "expense",
        "17df3cd5-a04d-4a38-8337-1ec72775cd4e",
        "cat-online",
        "2026-12-12T10:00:00Z",
        "Cancelled blender waiting refund",
        "2026-12",
        "2026-12",
        "Lazada",
        400000,
      ],
    },
    // Matching refund income -> cancels out the 400k expense so Vib Max stays 198,500,000
    {
      sql: `INSERT INTO transactions (
              id, amount, type, account_id, category_id, occurred_at,
              notes, status, subtype, recon, settlement_stage, settlement_ref,
              persisted_cycle_tag, debt_cycle_tag, cashback_share_percent, cashback_share_fixed,
              shop_source, final_price
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'posted', 'refunded', 'refunded', 'confirmed_paid', ?, ?, ?, 0, 0, ?, ?)`,
      args: [
        "txn-vib-refunded-in",
        400000,
        "income",
        "17df3cd5-a04d-4a38-8337-1ec72775cd4e",
        "cat-refund",
        "2026-12-14T10:00:00Z",
        "Refund received for blender",
        "txn-vib-waiting-refund",
        "2026-12",
        "2026-12",
        "Lazada",
        400000,
      ],
    },
  ]);

  client.close();
}

await seedIsolatedSqliteDb();

const hasNextBuild = existsSync(resolve(repoRoot, "apps/web/.next/BUILD_ID"));
const nextCmd = hasNextBuild ? "start" : "dev";

const child = spawn(
  "pnpm",
  [
    "--filter",
    "@agent-wealth/web",
    nextCmd,
    "--port",
    port,
    "--hostname",
    "127.0.0.1",
  ],
  {
    cwd: repoRoot,
    stdio: "inherit",
    env: {
      ...process.env,
      LIBSQL_URL: `file:${dbPath}`,
      LIBSQL_AUTH_TOKEN: "",
      API_READ_TOKEN: process.env.E2E_READ_TOKEN || "e2e-read-token-local",
      API_WRITE_TOKEN: process.env.E2E_WRITE_TOKEN || "e2e-write-token-local",
      SESSION_SECRET:
        process.env.E2E_SESSION_SECRET || "e2e-session-secret-local",
    },
  },
);

const shutdown = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
child.on("exit", (code) => {
  process.exit(code ?? 0);
});
