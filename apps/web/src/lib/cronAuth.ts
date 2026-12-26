import { createHash, timingSafeEqual } from "node:crypto";

export interface CronAuthSuccess {
  ok: true;
}

export interface CronAuthFailure {
  ok: false;
  status: 401;
  code: "UNAUTHORIZED";
  message: string;
}

export type CronAuthResult = CronAuthSuccess | CronAuthFailure;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function safeTokenEquals(provided: string, expected: string): boolean {
  return timingSafeEqual(sha256(provided), sha256(expected));
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = match?.[1]?.trim();
  return token ? token : null;
}

/**
 * Fail-closed constant-time Bearer auth for `/api/cron/*` Vercel Schedules.
 */
export function authenticateCronRequest(request: Request): CronAuthResult {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (!secret) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "CRON_SECRET is not configured",
    };
  }

  const token = extractBearerToken(request);
  if (!token || !safeTokenEquals(token, secret)) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Missing or invalid CRON_SECRET Bearer token",
    };
  }

  return { ok: true };
}

export interface VietnamDateParts {
  isoDate: string;
  cycleMonth: string;
  year: number;
  month: number;
  day: number;
  lastDayOfMonth: number;
  isLastDayOfMonth: boolean;
  tomorrowIsoDate: string;
  tomorrowCycleMonth: string;
}

/**
 * Pure UTC+7 calendar helper (zero Postgres `AT TIME ZONE`).
 */
export function getVietnamDateParts(input?: Date | string): VietnamDateParts {
  let year: number;
  let month: number;
  let day: number;

  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    const [y, m, d] = input.trim().split("-").map(Number);
    year = y ?? 1970;
    month = m ?? 1;
    day = d ?? 1;
  } else {
    const base =
      input instanceof Date ? input : input ? new Date(input) : new Date();
    const vn = new Date(base.getTime() + 7 * 3_600_000);
    year = vn.getUTCFullYear();
    month = vn.getUTCMonth() + 1;
    day = vn.getUTCDate();
  }

  const isoDate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
  const tomorrowIsoDate = tomorrow.toISOString().slice(0, 10);

  return {
    isoDate,
    cycleMonth: isoDate.slice(0, 7),
    year,
    month,
    day,
    lastDayOfMonth,
    isLastDayOfMonth: day === lastDayOfMonth,
    tomorrowIsoDate,
    tomorrowCycleMonth: tomorrowIsoDate.slice(0, 7),
  };
}
