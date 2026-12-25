export type RateLimitBucket =
  "read" | "write" | "intent" | "mcp" | "cron" | "webhook";

export interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

const DEFAULT_LIMITS: Record<RateLimitBucket, RateLimitConfig> = {
  read: { limit: 120, windowMs: 60_000 },
  write: { limit: 60, windowMs: 60_000 },
  intent: { limit: 30, windowMs: 60_000 },
  mcp: { limit: 120, windowMs: 60_000 },
  cron: { limit: 30, windowMs: 60_000 },
  webhook: { limit: 120, windowMs: 60_000 },
};

interface CounterEntry {
  count: number;
  resetAtMs: number;
}

const counters = new Map<string, CounterEntry>();
let limitOverrides: Partial<Record<RateLimitBucket, RateLimitConfig>> = {};

export function getClientIdentifier(
  request: Request,
  tokenId?: string,
): string {
  if (tokenId) return `tok:${tokenId}`;
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim();
  return ip ? `ip:${ip}` : "ip:local";
}

export function checkRateLimit(
  bucket: RateLimitBucket,
  clientId: string,
  nowMs = Date.now(),
): RateLimitResult {
  const cfg = limitOverrides[bucket] ?? DEFAULT_LIMITS[bucket];
  const key = `${bucket}:${clientId}`;
  let entry = counters.get(key);

  if (!entry || nowMs >= entry.resetAtMs) {
    entry = { count: 0, resetAtMs: nowMs + cfg.windowMs };
    counters.set(key, entry);
  }

  if (entry.count >= cfg.limit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((entry.resetAtMs - nowMs) / 1000),
    );
    return {
      allowed: false,
      limit: cfg.limit,
      remaining: 0,
      resetAtMs: entry.resetAtMs,
      retryAfterSeconds,
    };
  }

  entry.count += 1;
  return {
    allowed: true,
    limit: cfg.limit,
    remaining: Math.max(0, cfg.limit - entry.count),
    resetAtMs: entry.resetAtMs,
    retryAfterSeconds: 0,
  };
}

export function applyRateLimitHeaders(
  headers: Headers,
  result: RateLimitResult,
): void {
  headers.set("X-RateLimit-Limit", String(result.limit));
  headers.set("X-RateLimit-Remaining", String(result.remaining));
  headers.set("X-RateLimit-Reset", String(Math.ceil(result.resetAtMs / 1000)));
  if (!result.allowed) {
    headers.set("Retry-After", String(result.retryAfterSeconds));
  }
}

export function setRateLimitOverridesForTesting(
  overrides: Partial<Record<RateLimitBucket, RateLimitConfig>>,
): void {
  limitOverrides = overrides;
}

export function resetRateLimiterForTesting(): void {
  counters.clear();
  limitOverrides = {};
}
