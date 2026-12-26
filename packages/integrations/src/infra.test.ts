import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

function collectJsFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectJsFiles(full));
    } else if (entry.name.endsWith(".js")) {
      files.push(full);
    }
  }
  return files.sort();
}

describe("M3-S3 infra, GAS scripts & workflows guardrails", () => {
  it("parses every copied GAS script under apps/sheets-gas/ cleanly", () => {
    const gasDir = path.join(REPO_ROOT, "apps/sheets-gas");
    const jsFiles = collectJsFiles(gasDir);
    expect(jsFiles.length).toBeGreaterThanOrEqual(10);
    for (const filePath of jsFiles) {
      const source = readFileSync(filePath, "utf8");
      expect(() => new vm.Script(source, { filename: filePath })).not.toThrow();
    }
  });

  it("has zero scheduled GitHub Actions workflows", () => {
    const wfDir = path.join(REPO_ROOT, ".github/workflows");
    const workflows = readdirSync(wfDir).filter(
      (f) => f.endsWith(".yml") || f.endsWith(".yaml"),
    );
    expect(workflows).toContain("deploy-gas.yml");
    for (const file of workflows) {
      const content = readFileSync(path.join(wfDir, file), "utf8");
      expect(content).not.toMatch(/^\s*schedule:/m);
    }
  });

  it("uses Vercel Schedules (not legacy crons) in apps/web/vercel.json", () => {
    const cfg = JSON.parse(
      readFileSync(path.join(REPO_ROOT, "apps/web/vercel.json"), "utf8"),
    ) as Record<string, unknown>;
    expect(cfg.crons).toBeUndefined();
    const schedules = cfg.schedules as Record<string, unknown>;
    expect(Object.keys(schedules).sort()).toEqual([
      "monthly-automation",
      "services-autopay",
      "services-member-split",
    ]);
  });

  it("validates shell syntax and dry-run behavior of VPS backup script", () => {
    const backupScript = path.join(REPO_ROOT, "infra/vps-sqld/backup.sh");
    const deployScript = path.join(REPO_ROOT, "apps/sheets-gas/deploy.sh");
    expect(() => execFileSync("bash", ["-n", backupScript])).not.toThrow();
    expect(() => execFileSync("bash", ["-n", deployScript])).not.toThrow();

    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "aw-backup-test-"));
    try {
      const fakeDb = path.join(tmpDir, "data.sqlite");
      writeFileSync(fakeDb, "sqlite-placeholder");
      const output = execFileSync("bash", [backupScript, "--dry-run"], {
        env: {
          ...process.env,
          SQLD_SQLITE_PATH: fakeDb,
          BACKUP_DIR: path.join(tmpDir, "out"),
          PRIMARY_LIBSQL_URL: "https://primary.example.invalid",
          TURSO_BACKUP_URL: "libsql://standby.example.invalid",
          TURSO_BACKUP_AUTH_TOKEN: "dummy-standby-token",
        },
        encoding: "utf8",
      });
      const parsed = JSON.parse(output) as {
        status: string;
        warm_standby_configured: boolean;
      };
      expect(parsed.status).toBe("dry_run");
      expect(parsed.warm_standby_configured).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
